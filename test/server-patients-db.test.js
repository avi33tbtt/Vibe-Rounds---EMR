'use strict';
// S4.01b: patient search and register routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
  for (const role of ['viewer', 'admin']) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: require('../src/server/patients').patientRoutes(pool), logger: { error() {} } }).listen(0, '127.0.0.1');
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
const NEW = { family: 'Testperson', given: 'Asha', gender: 'female', birthDate: '1970-03-05', mrn: 'SYN-001' };
const count = async () => +(await pool.query("SELECT count(*) n FROM emr.current WHERE type = 'Patient'")).rows[0].n;

test('a doctor registers a patient and finds it by name, MRN and id; extra fields are dropped', { skip }, async () => {
  const r = await call('doc', '/patients', { ...NEW, id: 'chosen-by-caller', deceasedBoolean: true });
  assert.strictEqual(r.status, 201);
  const { id } = r.body.patient;
  assert.notStrictEqual(id, 'chosen-by-caller');
  const stored = (await pool.query('SELECT json FROM emr.resource WHERE id = $1', [id])).rows[0].json;
  assert.strictEqual(stored.deceasedBoolean, undefined);
  assert.strictEqual(stored.meta.tag[0].code, 'synthetic');
  for (const q of ['', 'testper', 'asha testperson', 'testperson asha', 'syn-001', id]) {
    const found = await call('viewer', '/patients?q=' + encodeURIComponent(q));
    assert.deepStrictEqual(found.body, { patients: [{ id, ...NEW }], more: false }, q);
  }
  for (const q of ['%', '_', 'nobody']) assert.deepStrictEqual((await call('doc', '/patients?q=' + encodeURIComponent(q))).body.patients, []);
});

test('refused roles are audited and nothing is written', { skip }, async () => {
  const before = await count();
  assert.strictEqual((await call('viewer', '/patients', NEW)).status, 403);
  assert.strictEqual((await call('admin', '/patients', NEW)).status, 403);
  assert.strictEqual((await call('admin', '/patients')).status, 403);
  assert.strictEqual(await count(), before);
  const n = (await pool.query("SELECT count(*) n FROM emr.audit_log WHERE outcome = 'refused' AND resource_type = 'Patient'")).rows[0].n;
  assert.strictEqual(+n, 3);
});

test('bad input is refused', { skip }, async () => {
  const before = await count();
  for (const bad of [{ family: '' }, { given: 5 }, { gender: 'f' }, { birthDate: '1970-02-30' }, { birthDate: '2999-01-01' }, { birthDate: '' }, { mrn: 'x'.repeat(101) }]) {
    assert.strictEqual((await call('doc', '/patients', { ...NEW, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual((await call('doc', '/patients?q=a&q=b')).status, 400);
  assert.strictEqual(await count(), before);
});
