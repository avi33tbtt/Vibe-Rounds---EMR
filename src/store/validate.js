'use strict';
// S2.03b (E1.3): checks of a resource's own content before it is stored. Pure: no database, no network.
// validate(resource) returns a list of problems in plain words ([] means acceptable); it never throws.
// Scope: required fields, allowed status values, dates, numbers, and that a code is a coding with a system and a code.
// NOT here: whether the coding SYSTEM is the right one for the field (ICD refused and so on), which is S2.05;
// and whether the patient exists, which needs the database (src/store/resources.js).
// This is a small EMR rule set for the 16 types of the permission matrix, not a full FHIR R4 validator.
// PROTOTYPE. Synthetic data only. Not for clinical use.

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim() !== '';
const list = (v) => Array.isArray(v) && v.length > 0;
const coded = (cc) => obj(cc) && list(cc.coding) && cc.coding.some(c => obj(c) && text(c.system) && text(c.code));
const codedCoding = (c) => obj(c) && text(c.system) && text(c.code);          // a Coding, as Encounter.class is
const hasValue = (r) => Object.keys(r).some(k => /^value[A-Z]/.test(k) && r[k] !== undefined && r[k] !== null);
const hasKey = (r, re) => Object.keys(r).some(k => re.test(k) && r[k] !== undefined && r[k] !== null);

// FHIR date, dateTime or instant. A time needs a zone (Z or +hh:mm): FHIR requires it and VCF cannot read a time without one (S5.04b3). A full date must exist on the calendar.
const DATE = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01])(?:T([01]\d|2[0-3]):[0-5]\d:(?:[0-5]\d|60)(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?)?)?$/;
function validDate(s) {
  const m = typeof s === 'string' && DATE.exec(s);
  if (!m) return false;
  if (m[3]) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return false; }
  return true;
}

const STATUS = {
  Observation: ['registered', 'preliminary', 'final', 'amended', 'corrected', 'cancelled', 'entered-in-error', 'unknown'],
  MedicationStatement: ['active', 'completed', 'entered-in-error', 'intended', 'stopped', 'on-hold', 'unknown', 'not-taken'],
  Encounter: ['planned', 'arrived', 'triaged', 'in-progress', 'onleave', 'finished', 'cancelled', 'entered-in-error', 'unknown'],
  Procedure: ['preparation', 'in-progress', 'not-done', 'on-hold', 'stopped', 'completed', 'entered-in-error', 'unknown'],
  Immunization: ['completed', 'entered-in-error', 'not-done'],
  DiagnosticReport: ['registered', 'partial', 'preliminary', 'final', 'amended', 'corrected', 'appended', 'cancelled', 'entered-in-error', 'unknown'],
  ServiceRequest: ['draft', 'active', 'on-hold', 'revoked', 'completed', 'entered-in-error', 'unknown'],
  MedicationRequest: ['active', 'on-hold', 'cancelled', 'completed', 'entered-in-error', 'stopped', 'draft', 'unknown'],
  DocumentReference: ['current', 'superseded', 'entered-in-error'],
  QuestionnaireResponse: ['in-progress', 'completed', 'amended', 'entered-in-error', 'stopped'],
};
const INTENT = ['proposal', 'plan', 'directive', 'order', 'original-order', 'reflex-order', 'filler-order', 'instance-order', 'option'];
const GENDER = ['male', 'female', 'other', 'unknown'];
const DATES = {   // every date field that is checked, by type; a path with a dot is a field of a nested object
  Patient: ['birthDate'], Condition: ['onsetDateTime', 'recordedDate'], Observation: ['effectiveDateTime', 'issued'],
  MedicationStatement: ['effectiveDateTime', 'dateAsserted'], Encounter: ['period.start', 'period.end'],
  AllergyIntolerance: ['recordedDate', 'onsetDateTime'], Immunization: ['occurrenceDateTime'], Procedure: ['performedDateTime'],
  DiagnosticReport: ['effectiveDateTime', 'issued'], ServiceRequest: ['authoredOn'], MedicationRequest: ['authoredOn'],
  Provenance: ['recorded'], DocumentReference: ['date'],
};

// each rule gets (resource, add) and calls add('message') for a problem
const need = (r, add, key, ok, what) => { if (r[key] === undefined || r[key] === null) add(`${key} is required`); else if (!ok) add(`${key} ${what}`); };
const status = (r, add, type) => need(r, add, 'status', STATUS[type].includes(r.status), `must be one of: ${STATUS[type].join(', ')}`);
const intent = (r, add) => need(r, add, 'intent', INTENT.includes(r.intent), `must be one of: ${INTENT.join(', ')}`);
const code = (r, add, key = 'code') => need(r, add, key, coded(r[key]), 'needs a coding with a system and a code');
const optCoded = (r, add, key) => { if (r[key] !== undefined && !coded(r[key])) add(`${key} needs a coding with a system and a code`); };
const medication = (r, add) => {
  if (r.medicationCodeableConcept === undefined && r.medicationReference === undefined) add('medicationCodeableConcept or medicationReference is required');
  else if (r.medicationCodeableConcept !== undefined && !coded(r.medicationCodeableConcept)) add('medicationCodeableConcept needs a coding with a system and a code');
  else if (r.medicationReference !== undefined && !(obj(r.medicationReference) && text(r.medicationReference.reference))) add('medicationReference needs a reference');
};

const RULES = {
  Patient: (r, add) => { if (r.gender !== undefined && !GENDER.includes(r.gender)) add(`gender must be one of: ${GENDER.join(', ')}`); },
  Condition: (r, add) => { code(r, add); optCoded(r, add, 'clinicalStatus'); optCoded(r, add, 'verificationStatus'); },
  Observation: (r, add) => {
    status(r, add, 'Observation'); code(r, add);
    if (!hasKey(r, /^effective[A-Z]/)) add('effective[x] (when it was measured) is required');
    if (r.effectivePeriod !== undefined && r.effectivePeriod && r.effectivePeriod.start !== undefined && !validDate(r.effectivePeriod.start)) add('effectivePeriod.start is not a valid date');
    if (!hasValue(r) && !list(r.component) && r.dataAbsentReason === undefined) add('a value[x], a component or a dataAbsentReason is required');
    if (r.valueQuantity !== undefined && !(obj(r.valueQuantity) && typeof r.valueQuantity.value === 'number' && Number.isFinite(r.valueQuantity.value))) add('valueQuantity.value must be a number');
    if (r.component !== undefined && !Array.isArray(r.component)) add('component must be a list');
    (Array.isArray(r.component) ? r.component : []).forEach((c, i) => {
      if (!obj(c) || !coded(c.code)) add(`component[${i}].code needs a coding with a system and a code`);
      else if (!hasValue(c) && c.dataAbsentReason === undefined) add(`component[${i}] needs a value[x] or a dataAbsentReason`);
      else if (c.valueQuantity !== undefined && !(obj(c.valueQuantity) && typeof c.valueQuantity.value === 'number' && Number.isFinite(c.valueQuantity.value))) add(`component[${i}].valueQuantity.value must be a number`);
    });
  },
  MedicationStatement: (r, add) => { status(r, add, 'MedicationStatement'); medication(r, add); },
  Encounter: (r, add) => {
    status(r, add, 'Encounter'); need(r, add, 'class', codedCoding(r.class), 'needs a system and a code');
    const p = r.period;
    if (obj(p) && validDate(p.start) && validDate(p.end) && Date.parse(p.end) < Date.parse(p.start)) add('period.end is before period.start');
  },
  AllergyIntolerance: (r, add) => { code(r, add); optCoded(r, add, 'clinicalStatus'); optCoded(r, add, 'verificationStatus'); },
  Immunization: (r, add) => { status(r, add, 'Immunization'); code(r, add, 'vaccineCode'); if (!hasKey(r, /^occurrence[A-Z]/)) add('occurrence[x] is required'); },
  Procedure: (r, add) => { status(r, add, 'Procedure'); code(r, add); },
  DiagnosticReport: (r, add) => { status(r, add, 'DiagnosticReport'); code(r, add); },
  ServiceRequest: (r, add) => { status(r, add, 'ServiceRequest'); intent(r, add); code(r, add); },
  MedicationRequest: (r, add) => { status(r, add, 'MedicationRequest'); intent(r, add); medication(r, add); },
  DocumentReference: (r, add) => {
    status(r, add, 'DocumentReference');
    if (!list(r.content) || !r.content.every(c => obj(c) && obj(c.attachment))) add('content must be a list of items that each have an attachment');
  },
  QuestionnaireResponse: (r, add) => { status(r, add, 'QuestionnaireResponse'); if (r.item !== undefined && !Array.isArray(r.item)) add('item must be a list'); },
  Provenance: (r, add) => {
    if (!list(r.target) || !r.target.every(t => obj(t) && text(t.reference))) add('target must be a list of references');
    need(r, add, 'recorded', validDate(r.recorded) && r.recorded.length > 10, 'must be a date and time');
    if (!list(r.agent)) add('agent is required (who did it)');
  },
  Practitioner: (r, add) => { if (!list(r.name) || !r.name.every(n => obj(n) && (text(n.family) || text(n.text)))) add('name must be a list with a family name or text'); },
  Organization: (r, add) => { need(r, add, 'name', text(r.name), 'must be text'); },
};

function validate(resource) {
  const problems = [];
  if (!obj(resource) || typeof resource.resourceType !== 'string') return ['a resource must be an object with a resourceType'];
  const type = resource.resourceType;
  if (!Object.hasOwn(RULES, type)) return [`${type} is not a resource type this EMR stores`];
  const add = (m) => problems.push(`${type}: ${m}`);
  RULES[type](resource, add);
  for (const path of DATES[type] || []) {
    const [a, b] = path.split('.');
    const v = b ? (obj(resource[a]) ? resource[a][b] : undefined) : resource[a];
    if (v !== undefined && !validDate(v)) add(`${path} is not a valid date or date and time`);
  }
  return problems;
}

module.exports = { validate, validDate, RULE_TYPES: Object.freeze(Object.keys(RULES)) };
