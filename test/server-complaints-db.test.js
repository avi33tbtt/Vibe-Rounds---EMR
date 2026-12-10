'use strict';
// S4.08a: complaint routes on a real PostgreSQL; a complaint is not a problem. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
  for (const role of ['viewer', 'admin', 'lab', 'nurse']) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/complaints').complaintRoutes(pool)(api); require('../src/server/vitals').vitalRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const list = async (pid, who = 'doc') => (await call(who, `/patients/${pid}/complaints`)).body.complaints;

test('add with and without onset; it is not a problem or a vital sign; entered in error', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/complaints`;
  const a = await call('doc', url, { code: '386661006', onset: '2026-12-01', display: 'made up by caller' });
  assert.strictEqual(a.status, 201);
  assert.strictEqual((await call('doc', url, { code: '49727002' })).status, 201);
  const got = await list(pid, 'nurse');
  assert.deepStrictEqual(got.map((c) => [c.display, c.onset]).sort(), [['Cough', null], ['Fever', '2026-12-01']]);
  assert.deepStrictEqual((await call('doc', `/patients/${pid}/chart`)).body.problems, []);
  assert.deepStrictEqual((await call('doc', `/patients/${pid}/vitals`)).body.vitals, []);
  assert.strictEqual(+(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Condition'")).rows[0].n, 0);
  const one = `${url}/${a.body.id}/entered-in-error`;
  assert.strictEqual((await call('doc', one, {})).status, 400);
  assert.strictEqual((await call('doc', one, { expectedVersion: 9 })).status, 409);
  assert.strictEqual((await call('doc', one, { expectedVersion: 1 })).status, 200);
  assert.deepStrictEqual((await list(pid)).map((c) => c.display), ['Cough']);
});

test('refused roles, another patient and bad input write nothing; refusals are audited', { skip }, async () => {
  const a = await patient(), b = await patient();
  const { id } = (await call('doc', `/patients/${a}/complaints`, { code: '386661006' })).body;
  const rows = async () => +(await pool.query('SELECT count(*) n FROM emr.resource')).rows[0].n;
  const before = await rows();
  for (const who of ['viewer', 'nurse', 'lab', 'admin']) {
    assert.strictEqual((await call(who, `/patients/${a}/complaints`, { code: '386661006' })).status, 403, who);
    assert.strictEqual((await call(who, `/patients/${a}/complaints/${id}/entered-in-error`, { expectedVersion: 1 })).status, 403, who);
  }
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, `/patients/${a}/complaints`)).status, 403, who);
  assert.strictEqual((await call('doc', `/patients/${b}/complaints/${id}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  for (const bad of [{}, { code: '6809' }, { code: 386661006 }, { code: '386661006', onset: 'yesterday' }]) {
    assert.strictEqual((await call('doc', `/patients/${a}/complaints`, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual(await rows(), before);
  assert.ok(+(await pool.query("SELECT count(*) n FROM emr.audit_log a WHERE row_to_json(a)::text LIKE '%nurse%' AND row_to_json(a)::text LIKE '%Condition%'")).rows[0].n > 0);
});
