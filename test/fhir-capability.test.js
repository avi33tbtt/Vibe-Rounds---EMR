'use strict';
// S19.03a (W09): the CapabilityStatement is pure and states only what is built. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { capabilityStatement, FHIR_TYPES, FHIR_VERSION } = require('../src/fhir/capability');

test('R4 server statement with the six D-19b types, read and search, nothing more claimed', () => {
  const c = capabilityStatement();
  assert.strictEqual(c.resourceType, 'CapabilityStatement'); assert.strictEqual(c.fhirVersion, FHIR_VERSION); assert.strictEqual(FHIR_VERSION, '4.0.1');
  assert.strictEqual(c.kind, 'instance'); assert.strictEqual(c.status, 'draft'); assert.strictEqual(c.experimental, true);
  assert.deepStrictEqual(FHIR_TYPES, ['Patient', 'Encounter', 'Condition', 'Observation', 'MedicationRequest', 'AllergyIntolerance']);
  const res = c.rest[0].resource;
  assert.deepStrictEqual(res.map((x) => x.type), [...FHIR_TYPES, 'QuestionnaireResponse']);   // S20.04d4c2: the six of D-19b, then the one extra for tier 2
  for (const x of res) assert.deepStrictEqual(x.interaction, [{ code: 'read' }, { code: 'search-type' }], x.type + ' claims read and search only');
  const sp = (t) => res.find((x) => x.type === t).searchParam.map((s) => s.name + ':' + s.type);
  assert.deepStrictEqual(sp('Patient'), ['_id:token']); assert.deepStrictEqual(sp('Encounter'), ['patient:reference']);
  assert.deepStrictEqual(sp('Condition'), ['patient:reference', 'code:token']);
  assert.ok(res.every((x) => x.interaction.every((i) => ['read', 'search-type'].includes(i.code))), 'no write interaction is claimed');
  assert.strictEqual(c.rest[0].security.service, undefined, 'SMART is not claimed'); assert.strictEqual(c.rest[0].security.extension, undefined);
  assert.match(c.description, /Synthetic data only/);
});

test('the one write is stated, and only that: transaction, no update; the write scope is named only with SMART', () => {
  for (const smart of [undefined, { tokenUrl: 'http://x/api/fhir/auth/token' }]) {
    const c = capabilityStatement({ smart }), rest = c.rest[0];
    assert.deepStrictEqual(rest.interaction.map((i) => i.code), ['transaction']);
    assert.ok(!JSON.stringify(c).includes('"update"') && !JSON.stringify(c).includes('"create"'), 'no update or create interaction is claimed');
    assert.match(rest.interaction[0].documentation, /not claimed/);
    assert.strictEqual(/system\/Observation\.c/.test(JSON.stringify(rest.security)) && /system\/Observation\.c/.test(c.description), !!smart, 'the write scope is named exactly when bearer tokens are accepted');
  }
});

const { parseSearch } = require('../src/fhir/search');
test('parseSearch: supported parameters, defaults, and refusals in words', () => {
  assert.deepStrictEqual(parseSearch('Condition', { patient: 'Patient/pt-1', code: 'http://snomed.info/sct|44054006', _count: '5' }),
    { ok: true, patient: 'pt-1', id: null, code: { system: 'http://snomed.info/sct', anySystem: false, code: '44054006' }, count: 5, offset: 0 });
  assert.strictEqual(parseSearch('Condition', {}).count, 20);
  assert.deepStrictEqual(parseSearch('Condition', { code: '44054006' }).code, { system: null, anySystem: true, code: '44054006' });
  assert.deepStrictEqual(parseSearch('Condition', { code: '|X1' }).code, { system: null, anySystem: false, code: 'X1' });
  assert.strictEqual(parseSearch('Patient', { _id: 'pt-1' }).id, 'pt-1');
  for (const [t, q, re] of [['Patient', { patient: 'x' }, /not supported for Patient/], ['Condition', { _id: 'x' }, /not supported/], ['Encounter', { code: 'x' }, /not supported for Encounter/],
    ['Condition', { foo: '1' }, /"foo"/], ['Condition', { patient: ['a', 'b'] }, /once/], ['Condition', { patient: 'a b' }, /patient id/],
    ['Condition', { _count: '0' }, /1 to 100/], ['Condition', { _count: '101' }, /1 to 100/], ['Condition', { _count: 'x' }, /whole number/], ['Condition', { _offset: '-1' }, /whole number/],
    ['Condition', { code: 'a|b|c' }, /system\|code/]]) {
    const r = parseSearch(t, q); assert.strictEqual(r.ok, false, JSON.stringify(q)); assert.match(r.problems.join(' '), re);
  }
});
