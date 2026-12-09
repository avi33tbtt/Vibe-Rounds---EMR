'use strict';
// S4.07i2a: code search for one queued element. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
const SN = 'http://snomed.info/sct', RX = 'http://www.nlm.nih.gov/research/umls/rxnorm';
const fx = require('../contracts/fixtures/pt-dm2htn-c.json').entry.map((e) => e.resource);
const patient = fx.find((r) => r.resourceType === 'Patient'), allergy = fx.find((r) => r.resourceType === 'AllergyIntolerance');
const PATH = 'reaction[0].manifestation[0]';
let admin, pool, srv, base, dbName, doctor;
const cookies = {};

test.before(async () => {
  if (skip) return;
  const { Client, Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  const u = new URL(ADMIN); u.pathname = '/' + dbName;
  pool = new Pool({ connectionString: u.toString() });
  const c = await pool.connect(); await migrate(c); c.release();
  for (const role of ROLES) await A.createUser(pool, { username: role, password: PW, role });
  doctor = (await A.login(pool, 'doctor', PW)).user;
  srv = createApp({ pool, routes: (api) => { require('../src/server/coding-queue').codingQueueRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  await S.create(pool, doctor, patient);
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

async function get(who, params) {
  const headers = { 'content-type': 'application/json' };
  if (who) {
    if (!cookies[who]) { const l = await fetch(base + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) }); cookies[who] = l.headers.get('set-cookie').split(';')[0]; }
    headers.cookie = cookies[who];
  }
  const r = await fetch(base + '/coding/queue/search?' + new URLSearchParams(params), { headers });
  return { status: r.status, body: await r.json() };
}
const q = (id, extra = {}) => ({ type: 'AllergyIntolerance', id, path: PATH, resourceVersion: '1', q: 'rash', ...extra });
const mk = (id) => S.create(pool, doctor, { ...allergy, id, reaction: [{ manifestation: [{ text: 'rash' }] }] });
const audit = async () => (await pool.query("SELECT outcome FROM emr.audit_log WHERE action = 'coding.review' ORDER BY id")).rows.map((r) => r.outcome);
const legacy = (id) => pool.query(`INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by) VALUES ('AllergyIntolerance', $1, 1, $2, 'active', $3, 'legacy')`,
  [id, patient.id, JSON.stringify({ resourceType: 'AllergyIntolerance', id, patient: { reference: 'Patient/' + patient.id }, code: { text: 'penicillin' } })]);

test('only the doctor searches; every other role gets 403 before the query is judged; one audit row per call', { skip }, async () => {
  await mk('s1');
  const before = (await audit()).length;
  for (const who of ['nurse', 'viewer', 'admin', 'lab']) assert.strictEqual((await get(who, {})).status, 403, who);
  assert.strictEqual((await get(null, q('s1'))).status, 401);
  assert.deepStrictEqual((await audit()).slice(before), ['refused', 'refused', 'refused', 'refused']);
  const ok = await get('doctor', q('s1'));
  assert.strictEqual(ok.status, 200);
  assert.strictEqual((await audit()).length, before + 5);
});

test('a manifestation takes SNOMED CT only; the demo subset answers; the answer names the allowed systems and carries no other system', { skip }, async () => {
  const r = (await get('doctor', q('s1'))).body;
  assert.deepStrictEqual(r.systems, [{ system: SN, name: 'SNOMED CT' }]);
  assert.deepStrictEqual(r.results.map((x) => [x.system, x.code, x.display]), [[SN, '271807003', 'Skin rash']]);
  assert.ok(r.results.every((x) => x.system === SN));
  assert.deepStrictEqual((await get('doctor', q('s1', { q: 'zzzz' }))).body.results, []);
  assert.deepStrictEqual((await get('doctor', q('s1', { q: 'metformin' }))).body.results, [], 'a drug is not offered for a manifestation');
});

test('an allergy substance allows two systems: both are searched, or one is chosen; ICD and a system the rules refuse are 400', { skip }, async () => {
  await legacy('s2');
  const e = { type: 'AllergyIntolerance', id: 's2', path: 'code', resourceVersion: '1' };
  const both = (await get('doctor', { ...e, q: 'penicillin' })).body;
  assert.deepStrictEqual(both.systems.map((s) => s.system).sort(), [RX, SN].sort());
  assert.ok(both.results.some((x) => x.system === RX && x.code === '7980'));
  const one = (await get('doctor', { ...e, q: 'penicillin', system: RX })).body;
  assert.ok(one.results.length && one.results.every((x) => x.system === RX));
  const wide = (await get('doctor', { ...e, q: 'in' })).body.results;   // matches both systems in the demo subset
  assert.ok(wide.some((x) => x.system === SN) && wide.some((x) => x.system === RX), 'with no system chosen both are searched');
  for (const sys of [SN, RX]) assert.ok((await get('doctor', { ...e, q: 'in', system: sys })).body.results.every((x) => x.system === sys), 'only the chosen system: ' + sys);
  for (const system of ['http://hl7.org/fhir/sid/icd-10', 'http://loinc.org', 'urn:nothing']) assert.strictEqual((await get('doctor', { ...e, q: 'x', system })).status, 400, system);
});

test('refusals: stale version 409, unknown or coded element 404, bad query 400; nothing is stored', { skip }, async () => {
  const n0 = (await pool.query('SELECT count(*) n FROM emr.coding_review')).rows[0].n;
  assert.strictEqual((await get('doctor', q('s1', { resourceVersion: '2' }))).status, 409);
  assert.strictEqual((await get('doctor', q('nope'))).status, 404);
  assert.strictEqual((await get('doctor', q('s1', { path: 'reaction[0].manifestation[5]' }))).status, 404);
  await S.create(pool, doctor, { ...allergy, id: 's3', reaction: [{ manifestation: [{ coding: [{ system: SN, code: '271807003', display: 'Skin rash' }], text: 'rash' }] }] });
  assert.strictEqual((await get('doctor', q('s3'))).status, 404, 'a coded element is not in the queue');
  for (const bad of [{ q: '' }, { q: 'x'.repeat(101) }, { resourceVersion: '0' }, { resourceVersion: 'a' }, { path: '__proto__ x' }, { type: 'A/B' }]) assert.strictEqual((await get('doctor', q('s1', bad))).status, 400, JSON.stringify(bad));
  assert.strictEqual((await pool.query('SELECT count(*) n FROM emr.coding_review')).rows[0].n, n0);
});

test('a loaded release replaces the demo subset for its system; at most 10 results per system', { skip }, async () => {
  const store = require('../src/terminology/store');
  const { makeCatalog } = require('../src/terminology');
  const records = Array.from({ length: 14 }, (_, i) => ({ system: SN, code: '99000' + String(i).padStart(2, '0'), display: 'Rash kind ' + i, version: 'rf2-20260101', status: 'verified' }));
  await store.saveRelease(pool, makeCatalog(records, 'test release'));
  const r = (await get('doctor', q('s1', { q: 'rash' }))).body.results;
  assert.strictEqual(r.length, 10);
  assert.ok(r.every((x) => x.code.startsWith('99000')), 'the demo Skin rash is gone once a release is loaded');
});
