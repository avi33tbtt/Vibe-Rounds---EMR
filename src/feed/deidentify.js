'use strict';
// S3.03a (E3.2, part a): the de-identifier. PURE: no database, no clock. A resource goes in, a new de-identified resource comes out.
// PROTOTYPE. Synthetic data only. Not for clinical use. NOT a certified de-identification: clinical dates and coded displays remain (PLAN section 5).
//   deidentify(resource, { key }) -> new resource;  pseudonym(key, type, id) -> 'xx-<24 hex>';  FEED_KEY_MIN
// Rules (PLAN section 5): an ALLOW-LIST per resource type builds the output, so anything not listed is dropped (names, identifiers, telecom, address,
// narrative `text`, notes, dosage text, free-text values, practitioner and other references, attachments). Ids and the patient reference become keyed
// hashes (HMAC-SHA256 with the key from the environment, never written in code). Birth date is cut to the year (1 January). Dates, codes and enumerations
// are kept only if they have the expected shape, so a name placed in a date or status field is dropped too. Not wired into the projector yet (S3.03b).
const crypto = require('node:crypto');

const FEED_KEY_MIN = 16;
const PREFIX = { Patient: 'pt', Encounter: 'enc', Observation: 'obs', Condition: 'cond', Procedure: 'proc', Immunization: 'imm', MedicationStatement: 'med', AllergyIntolerance: 'alg', Organization: 'org' };

function checkKey(key) {
  if (typeof key !== 'string' || key.length < FEED_KEY_MIN) { const e = new Error(`the feed key is missing or shorter than ${FEED_KEY_MIN} characters`); e.code = 'feed-key-missing'; throw e; }
}
function pseudonym(key, type, id) {
  checkKey(key);
  if (!PREFIX[type]) throw new Error(`${type} has no feed table`);
  if (typeof id !== 'string' || !id) throw new Error('id must be a non-empty string');
  return PREFIX[type] + '-' + crypto.createHmac('sha256', key).update(type + '/' + id).digest('hex').slice(0, 24);
}

// ---- value kinds: each returns the cleaned value, or undefined to drop it ----
const DATE = /^\d{4}(-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?)?)?$/;   // a time may carry Z or an offset (S5.04b3: it was dropped before)
const ENUM = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const CODE = /^[^\s]{1,100}$/;
const URI = /^[A-Za-z][A-Za-z0-9+.-]*:[^\s]{1,200}$/;
const str = (re) => (v) => (typeof v === 'string' && re.test(v)) ? v : undefined;
const kind = {
  date: str(DATE), enum: str(ENUM), code: str(CODE), uri: str(URI),
  display: (v) => (typeof v === 'string' && v.length > 0 && v.length <= 200) ? v : undefined,
  num: (v) => (typeof v === 'number' && Number.isFinite(v)) ? v : undefined,
  int: (v) => Number.isInteger(v) ? v : undefined,
};
// nested shapes: a plain object lists allowed keys; [shape] is an array of that shape; a string names a kind
const CODING = { system: 'uri', code: 'code', display: 'display' };
const CC = { coding: [CODING] };                              // `text` is NOT allowed: it is free text
const QTY = { value: 'num', unit: 'display', system: 'uri', code: 'code' };
const PERIOD = { start: 'date', end: 'date' };
const TAG = { tag: [{ system: 'uri', code: 'code' }] };       // keeps the synthetic marker, drops the tag display
const SHAPE = {
  Patient: { gender: 'enum' },                                // birthDate and the ids are handled below
  Encounter: { status: 'enum', class: CODING, period: PERIOD },
  Condition: { clinicalStatus: CC, verificationStatus: CC, category: [CC], code: CC, onsetDateTime: 'date', recordedDate: 'date', abatementDateTime: 'date' },
  Observation: { status: 'enum', category: [CC], code: CC, effectiveDateTime: 'date', issued: 'date', interpretation: [CC], valueQuantity: QTY, valueInteger: 'int',
                 component: [{ code: CC, valueQuantity: QTY, valueInteger: 'int' }] },
  Procedure: { status: 'enum', code: CC, performedDateTime: 'date', performedPeriod: PERIOD },
  Immunization: { status: 'enum', vaccineCode: CC, occurrenceDateTime: 'date' },
  MedicationStatement: { status: 'enum', medicationCodeableConcept: CC, effectiveDateTime: 'date' },
  AllergyIntolerance: { clinicalStatus: CC, verificationStatus: CC, code: CC, recordedDate: 'date', reaction: [{ manifestation: [CC], severity: 'enum' }] },
  Organization: { type: [CC] },                               // no name, address or phone: a practice can carry a person's name
};
const PATIENT_REF = { Patient: false, Encounter: 'subject', Condition: 'subject', Observation: 'subject', Procedure: 'subject', Immunization: 'patient',
  MedicationStatement: 'subject', AllergyIntolerance: 'patient', Organization: false };

function clean(shape, v) {
  if (typeof shape === 'string') return kind[shape](v);
  if (Array.isArray(shape)) {
    if (!Array.isArray(v)) return undefined;
    const a = v.map((x) => clean(shape[0], x)).filter((x) => x !== undefined);
    return a.length ? a : undefined;
  }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = {};
  for (const k of Object.keys(shape)) { const c = clean(shape[k], v[k]); if (c !== undefined) o[k] = c; }
  return Object.keys(o).length ? o : undefined;
}

function deidentify(resource, { key } = {}) {
  checkKey(key);
  const type = resource && resource.resourceType;
  if (!PREFIX[type]) throw new Error(`${type} has no feed table`);
  if (typeof resource.id !== 'string' || !resource.id) throw new Error(`${type} has no id`);
  const out = { resourceType: type, id: pseudonym(key, type, resource.id) };
  const meta = clean(TAG, resource.meta); if (meta) out.meta = meta;
  const body = clean(SHAPE[type], resource) || {};
  Object.assign(out, body);
  // S4.08c: a complaint with an onset has effectivePeriod.start and no effectiveDateTime; the feed has one date column, so the onset is that date
  // (else the row would show the time it was recorded). Same date shape check as every date.
  if (type === 'Observation' && out.effectiveDateTime === undefined) {
    const start = resource.effectivePeriod && kind.date(resource.effectivePeriod.start);
    if (start) out.effectiveDateTime = start;
  }
  if (type === 'Patient') {
    const y = typeof resource.birthDate === 'string' && resource.birthDate.match(/^(\d{4})/);
    if (y) out.birthDate = y[1] + '-01-01';
  }
  const ref = PATIENT_REF[type];
  if (ref) {
    const m = resource[ref] && typeof resource[ref].reference === 'string' && resource[ref].reference.match(/^Patient\/([^\s/]+)$/);
    if (m) out[ref] = { reference: 'Patient/' + pseudonym(key, 'Patient', m[1]) };
  }
  return out;
}

module.exports = { deidentify, pseudonym, FEED_KEY_MIN, SHAPE };
