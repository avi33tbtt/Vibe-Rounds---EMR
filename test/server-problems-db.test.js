'use strict';
// S4.02b: SNOMED search and problem list routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
let admin, pool, srv, base, dbName;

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
  await A.createUser(pool, { username: 'doc', password: PW, role: 'doctor' });
  for (const role of ['viewer', 'admin', 'lab']) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/problems').problemRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const call = async (who, path, body) => {
  const login = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: who, password: PW }) });
  const headers = { cookie: login.headers.get('set-cookie').split(';')[0], 'content-type': 'application/json' };
  const r = await fetch(base + path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  return { status: r.status, body: await r.json() };
};
const patient = async () => (await call('doc', '/patients', { family: 'Test', given: 'Asha', gender: 'female', birthDate: '1970-03-05' })).body.patient.id;
const problems = async (pid) => (await call('doc', `/patients/${pid}/chart`)).body.problems;

test('search gives SNOMED CT concepts only', { skip }, async () => {
  const r = await call('doc', '/terminology/conditions?q=diab');
  assert.ok(r.body.concepts.some((c) => c.code === '44054006' && c.status === 'unverified'));
  assert.deepStrictEqual((await call('doc', '/terminology/conditions?q=metformin')).body.concepts, []);
  assert.strictEqual((await call('doc', '/terminology/conditions')).status, 400);
  assert.strictEqual((await call('lab', '/terminology/conditions?q=diab')).status, 403);
});

test('add, change status, entered in error; a stale version is refused', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/problems`;
  const added = await call('doc', url, { code: '44054006', onset: '2020-05-01', display: 'made up by caller' });
  assert.strictEqual(added.status, 201);
  const one = `${url}/${added.body.id}`;
  let [p] = await problems(pid);
  assert.deepStrictEqual([p.display, p.clinicalStatus, p.verificationStatus, p.onset], ['Diabetes mellitus type 2', 'active', 'confirmed', '2020-05-01']);
  assert.deepStrictEqual((await call('doc', one + '/status', { clinicalStatus: 'resolved', expectedVersion: 1 })).body, { id: added.body.id, version: 2 });
  assert.strictEqual((await call('doc', one + '/status', { clinicalStatus: 'active', expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('doc', one + '/entered-in-error', { expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('doc', one + '/status', { clinicalStatus: 'active' })).status, 400);
  assert.strictEqual((await call('doc', one + '/status', { clinicalStatus: 'cured', expectedVersion: 2 })).status, 400);
  [p] = await problems(pid);
  assert.deepStrictEqual([p.clinicalStatus, p.version], ['resolved', 2]);
  assert.strictEqual((await call('doc', one + '/entered-in-error', { expectedVersion: 2 })).status, 200);
  assert.deepStrictEqual(await problems(pid), []);
});

test('refused roles, another patient and bad input write nothing', { skip }, async () => {
  const a = await patient(), b = await patient();
  const { id } = (await call('doc', `/patients/${a}/problems`, { code: '44054006' })).body;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Condition'")).rows[0].n;
  const before = await rows();
  for (const who of ['viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { code: '44054006' }], [`/${id}/status`, { clinicalStatus: 'resolved', expectedVersion: 1 }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, `/patients/${a}/problems${path}`, body)).status, 403, who + path);
    }
  }
  assert.strictEqual((await call('doc', `/patients/${b}/problems/${id}/status`, { clinicalStatus: 'resolved', expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doc', `/patients/${b}/problems/${id}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  for (const bad of [{}, { code: '6809' }, { code: 44054006 }, { code: '44054006', onset: 'yesterday' }, { code: '44054006', verificationStatus: 'refuted' }]) {
    assert.strictEqual((await call('doc', `/patients/${a}/problems`, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual((await call('doc', '/patients/no-such/problems', { code: '44054006' })).status, 400);
  assert.strictEqual(await rows(), before);
});
