'use strict';
// S4.06a: procedure routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/encounters').encounterRoutes(pool)(api); require('../src/server/procedures').procedureRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const list = async (pid, who = 'doctor') => (await call(who, `/patients/${pid}/procedures`)).body.procedures;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'Procedure' AND c.id = $1", [id])).rows[0].json;
const SNOMED = 'http://snomed.info/sct', APPY = '80146002';

test('search finds procedures only; record, list, change status, entered in error; the server writes the display and subject', { skip }, async () => {
  const found = await call('nurse', '/terminology/procedures?q=appendectomy');
  assert.deepStrictEqual(found.body.concepts.map((c) => c.code), [APPY]);
  assert.strictEqual(found.body.concepts[0].status, 'unverified');
  for (const q of ['fever', 'diabetes', 'hypertension', 'rash']) assert.deepStrictEqual((await call('doctor', '/terminology/procedures?q=' + q)).body.concepts, [], q);   // conditions are not procedures
  for (const bad of ['', '%20', 'x'.repeat(101)]) assert.strictEqual((await call('doctor', '/terminology/procedures?q=' + bad)).status, 400, bad);
  for (const who of ['admin', 'lab']) assert.strictEqual((await call(who, '/terminology/procedures?q=appendectomy')).status, 403, who);
  const pid = await patient(), url = `/patients/${pid}/procedures`;
  const added = await call('nurse', url, { code: APPY, performed: '2026-12-01T09:30:00', display: 'made up', subject: { reference: 'Patient/other' }, id: 'mine' });
  assert.strictEqual(added.status, 201);
  const rec = await stored(added.body.id);
  assert.deepStrictEqual([rec.status, rec.code.coding[0], rec.subject.reference, rec.performedDateTime, rec.id === 'mine'],
    ['completed', { system: SNOMED, code: APPY, display: 'Appendectomy' }, 'Patient/' + pid, '2026-12-01T09:30:00+05:45', false]);
  const [p] = await list(pid, 'viewer');
  assert.deepStrictEqual([p.code, p.display, p.status, p.version, p.id, p.performed], [APPY, 'Appendectomy', 'completed', 1, added.body.id, '2026-12-01T09:30:00+05:45']);
  const one = `${url}/${added.body.id}`;
  assert.strictEqual((await call('doctor', one + '/status', { status: 'stopped' })).status, 400);                            // no version
  assert.strictEqual((await call('doctor', one + '/status', { status: 'entered-in-error', expectedVersion: 1 })).status, 400); // own route
  assert.strictEqual((await call('doctor', one + '/status', { status: 'nonsense', expectedVersion: 1 })).status, 400);
  assert.strictEqual((await call('doctor', one + '/status', { status: 'stopped', expectedVersion: 9 })).status, 409);         // stale
  assert.deepStrictEqual((await call('doctor', one + '/status', { status: 'stopped', expectedVersion: 1 })).body, { id: added.body.id, version: 2 });
  assert.strictEqual((await list(pid))[0].status, 'stopped');
  assert.strictEqual((await call('nurse', one + '/entered-in-error', { expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('nurse', one + '/entered-in-error', { expectedVersion: 2 })).status, 200);
  assert.deepStrictEqual(await list(pid), []);
  assert.strictEqual((await call('doctor', one + '/status', { status: 'completed', expectedVersion: 3 })).status, 404);      // retired stays retired
});

test('only a procedure the search knows, with a valid past time and a known status, is recorded; newest performed first', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/procedures`;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Procedure'")).rows[0].n;
  const before = await rows();
  const t = '2026-12-01T09:00:00', tomorrow = new Date(Date.now() + 86400000).toISOString();
  for (const bad of [{}, { performed: t }, { code: '', performed: t }, { code: 5, performed: t }, { code: '386661006', performed: t }, { code: '44054006', performed: t },
    { code: 'no-such', performed: t }, { code: 'x'.repeat(21), performed: t }, { code: APPY }, { code: APPY, performed: '' }, { code: APPY, performed: 'yesterday' },
    { code: APPY, performed: '2026-13-45' }, { code: APPY, performed: tomorrow }, { code: APPY, performed: 20261201 }, { code: APPY, performed: t, status: 'entered-in-error' },
    { code: APPY, performed: t, status: 'done' }]) {
    assert.strictEqual((await call('doctor', url, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual(await rows(), before);
  const older = (await call('doctor', url, { code: APPY, performed: '2026-11-01' })).body.id;
  const newer = (await call('doctor', url, { code: '399208008', performed: '2026-12-02T08:00:00Z', status: 'in-progress' })).body.id;
  assert.deepStrictEqual((await list(pid)).map((p) => [p.id, p.status]), [[newer, 'in-progress'], [older, 'completed']]);
});

test('this patient only: another patient, a non-procedure record and an unknown patient are not reachable', { skip }, async () => {
  const a = await patient(), b = await patient();
  const mine = (await call('doctor', `/patients/${a}/procedures`, { code: APPY, performed: '2026-12-01' })).body.id;
  const cond = (await call('doctor', `/patients/${a}/problems`, { code: '44054006' })).body;
  assert.strictEqual((await call('doctor', `/patients/${b}/procedures/${mine}/status`, { status: 'stopped', expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', `/patients/${b}/procedures/${mine}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', `/patients/${a}/procedures/${cond.id || 'none'}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.deepStrictEqual(await list(b), []);
  assert.strictEqual((await call('doctor', '/patients/no-such/procedures')).status, 404);
});

test('doctor and nurse record; viewer reads only; lab and admin are refused; permission comes before the body', { skip }, async () => {
  const a = await patient(), url = `/patients/${a}/procedures`;
  const { body: { id } } = await call('doctor', url, { code: APPY, performed: '2026-12-01' });
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Procedure'")).rows[0].n;
  const before = await rows();
  for (const who of ['viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { code: APPY, performed: '2026-12-01' }], [`/${id}/status`, { status: 'stopped', expectedVersion: 1 }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, url + path, body)).status, 403, who + path);
    }
  }
  for (const who of ['doctor', 'nurse', 'viewer']) assert.strictEqual((await call(who, url)).status, 200, who);
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, url)).status, 403, who);
  assert.strictEqual((await call('viewer', url, { code: 'nonsense' })).status, 403);
  assert.strictEqual((await call('nurse', url, { code: APPY, performed: '2026-12-02' })).status, 201);
  assert.strictEqual((await call('doctor', '/patients/no-such/procedures', { code: APPY, performed: '2026-12-01' })).status, 400);
  assert.strictEqual(await rows(), before + 1);
});
