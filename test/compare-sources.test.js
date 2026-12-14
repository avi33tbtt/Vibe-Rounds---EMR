'use strict';
// S19.05 (W11): the one accepted _include, and the comparison's own checks. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { parseSearch } = require('../src/fhir/search');
const { capabilityStatement } = require('../src/fhir/capability');
const { expected, differences } = require('../scripts/compare-sources');

test('MedicationRequest accepts _include=MedicationRequest:medication and nothing else', () => {
  assert.strictEqual(parseSearch('MedicationRequest', { patient: 'p1', _include: 'MedicationRequest:medication' }).ok, true);
  assert.strictEqual(parseSearch('MedicationRequest', { _include: 'MedicationRequest:requester' }).ok, false);
  assert.strictEqual(parseSearch('MedicationRequest', { _include: ['MedicationRequest:medication', 'x'] }).ok, false);
  assert.strictEqual(parseSearch('Condition', { _include: 'MedicationRequest:medication' }).ok, false);
  const listed = Object.fromEntries(capabilityStatement().rest[0].resource.map((r) => [r.type, r.searchInclude]));
  assert.deepStrictEqual(listed.MedicationRequest, ['MedicationRequest:medication']);
  assert.strictEqual(listed.Condition, undefined);
});

test('the comparison names what is missing, extra or repeated', () => {
  const { ids, keys } = expected();
  assert.strictEqual(ids.length, 4);
  assert.deepStrictEqual(differences(keys, keys), []);
  assert.match(differences(keys, keys.slice(1)).join("; "), /^missing /);
  assert.match(differences(['a'], ['a', 'a']).join('; '), /2 records, expected 1/);
});
