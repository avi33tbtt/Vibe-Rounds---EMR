'use strict';
// S2.03b (E1.3): content validation, pure (no database, always runs). PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { validate, validDate, RULE_TYPES } = require('../src/store/validate');
const { TYPES } = require('../src/auth/permissions');

const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
const fixtures = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).bundles
  .flatMap(b => JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')).entry.map(e => e.resource));
const clone = (x) => JSON.parse(JSON.stringify(x));
const cc = (system, code) => ({ coding: [{ system, code }] });
const LOINC = 'http://loinc.org', SCT = 'http://snomed.info/sct', RX = 'http://www.nlm.nih.gov/research/umls/rxnorm';
const P = { reference: 'Patient/p1' };

// the smallest acceptable resource of every type
const MIN = {
  Patient: { resourceType: 'Patient', id: 'p1' },
  Condition: { resourceType: 'Condition', id: 'x', subject: P, code: cc(SCT, '44054006') },
  Observation: { resourceType: 'Observation', id: 'x', subject: P, status: 'final', code: cc(LOINC, '4548-4'), effectiveDateTime: '2026-09-01', valueQuantity: { value: 7.1, unit: '%' } },
  MedicationStatement: { resourceType: 'MedicationStatement', id: 'x', subject: P, status: 'active', medicationCodeableConcept: cc(RX, '6809') },
  Encounter: { resourceType: 'Encounter', id: 'x', subject: P, status: 'finished', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' } },
  AllergyIntolerance: { resourceType: 'AllergyIntolerance', id: 'x', patient: P, code: cc(RX, '7980') },
  Immunization: { resourceType: 'Immunization', id: 'x', patient: P, status: 'completed', vaccineCode: cc('http://hl7.org/fhir/sid/cvx', '08'), occurrenceDateTime: '2026-01-05' },
  Procedure: { resourceType: 'Procedure', id: 'x', subject: P, status: 'completed', code: cc(SCT, '80146002') },
  DiagnosticReport: { resourceType: 'DiagnosticReport', id: 'x', subject: P, status: 'final', code: cc(LOINC, '58410-2') },
  ServiceRequest: { resourceType: 'ServiceRequest', id: 'x', subject: P, status: 'active', intent: 'order', code: cc(LOINC, '4548-4') },
  MedicationRequest: { resourceType: 'MedicationRequest', id: 'x', subject: P, status: 'active', intent: 'order', medicationCodeableConcept: cc(RX, '6809') },
  DocumentReference: { resourceType: 'DocumentReference', id: 'x', subject: P, status: 'current', content: [{ attachment: { contentType: 'text/plain', data: 'c3ludGhldGlj' } }] },
  QuestionnaireResponse: { resourceType: 'QuestionnaireResponse', id: 'x', subject: P, status: 'completed' },
  Provenance: { resourceType: 'Provenance', id: 'x', target: [{ reference: 'Observation/o1' }], recorded: '2026-09-01T10:00:00Z', agent: [{ who: { reference: 'Practitioner/d1' } }] },
  Practitioner: { resourceType: 'Practitioner', id: 'x', name: [{ family: 'Synthetic' }] },
  Organization: { resourceType: 'Organization', id: 'x', name: 'Synthetic Clinic' },
};
// the keys whose removal must be refused, written by hand
const REQUIRED = {
  Patient: [], Condition: ['code'], Observation: ['status', 'code', 'effectiveDateTime', 'valueQuantity'],
  MedicationStatement: ['status', 'medicationCodeableConcept'], Encounter: ['status', 'class'], AllergyIntolerance: ['code'],
  Immunization: ['status', 'vaccineCode', 'occurrenceDateTime'], Procedure: ['status', 'code'], DiagnosticReport: ['status', 'code'],
  ServiceRequest: ['status', 'intent', 'code'], MedicationRequest: ['status', 'intent', 'medicationCodeableConcept'],
  DocumentReference: ['status', 'content'], QuestionnaireResponse: ['status'], Provenance: ['target', 'recorded', 'agent'],
  Practitioner: ['name'], Organization: ['name'],
};

test('the validator has a rule for every type of the permission matrix and nothing else', () => {
  assert.deepStrictEqual([...RULE_TYPES].sort(), [...TYPES].sort());
  assert.deepStrictEqual(Object.keys(MIN).sort(), [...TYPES].sort());
});

test('all 27 shared fixtures are acceptable', () => {
  assert.strictEqual(fixtures.length, 27);
  for (const r of fixtures) assert.deepStrictEqual(validate(r), [], r.resourceType + '/' + r.id);
});

test('the smallest resource of each type is acceptable', () => {
  for (const [t, r] of Object.entries(MIN)) assert.deepStrictEqual(validate(r), [], t);
});

test('removing any required field of any type is refused, and removing an optional one is not', () => {
  for (const [t, r] of Object.entries(MIN)) {
    for (const key of Object.keys(r)) {
      if (['resourceType', 'id', 'subject', 'patient'].includes(key)) continue;
      const x = clone(r); delete x[key];
      const problems = validate(x);
      if (REQUIRED[t].includes(key)) assert.ok(problems.length > 0, `${t} without ${key} was accepted`);
      else assert.deepStrictEqual(problems, [], `${t} without ${key} should be fine`);
    }
  }
});

test('the three cases named in the row: Condition with no code, Observation with a bad status', () => {
  const c = clone(MIN.Condition); delete c.code;
  assert.deepStrictEqual(validate(c), ['Condition: code is required']);
  const o = { ...clone(MIN.Observation), status: 'finished' };
  assert.match(validate(o)[0], /^Observation: status must be one of: registered, preliminary, final/);
});

test('a code must be a coding with a system and a code', () => {
  for (const bad of [{}, { text: 'diabetes' }, { coding: [] }, { coding: [{ code: '1' }] }, { coding: [{ system: SCT }] }, { coding: [{ system: '', code: '1' }] }, 'x', 5, [] ])
    assert.ok(validate({ ...MIN.Condition, code: bad }).length > 0, JSON.stringify(bad));
  assert.deepStrictEqual(validate({ ...MIN.Condition, code: { coding: [{ code: 'a' }, { system: SCT, code: '1' }], text: 'ok' } }), []);
  assert.ok(validate({ ...MIN.Encounter, class: cc('a', 'b') }).length > 0, 'Encounter.class is a Coding, not a CodeableConcept');
});

test('numbers, dates and periods', () => {
  for (const v of ['7.1', null, NaN, Infinity, undefined]) assert.ok(validate({ ...MIN.Observation, valueQuantity: { value: v } }).length > 0, String(v));
  assert.deepStrictEqual(validate({ ...MIN.Observation, valueQuantity: { value: 0 } }), []);
  for (const d of ['2026-13-01', '2026-02-30', '2026-00-10', '26-01-01', '2026-1-1', 'yesterday', '2026-01-01T25:00:00', '2026-01-01 10:00', '2026-09-10T10:15:00', '2026-09-10T10:15', '2026-09-10T10:15:00+5:45', '2026-09-10T10:15:00+24:00', '', 20260101, null])
    assert.strictEqual(validDate(d), false, String(d));
  for (const d of ['2026', '2026-02', '2024-02-29', '2026-09-10T10:15:00Z', '2026-09-10T10:15:00+05:45', '2026-09-10T10:15:00.123Z']) assert.strictEqual(validDate(d), true, d);
  assert.strictEqual(validDate('2025-02-29'), false);
  assert.match(validate({ ...MIN.Patient, birthDate: '1980-02-30' })[0], /birthDate is not a valid date/);
  assert.match(validate({ ...MIN.Encounter, period: { start: '2026-08-20T10:00:00+05:45', end: '2026-08-20T09:00:00+05:45' } })[0], /period.end is before period.start/);
  assert.match(validate({ ...MIN.Encounter, period: { start: '2026-08-20', end: 'later' } })[0], /period.end is not a valid date/);
  assert.match(validate({ ...MIN.Provenance, recorded: '2026-09-01' })[0], /recorded must be a date and time/);
});

test('components of a blood pressure panel are checked one by one', () => {
  const bp = { ...clone(MIN.Observation), code: cc(LOINC, '85354-9'), component: [
    { code: cc(LOINC, '8480-6'), valueQuantity: { value: 128 } }, { code: cc(LOINC, '8462-4'), valueQuantity: { value: 'high' } }, { valueQuantity: { value: 1 } }, { code: cc(LOINC, '8867-4') }] };
  delete bp.valueQuantity;
  const p = validate(bp);
  assert.deepStrictEqual(p.map(x => x.replace(/^Observation: /, '')), [
    'component[1].valueQuantity.value must be a number', 'component[2].code needs a coding with a system and a code', 'component[3] needs a value[x] or a dataAbsentReason']);
  assert.deepStrictEqual(validate({ ...bp, component: [bp.component[0]] }), []);
  assert.ok(validate({ ...bp, component: 'x' }).length > 0);
});

test('every problem is reported at once, in plain words, with the type in front', () => {
  const p = validate({ resourceType: 'Observation', id: 'x', subject: P, status: 'nope', effectiveDateTime: '2026-99-99' });
  assert.ok(p.length >= 4, p.join('|'));
  assert.ok(p.every(x => x.startsWith('Observation: ')));
});

test('gender, status lists, intent and unusual input', () => {
  assert.match(validate({ ...MIN.Patient, gender: 'm' })[0], /gender must be one of: male, female, other, unknown/);
  assert.match(validate({ ...MIN.ServiceRequest, intent: 'maybe' })[0], /intent must be one of/);
  assert.ok(validate({ ...MIN.Provenance, target: [{ reference: '' }] }).length > 0);
  assert.ok(validate({ ...MIN.DocumentReference, content: [{}] }).length > 0);
  assert.ok(validate({ ...MIN.Practitioner, name: [{}] }).length > 0);
  assert.ok(validate({ ...MIN.Organization, name: '   ' }).length > 0);
  for (const bad of [null, undefined, 5, 'x', [], {}, { resourceType: 5 }]) assert.strictEqual(validate(bad).length, 1);
  assert.match(validate({ resourceType: 'Basic' })[0], /not a resource type this EMR stores/);
  assert.match(validate({ resourceType: 'toString' })[0], /not a resource type/);
  assert.match(validate({ resourceType: '__proto__' })[0], /not a resource type/);
  for (const status of ['entered-in-error']) for (const t of ['Observation', 'Encounter', 'MedicationStatement']) assert.deepStrictEqual(validate({ ...MIN[t], status }), [], t);
});
