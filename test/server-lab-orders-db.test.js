'use strict';
// S4.05a: lab order routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const CLASS = 'http://terminology.hl7.org/CodeSystem/v3-ActCode';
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
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/encounters').encounterRoutes(pool)(api); require('../src/server/lab-orders').labOrderRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const list = async (pid, who = 'doctor') => (await call(who, `/patients/${pid}/lab-orders`)).body.orders;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'ServiceRequest' AND c.id = $1", [id])).rows[0].json;
const LOINC = 'http://loinc.org', CAT = 'http://terminology.hl7.org/CodeSystem/observation-category';
const A1C = '4548-4';

test('search finds lab tests, never vital signs; order, list, cancel, entered in error; the server writes everything but the code', { skip }, async () => {
  const found = await call('nurse', '/terminology/lab-tests?q=a1c');
  assert.deepStrictEqual(found.body.concepts.map((c) => c.code), [A1C]);
  for (const q of ['heart rate', 'blood pressure', 'systolic', 'temperature', 'pulse']) assert.deepStrictEqual((await call('doctor', '/terminology/lab-tests?q=' + encodeURIComponent(q))).body.concepts, [], q);
  for (const bad of ['', '%20', 'x'.repeat(101)]) assert.strictEqual((await call('doctor', '/terminology/lab-tests?q=' + bad)).status, 400, bad);
  assert.strictEqual((await call('admin', '/terminology/lab-tests?q=a1c')).status, 403);
  const pid = await patient(), url = `/patients/${pid}/lab-orders`;
  const added = await call('doctor', url, { code: A1C, status: 'completed', display: 'made up', intent: 'plan', authoredOn: '1999-01-01' });
  assert.strictEqual(added.status, 201);
  const rec = await stored(added.body.id);
  assert.deepStrictEqual([rec.status, rec.intent, rec.category[0].coding[0].code, rec.code.coding[0], rec.subject.reference],
    ['active', 'order', 'laboratory', { system: LOINC, code: A1C, display: 'Hemoglobin A1c/Hemoglobin.total in Blood' }, 'Patient/' + pid]);
  assert.ok(Math.abs(Date.parse(rec.authoredOn) - Date.now()) < 60000);                              // now, from the server clock
  const [o] = await list(pid);
  assert.deepStrictEqual([o.code, o.status, o.version, o.id], [A1C, 'active', 1, added.body.id]);
  const one = `${url}/${added.body.id}`;
  assert.strictEqual((await call('doctor', one + '/status', { status: 'revoked' })).status, 400);                           // no version
  assert.strictEqual((await call('doctor', one + '/status', { status: 'completed', expectedVersion: 1 })).status, 400);     // only revoked here
  assert.strictEqual((await call('doctor', one + '/status', { status: 'revoked', expectedVersion: 9 })).status, 409);       // stale
  assert.deepStrictEqual((await call('doctor', one + '/status', { status: 'revoked', expectedVersion: 1 })).body, { id: added.body.id, version: 2 });
  assert.strictEqual((await list(pid))[0].status, 'revoked');
  assert.strictEqual((await call('doctor', one + '/status', { status: 'revoked', expectedVersion: 2 })).status, 409);       // already cancelled
  assert.strictEqual((await call('doctor', one + '/entered-in-error', { expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('doctor', one + '/entered-in-error', { expectedVersion: 2 })).status, 200);
  assert.deepStrictEqual(await list(pid), []);
});

test('only a LOINC lab test the search knows can be ordered; newest first', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/lab-orders`;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'ServiceRequest'")).rows[0].n;
  const before = await rows();
  for (const bad of [{}, { code: '' }, { code: 5 }, { code: '8867-4' }, { code: '85354-9' }, { code: '8310-5' }, { code: 'no-such' }, { code: '6809' }, { code: 'x'.repeat(21) }]) {
    assert.strictEqual((await call('doctor', url, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual(await rows(), before);
  const first = (await call('doctor', url, { code: A1C })).body.id;
  await new Promise((r) => setTimeout(r, 15));
  const second = (await call('doctor', url, { code: A1C })).body.id;
  assert.deepStrictEqual((await list(pid)).map((o) => o.id), [second, first]);
});

test('lab orders only: a vital sign or a lab result of the patient is not reachable; another patient is a 404', { skip }, async () => {
  const a = await patient(), b = await patient();
  const doc = (await pool.query("SELECT id, username, role FROM emr.users WHERE username = 'doctor'")).rows[0];
  const S = require('../src/store/resources');
  const sr = { resourceType: 'ServiceRequest', id: crypto.randomUUID(), status: 'active', intent: 'order', code: { coding: [{ system: 'http://snomed.info/sct', code: '386661006', display: 'Fever' }] },
    subject: { reference: 'Patient/' + a }, authoredOn: '2026-12-01T09:00:00+05:45' };                                // an imaging-style order with no lab category
  await S.create(pool, doc, sr);
  assert.deepStrictEqual(await list(a), []);                                                                  // not listed
  assert.strictEqual((await call('doctor', `/patients/${a}/lab-orders/${sr.id}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  const mine = (await call('doctor', `/patients/${a}/lab-orders`, { code: A1C })).body.id;
  assert.strictEqual((await call('doctor', `/patients/${b}/lab-orders/${mine}/status`, { status: 'revoked', expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', `/patients/${b}/lab-orders/${mine}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.deepStrictEqual((await list(b)), []);
});

test('doctor orders; nurse and viewer read but cannot order; lab reads; admin is refused; permission comes before the body', { skip }, async () => {
  const a = await patient(), url = `/patients/${a}/lab-orders`;
  const { body: { id } } = await call('doctor', url, { code: A1C });
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'ServiceRequest'")).rows[0].n;
  const before = await rows();
  for (const who of ['nurse', 'viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { code: A1C }], [`/${id}/status`, { status: 'revoked', expectedVersion: 1 }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, url + path, body)).status, 403, who + path);
    }
  }
  for (const who of ['nurse', 'viewer', 'lab', 'doctor']) assert.strictEqual((await call(who, url)).status, 200, who);
  assert.strictEqual((await call('admin', url)).status, 403);
  assert.strictEqual((await call('nurse', url, { code: 'nonsense' })).status, 403);
  assert.strictEqual((await call('doctor', '/patients/no-such/lab-orders', { code: A1C })).status, 400);
  assert.strictEqual((await call('doctor', '/patients/no-such/lab-orders')).status, 404);
  assert.strictEqual(await rows(), before);
  const n = (await pool.query("SELECT count(*) n FROM emr.outbox WHERE type = 'Patient'")).rows[0].n;
  assert.ok(+n >= 1);
});
