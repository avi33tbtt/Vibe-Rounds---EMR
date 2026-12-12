'use strict';
// S14.05: context builder and the vendored VCF resolver. The database test needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { buildContext } = require('../src/context/builder');
const { writeElement } = require('../src/context/writer');
const { buildPatientBundle } = require('../src/vcf/bundle');
const S = require('../src/store/resources');
const { makeFixtureStore, skipReason } = require('./helpers/fixture-store');

const vendor = path.join(__dirname, '..', 'vendor', 'vcf');
const SN = 'http://snomed.info/sct', LN = 'http://loinc.org';
const fixtures = path.join(__dirname, '..', 'contracts', 'fixtures');

test('the vendored VCF files are unchanged', () => {
  const pin = JSON.parse(fs.readFileSync(path.join(vendor, 'pin.json'), 'utf8'));
  for (const [file, sum] of Object.entries(pin.files)) {
    assert.strictEqual('sha256:' + crypto.createHash('sha256').update(fs.readFileSync(path.join(vendor, file))).digest('hex'), sum, file);
  }
});

test('the same record gives the same context, in any order', () => {
  const { bundles } = JSON.parse(fs.readFileSync(path.join(fixtures, 'index.json'), 'utf8'));
  for (const b of bundles) {
    const bundle = JSON.parse(fs.readFileSync(path.join(fixtures, b.file), 'utf8'));
    const patientId = bundle.entry.find((e) => e.resource.resourceType === 'Patient').resource.id;
    const at = { patientId, asOf: '2026-12-08' };
    const context = buildContext(bundle, at);
    assert.strictEqual(context.status, 'ok', b.file);
    assert.deepStrictEqual(buildContext({ ...bundle, entry: [...bundle.entry].reverse() }, at), context, b.file);
  }
  assert.throws(() => buildContext({}, { patientId: 'x' }), TypeError);
});

test('what the writer records is read, and entered in error is left out', { skip: skipReason() || false }, async () => {
  const db = await makeFixtureStore();
  try {
    const user = db.users.doctor;
    const patientId = 'pt-context';
    await S.create(db.client, user, { resourceType: 'Patient', id: patientId, gender: 'female', birthDate: '1990-01-01' });
    await S.create(db.client, user, { resourceType: 'Encounter', id: 'enc-context', status: 'in-progress',
      class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/' + patientId } });
    const element = (id, system, code, extra) => ({ id, version: '0.1.0', name: id, kind: 'observation', anchor: { codes: [{ system, code }] }, ...extra });
    const write = (el, value) => writeElement(db.client, user, { patientId, encounterId: 'enc-context', element: el, value });
    await write(element('core.fever', SN, '386661006', { kind: 'condition' }), true);
    const temp = await write(element('core.body-temperature', LN, '8310-5', { value: { valueType: 'quantity', unit: 'Cel' } }), 38.6);
    const read = async () => buildContext(await buildPatientBundle(db.client, user, patientId), { patientId, asOf: '2026-12-13' });
    let context = await read();
    assert.deepStrictEqual(context.triggers, [SN + '|386661006']);
    assert.strictEqual(context.conditions.length, 0);
    assert.strictEqual(context.observations[LN + '|8310-5'].value, 38.6);
    await S.markEnteredInError(db.client, user, 'Observation', temp.id, { expectedVersion: 1 });
    context = await read();
    assert.strictEqual(context.observations[LN + '|8310-5'], undefined);
  } finally { await db.close(); }
});
