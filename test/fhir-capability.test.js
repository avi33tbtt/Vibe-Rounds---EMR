'use strict';
// S19.03a (W09): the CapabilityStatement is pure and states only what is built. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { capabilityStatement, FHIR_TYPES, FHIR_VERSION } = require('../src/fhir/capability');

test('R4 server statement with the six D-19b types, read only, nothing more claimed', () => {
  const c = capabilityStatement();
  assert.strictEqual(c.resourceType, 'CapabilityStatement'); assert.strictEqual(c.fhirVersion, FHIR_VERSION); assert.strictEqual(FHIR_VERSION, '4.0.1');
  assert.strictEqual(c.kind, 'instance'); assert.strictEqual(c.status, 'draft'); assert.strictEqual(c.experimental, true);
  assert.deepStrictEqual(FHIR_TYPES, ['Patient', 'Encounter', 'Condition', 'Observation', 'MedicationRequest', 'AllergyIntolerance']);
  const res = c.rest[0].resource;
  assert.deepStrictEqual(res.map((x) => x.type), FHIR_TYPES);
  for (const x of res) assert.deepStrictEqual(x.interaction, [{ code: 'read' }], x.type + ' claims read only');
  assert.ok(!JSON.stringify(c).includes('search-type') && !JSON.stringify(c).includes('"smart'), 'search and SMART are not claimed yet');
  assert.match(c.description, /Synthetic data only/);
});
