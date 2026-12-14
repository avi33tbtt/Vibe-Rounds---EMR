'use strict';
// S20.04d2 (W19): one Observation from VCF $extract, written as a real record, on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../src/store/resources');
const { makeFixtureStore, skipReason } = require('./helpers/fixture-store');
const { checkExtractTransaction } = require('../src/fhir/extract-transaction');
const { writeExtracted } = require('../src/context/extract-writer');

const skip = skipReason() || false;
let db, patientId, otherId;
const element = (id, system, code, extra) => ({ id, version: '0.1.0', name: id, kind: 'observation', anchor: { codes: [{ system, code, version: 'demo-1' }] }, ...extra });
const temperature = element('core.body-temperature', 'http://loinc.org', '8310-5', { value: { valueType: 'quantity', unit: 'Cel', plausibleRange: { low: 25, high: 45 } } });
const elements = [temperature, element('core.heart-rate', 'http://loinc.org', '8867-4', { value: { valueType: 'quantity', unit: '/min' } })];
// the real Bundle VCF made (a9c8b3d), through the d1 check: the same item the route will hand over
const real = checkExtractTransaction(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', 'fixtures', 'vcf-extract-transaction.json'), 'utf8'))).observations[0];

test.before(async () => {
  if (skip) return;
  db = await makeFixtureStore();
  [patientId, otherId] = (await db.client.query("SELECT id FROM emr.current WHERE type = 'Patient' ORDER BY id")).rows.map((r) => r.id);
  await S.create(db.client, db.users.doctor, { resourceType: 'Encounter', id: 'enc-1', status: 'in-progress',
    class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/' + patientId } });
});
test.after(async () => { if (db) await db.close(); });

const write = (who, extra = {}) => writeExtracted(db.client, db.users[who], { patientId, encounterId: 'enc-1', observation: real, elements, ...extra });
const count = async () => Number((await db.client.query("SELECT count(*) AS n FROM emr.resource WHERE type IN ('Observation', 'Provenance')")).rows[0].n);
const get = async (type, id) => (await S.get(db.client, db.users.doctor, type, id)).json;
const refused = async (start, pattern) => {
  const before = await count();
  await assert.rejects(start, pattern);
  assert.strictEqual(await count(), before, 'nothing stored');
};

test('the Observation keeps the id VCF gave it, with encounter, code, value and Provenance', { skip }, async () => {
  const r = await write('nurse');
  assert.strictEqual(r.existing, false); assert.strictEqual(r.id, real.id);
  const o = await get('Observation', real.id);
  assert.strictEqual(o.encounter.reference, 'Encounter/enc-1'); assert.strictEqual(o.subject.reference, 'Patient/' + patientId);
  assert.strictEqual(o.code.coding[0].code, '8310-5'); assert.strictEqual(o.valueQuantity.value, 38.6); assert.strictEqual(o.valueQuantity.code, 'Cel');
  assert.strictEqual(o.category[0].coding[0].code, 'vital-signs');
  const p = await get('Provenance', r.provenanceId);
  assert.strictEqual(p.target[1].reference, 'Observation/' + real.id);
  assert.deepStrictEqual(p.policy, ['urn:vibe-rounds:element:core.body-temperature:0.1.0']);
});

test('sending it again is not a second record', { skip }, async () => {
  const before = await count();
  const r = await write('doctor');
  assert.strictEqual(r.existing, true); assert.strictEqual(r.id, real.id); assert.strictEqual(r.provenanceId, undefined);
  assert.strictEqual(await count(), before, 'no new Observation and no second Provenance');
});

test('another value, time or patient under the same id is a conflict, and nothing changes', { skip }, async () => {
  await refused(() => write('doctor', { observation: { ...real, value: 39.1 } }), S.ConflictError);
  await refused(() => write('doctor', { observation: { ...real, effective: '2026-12-13T08:00:00.000Z' } }), S.ConflictError);
  await refused(() => write('doctor', { patientId: otherId }), /encounter of this patient/);
  assert.strictEqual((await get('Observation', real.id)).valueQuantity.value, 38.6);
});

test('refusals store nothing', { skip }, async () => {
  const fresh = { ...real, id: 'vcf-fresh-1' };
  const w = (extra) => write('doctor', { observation: fresh, ...extra });
  await refused(() => w({ observation: { ...fresh, code: '99999-9' } }), /no installed element for/);
  await refused(() => w({ elements: [...elements, { ...temperature, id: 'other.temperature' }] }), /share http:\/\/loinc.org 8310-5/);
  await refused(() => w({ observation: { ...fresh, unit: '[degF]' } }), /no conversion is done/);
  await refused(() => w({ observation: { ...fresh, status: 'amended' } }), /only "final"/);
  await refused(() => w({ observation: { ...fresh, value: 386 } }), /outside the plausible range/);
  await refused(() => w({ encounterId: undefined }), /encounter is required/);
  await refused(() => w({ encounterId: 'no-such' }), /encounter of this patient/);
  await refused(() => w({ elements: [] }), /no installed element for/);
  for (const who of ['lab', 'viewer', 'admin']) await refused(() => write(who, { observation: fresh }), /may not create|only a doctor or a nurse/);
  await refused(() => write('viewer'), /may not create|only a doctor or a nurse/);   // a refused role learns nothing about the existing record
});
