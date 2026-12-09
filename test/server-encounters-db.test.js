'use strict';
// S4.04a: encounter routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/encounters').encounterRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const list = async (pid, who = 'doctor') => (await call(who, `/patients/${pid}/encounters`)).body.encounters;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'Encounter' AND c.id = $1", [id])).rows[0].json;

test('start, list, finish, entered in error; class display and status come from the server; a stale version is refused', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/encounters`;
  const added = await call('nurse', url, { class: 'AMB', start: '2026-12-01T09:00:00', status: 'finished', display: 'made up by caller' });
  assert.strictEqual(added.status, 201);
  const one = `${url}/${added.body.id}`;
  const rec = await stored(added.body.id);
  assert.deepStrictEqual([rec.class, rec.status, rec.subject.reference, rec.period], [{ system: CLASS, code: 'AMB', display: 'ambulatory' }, 'in-progress', 'Patient/' + pid, { start: '2026-12-01T09:00:00+05:45' }]);
  let [e] = await list(pid);
  assert.deepStrictEqual([e.class, e.status, e.start, e.end, e.version], ['AMB', 'in-progress', '2026-12-01T09:00:00+05:45', null, 1]);
  assert.strictEqual((await call('doctor', one + '/status', { status: 'finished', expectedVersion: 5 })).status, 409);          // stale version
  assert.strictEqual((await call('doctor', one + '/status', { status: 'finished' })).status, 400);                              // no version
  assert.strictEqual((await call('doctor', one + '/status', { status: 'in-progress', expectedVersion: 1 })).status, 400);      // not an ending
  assert.strictEqual((await call('doctor', one + '/status', { status: 'finished', end: '2026-11-30T10:00:00', expectedVersion: 1 })).status, 400);   // ends before it starts
  assert.strictEqual((await call('doctor', one + '/status', { status: 'finished', end: '2099-01-01', expectedVersion: 1 })).status, 400);              // future
  assert.strictEqual((await call('doctor', one + '/status', { status: 'cancelled', end: '2026-12-01T10:00:00', expectedVersion: 1 })).status, 400);   // cancelled has no end
  assert.deepStrictEqual((await call('doctor', one + '/status', { status: 'finished', end: '2026-12-01T09:30:00+05:45', expectedVersion: 1 })).body, { id: added.body.id, version: 2 });
  [e] = await list(pid);
  assert.deepStrictEqual([e.status, e.start, e.end, e.version], ['finished', '2026-12-01T09:00:00+05:45', '2026-12-01T09:30:00+05:45', 2]);
  assert.strictEqual((await call('doctor', one + '/status', { status: 'cancelled', expectedVersion: 2 })).status, 409);        // only an in-progress one can end
  assert.strictEqual((await call('nurse', one + '/entered-in-error', { expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('nurse', one + '/entered-in-error', { expectedVersion: 2 })).status, 200);
  assert.deepStrictEqual(await list(pid), []);
});

test('a date-time without seconds (what a browser sends) is stored with :00 seconds', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/encounters`;
  const a = await call('nurse', url, { class: 'AMB', start: '2026-12-01T09:00' });
  assert.strictEqual(a.status, 201);
  assert.strictEqual((await stored(a.body.id)).period.start, '2026-12-01T09:00:00+05:45');
  const z = await call('nurse', url, { class: 'AMB', start: '2026-12-01T09:00Z' });
  assert.strictEqual((await stored(z.body.id)).period.start, '2026-12-01T09:00:00Z');
  const done = await call('nurse', `${url}/${a.body.id}/status`, { status: 'finished', end: '2026-12-01T09:45', expectedVersion: 1 });
  assert.strictEqual(done.status, 200);
  assert.strictEqual((await stored(a.body.id)).period.end, '2026-12-01T09:45:00+05:45');
});

test('finish with no time uses now; cancel; newest first; the three classes', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/encounters`;
  const old = (await call('doctor', url, { class: 'IMP', start: '2026-01-05' })).body.id;
  const recent = (await call('doctor', url, { class: 'EMER', start: '2026-06-05T08:00:00' })).body.id;
  const none = (await call('doctor', url, { class: 'AMB' })).body.id;                    // starts now
  assert.deepStrictEqual((await list(pid)).map((e) => e.class), ['AMB', 'EMER', 'IMP']);
  assert.strictEqual((await call('doctor', `${url}/${old}/status`, { status: 'cancelled', expectedVersion: 1 })).status, 200);
  assert.strictEqual((await call('doctor', `${url}/${recent}/status`, { status: 'finished', expectedVersion: 1 })).status, 200);
  const done = (await list(pid)).find((e) => e.id === recent);
  assert.ok(done.end && Math.abs(Date.parse(done.end) - Date.now()) < 60000);          // now, from the server clock
  assert.strictEqual((await stored(old)).period.end, undefined);                        // a cancelled one has no end
  assert.ok(none);
});

test('viewer reads; lab and admin are refused; another patient and bad input write nothing', { skip }, async () => {
  const a = await patient(), b = await patient();
  const { id } = (await call('doctor', `/patients/${a}/encounters`, { class: 'AMB' })).body;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Encounter'")).rows[0].n;
  const before = await rows();
  for (const who of ['viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { class: 'AMB' }], [`/${id}/status`, { status: 'finished', expectedVersion: 1 }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, `/patients/${a}/encounters${path}`, body)).status, 403, who + path);
    }
  }
  for (const who of ['viewer', 'nurse']) assert.strictEqual((await call(who, `/patients/${a}/encounters`)).status, 200, who);
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, `/patients/${a}/encounters`)).status, 403, who);
  // permission is judged before the body
  assert.strictEqual((await call('viewer', `/patients/${a}/encounters`, { class: 'nonsense' })).status, 403);
  assert.strictEqual((await call('doctor', `/patients/${b}/encounters/${id}/status`, { status: 'finished', expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', `/patients/${b}/encounters/${id}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  for (const bad of [{}, { class: 'amb' }, { class: 'OBSENC' }, { class: 5 }, { class: 'AMB', start: 'yesterday' }, { class: 'AMB', start: '2026-02-30' }, { class: 'AMB', start: 'December 1, 2026' }, { class: 'AMB', start: '12/01/2026' }, { class: 'AMB', start: '2026-12-01 09:00' }, { class: 'AMB', start: '2099-01-01' }, { class: 'AMB', start: 5 }]) {
    assert.strictEqual((await call('doctor', `/patients/${a}/encounters`, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual((await call('doctor', '/patients/no-such/encounters', { class: 'AMB' })).status, 400);
  assert.strictEqual(await rows(), before);
  assert.strictEqual((await call('doctor', '/patients/no-such/encounters')).status, 404);
});
