'use strict';
// S14.04: element writer on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/store/resources');
const { makeFixtureStore, skipReason } = require('./helpers/fixture-store');
const { writeElement } = require('../src/context/writer');

const skip = skipReason() || false;
let db, patientId, otherId;
const element = (id, system, code, extra) => ({ id, version: '0.1.0', name: id, kind: 'observation', anchor: { codes: [{ system, code, version: 'demo-1' }] }, ...extra });
const temperature = element('core.body-temperature', 'http://loinc.org', '8310-5', { value: { valueType: 'quantity', unit: 'Cel', plausibleRange: { low: 25, high: 45 } } });
const fever = element('core.fever', 'http://snomed.info/sct', '386661006', { kind: 'condition' });

test.before(async () => {
  if (skip) return;
  db = await makeFixtureStore();
  const ids = (await db.client.query("SELECT id FROM emr.current WHERE type = 'Patient' ORDER BY id")).rows.map((r) => r.id);
  [patientId, otherId] = ids;
  await S.create(db.client, db.users.doctor, { resourceType: 'Encounter', id: 'enc-1', status: 'in-progress',
    class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/' + patientId } });
});
test.after(async () => { if (db) await db.close(); });

const write = (who, extra) => writeElement(db.client, db.users[who], { patientId, encounterId: 'enc-1', element: temperature, value: '38.6', ...extra });
const count = async () => Number((await db.client.query("SELECT count(*) AS n FROM emr.resource WHERE type IN ('Observation', 'Provenance', 'Condition')")).rows[0].n);
const get = async (type, id) => (await S.get(db.client, db.users.doctor, type, id)).json;
const refused = async (start, pattern) => {
  const before = await count();
  await assert.rejects(start, pattern);
  assert.strictEqual(await count(), before, 'nothing stored');
};

test('a measurement is saved with its encounter, code and Provenance', { skip }, async () => {
  const r = await write('nurse');
  const o = await get('Observation', r.id);
  assert.strictEqual(o.encounter.reference, 'Encounter/enc-1');
  assert.strictEqual(o.code.coding[0].code, '8310-5');
  assert.strictEqual(o.category[0].coding[0].code, 'vital-signs');
  assert.strictEqual(o.valueQuantity.value, 38.6);
  const p = await get('Provenance', r.provenanceId);
  assert.strictEqual(p.target[1].reference, 'Observation/' + r.id);
  assert.deepStrictEqual(p.policy, ['urn:vibe-rounds:element:core.body-temperature:0.1.0']);
});

test('a symptom is saved as a complaint, never a Condition', { skip }, async () => {
  const conditions = async () => (await db.client.query("SELECT 1 FROM emr.resource WHERE type = 'Condition'")).rowCount;
  const before = await conditions();
  const o = await get('Observation', (await write('doctor', { element: fever, value: true })).id);
  assert.strictEqual(o.category[0].coding[0].code, 'complaint');
  assert.strictEqual(await conditions(), before);
  await refused(() => write('nurse', { element: fever, value: true }), /may not create Condition/);
});

test('refusals store nothing', { skip }, async () => {
  const icd = element('core.body-temperature', 'http://hl7.org/fhir/sid/icd-10', 'R50', { value: temperature.value });
  const rxnorm = element('core.body-temperature', 'http://www.nlm.nih.gov/research/umls/rxnorm', '1', { value: temperature.value });
  await refused(() => write('doctor', { element: icd }), /ICD/);
  await refused(() => write('doctor', { element: rxnorm }), S.ValidationError);
  await refused(() => write('doctor', { value: '386' }), /outside the plausible range/);
  await refused(() => write('doctor', { encounterId: undefined }), /encounter is required/);
  await refused(() => write('doctor', { patientId: otherId }), /encounter of this patient/);
  await refused(() => write('doctor', { element: element('dm.type-2-diabetes', 'http://snomed.info/sct', '44054006', { kind: 'condition' }), value: true }), /Problems/);
  for (const who of ['lab', 'viewer', 'admin']) await refused(() => write(who), /may not create|only a doctor or a nurse/);
});
