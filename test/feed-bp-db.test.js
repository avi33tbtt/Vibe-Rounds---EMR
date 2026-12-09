'use strict';
// S3.04a (E3.3, part a): blood pressure component rows in the feed, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const { ensureFeed } = require('../src/feed/schema');
const { projectPending } = require('../src/feed/project');
const { pseudonym } = require('../src/feed/deidentify');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const KEY = 'test-feed-key-0123456789', PW = 'correct horse battery';
process.env.EMR_FEED_KEY = KEY;
const TAG = { system: 'urn:vcf:tag', code: 'synthetic', display: 'Synthetic test data, not a real patient' };
let admin, c, dbName, doctor;
const urlFor = (name) => { const x = new URL(ADMIN); x.pathname = '/' + name; return x.toString(); };
const obsRows = async () => (await c.query('SELECT * FROM fhir_observation_emr ORDER BY fhir_resource_id')).rows;
const QTY = (v) => ({ value: v, unit: 'mm[Hg]', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' });
const comp = (code, name, v) => ({ code: { coding: [{ system: 'http://loinc.org', code, display: name }] }, valueQuantity: QTY(v) });
const bp = (sys, dia, extra = {}) => ({ resourceType: 'Observation', id: 'bp-1', status: 'final', category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
  code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel' }] }, subject: { reference: 'Patient/pt-bp' }, effectiveDateTime: '2026-09-10T10:15:00+05:45',
  component: [comp('8480-6', 'Systolic blood pressure', sys), comp('8462-4', 'Diastolic blood pressure', dia)], meta: { tag: [TAG] }, ...extra });
const pid = pseudonym(KEY, 'Observation', 'bp-1');

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c); await ensureFeed(c);
  await A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' });
  doctor = (await A.login(c, 'u-doctor', PW)).user;
  await S.create(c, doctor, { resourceType: 'Patient', id: 'pt-bp', gender: 'male', birthDate: '1960-02-02', meta: { tag: [TAG] } });
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('a panel with components gives the parent row (no value) and one row per component, ids <parent>-<code>', { skip }, async () => {
  await S.create(c, doctor, bp(148, 92));
  await projectPending(c);
  const rows = await obsRows();
  const byId = Object.fromEntries(rows.map((r) => [r.fhir_resource_id, r]));
  assert.deepStrictEqual(Object.keys(byId).sort(), [pid, pid + '-8462-4', pid + '-8480-6'].sort());
  assert.strictEqual(byId[pid].value, null); assert.strictEqual(byId[pid].code, '85354-9');
  const sys = byId[pid + '-8480-6'], dia = byId[pid + '-8462-4'];
  assert.strictEqual(+sys.value, 148); assert.strictEqual(sys.code, '8480-6'); assert.strictEqual(sys.code_system, 'http://loinc.org'); assert.strictEqual(sys.unit, 'mm[Hg]');
  assert.strictEqual(+dia.value, 92); assert.strictEqual(dia.code, '8462-4');
  for (const r of [sys, dia]) {
    assert.strictEqual(r.patient_id, pseudonym(KEY, 'Patient', 'pt-bp'), 'same patient pseudonym');
    assert.strictEqual(r.effective_date.getTime(), byId[pid].effective_date.getTime(), 'same date and time as the panel');
    assert.strictEqual(r.fhir_resource_type, 'Observation'); assert.strictEqual(r.ingestion_batch_id, 'emr');
    assert.strictEqual(r.json_content.id, r.fhir_resource_id); assert.ok(!JSON.stringify(r).includes('bp-1'), 'no real id in a derived row');
  }
});

test('an amendment updates the component rows in place; a component that is removed loses its row', { skip }, async () => {
  const base = bp(150, 95); delete base.meta;
  await S.amend(c, doctor, { ...base, meta: { tag: [TAG] } });
  await projectPending(c);
  let rows = await obsRows();
  assert.strictEqual(rows.length, 3); assert.strictEqual(+rows.find((r) => r.code === '8480-6').value, 150); assert.strictEqual(+rows.find((r) => r.code === '8462-4').value, 95);
  const onlySys = { ...base, component: [base.component[0]] };
  await S.amend(c, doctor, { ...onlySys, meta: { tag: [TAG] } });
  assert.deepStrictEqual(await projectPending(c), { processed: 1, failed: 0, deleted: 0 }, 'stale cleanup is not an entered-in-error delete');
  rows = await obsRows();
  assert.deepStrictEqual(rows.map((r) => r.code).sort(), ['8480-6', '85354-9']);
});

test('a component without a number gets no row, and a plain observation with a similar id is not touched', { skip }, async () => {
  await S.create(c, doctor, { resourceType: 'Observation', id: 'bp-1-8480-6', status: 'final', category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
    code: { coding: [{ system: 'http://loinc.org', code: '8480-6' }] }, subject: { reference: 'Patient/pt-bp' }, effectiveDateTime: '2026-01-01', valueQuantity: QTY(111), meta: { tag: [TAG] } });
  const nonum = { resourceType: 'Observation', id: 'bp-2', status: 'final', category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
    code: { coding: [{ system: 'http://loinc.org', code: '85354-9' }] }, subject: { reference: 'Patient/pt-bp' }, effectiveDateTime: '2026-02-01', meta: { tag: [TAG] },
    component: [{ code: { coding: [{ system: 'http://loinc.org', code: '8480-6' }] }, dataAbsentReason: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/data-absent-reason', code: 'unknown' }] } }, comp('8462-4', 'Diastolic', 80)] };
  await S.create(c, doctor, nonum);
  await projectPending(c);
  const ids = (await obsRows()).map((r) => r.fhir_resource_id);
  assert.ok(!ids.includes(pseudonym(KEY, 'Observation', 'bp-2') + '-8480-6'));
  assert.ok(ids.includes(pseudonym(KEY, 'Observation', 'bp-2') + '-8462-4'));
  const plain = (await obsRows()).find((r) => r.fhir_resource_id === pseudonym(KEY, 'Observation', 'bp-1-8480-6'));
  assert.ok(plain && +plain.value === 111, 'the plain observation is still there');
  // amending bp-1 again must not delete it either
  const b = bp(151, 96); delete b.meta; await S.amend(c, doctor, { ...b, meta: { tag: [TAG] } }); await projectPending(c);
  assert.ok((await obsRows()).some((r) => r.fhir_resource_id === pseudonym(KEY, 'Observation', 'bp-1-8480-6')));
});

test('entered in error removes the panel row and all its component rows, and only those', { skip }, async () => {
  const before = (await obsRows()).length;
  const mine = (await obsRows()).filter((r) => r.fhir_resource_id.startsWith(pid)).length;     // the panel, its two components
  assert.strictEqual(mine, 3);
  await S.markEnteredInError(c, doctor, 'Observation', 'bp-1');
  assert.deepStrictEqual(await projectPending(c), { processed: 1, failed: 0, deleted: 3 });
  const after = await obsRows();
  assert.strictEqual(after.length, before - 3);
  assert.ok(!after.some((r) => r.fhir_resource_id.startsWith(pid + '-') || r.fhir_resource_id === pid));
  assert.ok(after.some((r) => r.fhir_resource_id === pseudonym(KEY, 'Observation', 'bp-2')), 'another panel is untouched');
  assert.ok(after.some((r) => r.fhir_resource_id === pseudonym(KEY, 'Observation', 'bp-1-8480-6')), 'a plain observation with a similar id is untouched');
});
