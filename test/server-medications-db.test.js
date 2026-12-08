'use strict';
// S4.03c: RxNorm search and medication routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const RX = 'http://www.nlm.nih.gov/research/umls/rxnorm';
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
  for (const role of ['doctor', 'nurse', 'viewer', 'admin', 'lab']) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/medications').medicationRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const patient = async () => (await call('doctor', '/patients', { family: 'Test', given: 'Asha', gender: 'female', birthDate: '1970-03-05' })).body.patient.id;
const list = async (pid, who = 'doctor') => (await call(who, `/patients/${pid}/medications`)).body.medications;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'MedicationStatement' AND c.id = $1", [id])).rows[0].json;

test('RxNorm search gives RxNorm concepts only', { skip }, async () => {
  const r = await call('doctor', '/terminology/medications?q=metformin');
  assert.deepStrictEqual(r.body.concepts.filter((c) => c.code === '6809').map((c) => [c.display, c.status]), [['Metformin', 'unverified']]);
  assert.deepStrictEqual((await call('doctor', '/terminology/medications?q=diabetes')).body.concepts, []);   // a SNOMED CT concept is not offered
  assert.strictEqual((await call('doctor', '/terminology/medications')).status, 400);
  assert.strictEqual((await call('lab', '/terminology/medications?q=metformin')).status, 403);
});

test('add, list, stop, resume, entered in error; display from the terminology; a stale version is refused', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/medications`;
  const added = await call('doctor', url, { code: '6809', dose: '500 mg by mouth twice a day', start: '2019-03-12', display: 'made up by caller' });
  assert.strictEqual(added.status, 201);
  const one = `${url}/${added.body.id}`;
  const rec = await stored(added.body.id);
  assert.deepStrictEqual([rec.medicationCodeableConcept.coding[0].system, rec.medicationCodeableConcept.coding[0].display, rec.status, rec.subject.reference], [RX, 'Metformin', 'active', 'Patient/' + pid]);
  let [m] = await list(pid);
  assert.deepStrictEqual([m.code, m.display, m.status, m.start, m.dose, m.version], ['6809', 'Metformin', 'active', '2019-03-12', '500 mg by mouth twice a day', 1]);
  assert.deepStrictEqual((await call('doctor', one + '/status', { status: 'stopped', expectedVersion: 1 })).body, { id: added.body.id, version: 2 });
  assert.strictEqual((await call('doctor', one + '/status', { status: 'active', expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('doctor', one + '/status', { status: 'active' })).status, 400);
  assert.strictEqual((await call('doctor', one + '/status', { status: 'cancelled', expectedVersion: 2 })).status, 400);
  // the store would accept these, but only the entered-in-error route may retire a record, and intent and not-taken are not offered
  for (const st of ['entered-in-error', 'intended', 'not-taken', 'unknown']) assert.strictEqual((await call('doctor', one + '/status', { status: st, expectedVersion: 2 })).status, 400, st);
  assert.strictEqual((await list(pid))[0].version, 2);
  [m] = await list(pid);
  assert.deepStrictEqual([m.status, m.version, m.dose], ['stopped', 2, '500 mg by mouth twice a day']);     // a stopped medication stays on the list
  assert.strictEqual((await call('doctor', one + '/status', { status: 'active', expectedVersion: 2 })).status, 200);   // resume
  assert.strictEqual((await call('doctor', one + '/entered-in-error', { expectedVersion: 2 })).status, 409);
  assert.strictEqual((await call('doctor', one + '/entered-in-error', { expectedVersion: 3 })).status, 200);
  assert.deepStrictEqual(await list(pid), []);
  assert.strictEqual((await call('doctor', one + '/status', { status: 'stopped', expectedVersion: 4 })).status, 409);   // nothing can change an entered-in-error record (store: ConflictError)
});

test('active medications come first, then by name', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/medications`;
  const a = (await call('doctor', url, { code: '29046' })).body.id;      // lisinopril
  await call('doctor', url, { code: '6809' });                          // metformin
  await call('doctor', `${url}/${a}/status`, { status: 'stopped', expectedVersion: 1 });
  assert.deepStrictEqual((await list(pid)).map((m) => [m.display, m.status]), [['Metformin', 'active'], ['Lisinopril', 'stopped']]);
});

test('only a doctor writes; others read or are refused; another patient and bad input write nothing', { skip }, async () => {
  const a = await patient(), b = await patient();
  const { id } = (await call('doctor', `/patients/${a}/medications`, { code: '6809' })).body;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'MedicationStatement'")).rows[0].n;
  const before = await rows();
  for (const who of ['nurse', 'viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { code: '6809' }], [`/${id}/status`, { status: 'stopped', expectedVersion: 1 }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, `/patients/${a}/medications${path}`, body)).status, 403, who + path);
    }
  }
  // permission is judged before the body: a refused role learns nothing about it
  for (const who of ['nurse', 'viewer']) assert.strictEqual((await call(who, `/patients/${a}/medications`, { code: 'nonsense' })).status, 403, who);
  assert.strictEqual((await call('nurse', `/patients/${a}/medications`)).status, 200);
  assert.strictEqual((await call('viewer', `/patients/${a}/medications`)).status, 200);
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, `/patients/${a}/medications`)).status, 403, who);
  assert.strictEqual((await call('doctor', `/patients/${b}/medications/${id}/status`, { status: 'stopped', expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', `/patients/${b}/medications/${id}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  for (const bad of [{}, { code: 6809 }, { code: '999999' }, { code: '44054006' }, { code: '6809', dose: 5 }, { code: '6809', dose: 'x'.repeat(201) }, { code: '6809', start: 'yesterday' }]) {
    assert.strictEqual((await call('doctor', `/patients/${a}/medications`, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual((await call('doctor', '/patients/no-such/medications', { code: '6809' })).status, 400);
  assert.strictEqual(await rows(), before);
  assert.strictEqual((await call('doctor', '/patients/no-such/medications')).status, 404);
});
