'use strict';
// S1.02b: the vendored Case mapResource equals the pinned source, maps each resource type the way the plan expects
// (EMR PLAN section 4.2 "Mapping traps"), and agrees with the vendored feed DDL. No database needed.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../vendor/case-map');
const S = require('../vendor/case-schema');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'vendor/case-map.js'), 'utf8');
const pin = JSON.parse(fs.readFileSync(path.join(root, 'vendor/vendor-pin.json'), 'utf8'));

test('the verbatim block matches the pinned checksum', () => {
  const begin = src.match(/^\/\/ ---- BEGIN VERBATIM.*\n/m);
  const a = src.search(/^\/\/ ---- BEGIN VERBATIM/m), b = src.search(/^\/\/ ---- END VERBATIM ----$/m);
  assert.ok(a >= 0 && b > a, 'markers missing');
  const block = src.slice(a + begin[0].length, b);
  const sha = crypto.createHash('sha256').update(block).digest('hex');
  assert.strictEqual(sha, pin.files['case-map.js'].blockSha256, 'vendored block changed: re-sync from the Case app and update the pin on purpose');
});

// Returns [defKey, values without json_content and batch id, counter name]
const map = (r) => { const m = M.mapResource(r, 'id1', JSON.stringify(r), 'emr'); return m && [m[0], m[1].slice(0, -2), m[2]]; };
const P = { reference: 'Patient/p1' };

test('each feed resource type maps to its table key and columns', () => {
  assert.deepStrictEqual(map({ resourceType: 'Patient', gender: 'female', birthDate: '1980-01-01', address: [{ city: 'X' }] }),
    ['patient', ['id1', 'Patient', 'id1', 'female', '1980-01-01', '{"city":"X"}'], 'patients']);
  assert.deepStrictEqual(map({ resourceType: 'Encounter', subject: P, class: { code: 'AMB' }, period: { start: '2024-01-02T09:00:00Z', end: '2024-01-02T10:00:00Z' } }),
    ['encounter', ['id1', 'Encounter', 'p1', 'AMB', '2024-01-02 09:00:00', '2024-01-02 10:00:00'], 'encounters']);
  assert.deepStrictEqual(map({ resourceType: 'Condition', subject: P, code: { coding: [{ system: 'http://snomed.info/sct', code: '44054006' }] }, onsetDateTime: '2023-05-06' }),
    ['diagnosis', ['id1', 'Condition', 'p1', '44054006', 'http://snomed.info/sct', '2023-05-06'], 'conditions']);
  assert.deepStrictEqual(map({ resourceType: 'Procedure', subject: P, code: { coding: [{ code: '80146002' }] }, performedDateTime: '2024-01-02T09:00:00Z' }),
    ['procedure', ['id1', 'Procedure', 'p1', '80146002', '2024-01-02 09:00:00'], 'procedures']);
  assert.deepStrictEqual(map({ resourceType: 'Immunization', patient: P, vaccineCode: { coding: [{ code: '140' }] }, occurrenceDateTime: '2024-01-02' }),
    ['immunization', ['id1', 'Immunization', 'p1', '140', '2024-01-02'], 'immunizations']);
  assert.deepStrictEqual(map({ resourceType: 'Organization', name: 'Clinic', address: [{ city: 'C', state: 'S', postalCode: '1' }], telecom: [{ value: '555' }] }),
    ['organization', ['id1', 'Clinic', 'C', 'S', '1', '555'], 'organizations']);
});

test('trap: an observation row has one numeric value, so a component-only blood pressure has none', () => {
  const bp = { resourceType: 'Observation', subject: P, code: { coding: [{ system: 'http://loinc.org', code: '85354-9' }] },
    component: [{ code: { coding: [{ code: '8480-6' }] }, valueQuantity: { value: 130 } }], effectiveDateTime: '2024-01-02T09:00:00Z' };
  assert.deepStrictEqual(map(bp), ['observation', ['id1', 'Observation', 'p1', '85354-9', 'http://loinc.org', null, null, '2024-01-02 09:00:00'], 'observations']);
  const sys = { resourceType: 'Observation', subject: P, code: { coding: [{ system: 'http://loinc.org', code: '8480-6' }] }, valueQuantity: { value: 130, unit: 'mm[Hg]' }, effectiveDateTime: '2024-01-02T09:00:00Z' };
  assert.deepStrictEqual(map(sys)[1].slice(3), ['8480-6', 'http://loinc.org', 130, 'mm[Hg]', '2024-01-02 09:00:00']);
});

test('trap: only coding[0] is read', () => {
  const r = { resourceType: 'Condition', subject: P, code: { coding: [{ system: 'a', code: 'FIRST' }, { system: 'b', code: 'SECOND' }] } };
  assert.deepStrictEqual(map(r)[1].slice(3, 5), ['FIRST', 'a']);
});

test('trap: a medication code comes only from medicationCodeableConcept', () => {
  const ref = map({ resourceType: 'MedicationRequest', subject: P, medicationReference: { reference: 'Medication/m1' }, authoredOn: '2024-01-02' });
  assert.deepStrictEqual(ref, ['medication', ['id1', 'MedicationRequest', 'p1', null, '2024-01-02'], 'medications']);
  const cc = map({ resourceType: 'MedicationStatement', subject: P, medicationCodeableConcept: { coding: [{ system: 'rx', code: '6809' }] }, effectiveDateTime: '2024-01-02' });
  assert.deepStrictEqual(cc[1].slice(3), ['6809', '2024-01-02']);
});

test('trap: allergy substance and reaction are display text', () => {
  const a = map({ resourceType: 'AllergyIntolerance', patient: P, code: { coding: [{ code: '7980' }], text: 'Penicillin' }, reaction: [{ manifestation: [{ coding: [{ display: 'Rash' }] }], severity: 'mild' }] });
  assert.deepStrictEqual(a[1].slice(3), ['Penicillin', 'Rash', 'mild']);
  assert.deepStrictEqual(map({ resourceType: 'AllergyIntolerance', patient: P, code: { coding: [{ code: '7980', display: 'Penicillin G' }] } })[1].slice(3), ['Penicillin G', null, null]);
  assert.strictEqual(map({ resourceType: 'AllergyIntolerance', patient: P, code: { coding: [{ code: '7980' }] } })[1][3], null, 'no display and no text: no substance, so the code alone is lost');
});

test('unknown types are not stored; bad dates and numbers become null', () => {
  assert.strictEqual(M.mapResource({ resourceType: 'Provenance' }, 'x', '{}', 'B'), null);
  assert.strictEqual(M.safeDate('2024-13-40'), null);
  assert.strictEqual(M.safeNum('abc'), null);
  assert.strictEqual(M.safeNum('7.1'), 7.1);
});

test('DEFS columns equal the vendored feed tables (after the id, before imported_at)', () => {
  for (const t of S.FHIR_TABLES) {
    const ddl = S.tableDdl(t, 'emr');
    const body = ddl.slice(ddl.indexOf('(') + 1, ddl.lastIndexOf(')')).split(/,(?![^(]*\))/).map(s => s.trim().split(/\s+/)[0]).filter(Boolean);
    const tableCols = body.filter(c => c !== 'id' && c !== 'imported_at');
    assert.deepStrictEqual(M.DEFS[t.type].cols, tableCols, t.type);
  }
  assert.deepStrictEqual(M.DEFS.organization.cols, ['fhir_resource_id', 'name', 'city', 'state', 'zip', 'phone', 'json_content', 'ingestion_batch_id']);
});
