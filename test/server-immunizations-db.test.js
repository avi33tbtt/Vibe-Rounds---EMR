'use strict';
// S4.06c: immunization routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const { deidentify } = require('../src/feed/deidentify');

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
  for (const role of ['doctor', 'nurse', 'viewer', 'admin', 'lab']) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/problems').problemRoutes(pool)(api); require('../src/server/immunizations').immunizationRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const list = async (pid, who = 'doctor') => (await call(who, `/patients/${pid}/immunizations`)).body.immunizations;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'Immunization' AND c.id = $1", [id])).rows[0].json;
const count = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Immunization'")).rows[0].n;
const SNOMED = 'http://snomed.info/sct', COVID = '1119349007', FLU = '46233009';

test('search finds vaccines only; record, list, entered in error; the server writes display, status and subject', { skip }, async () => {
  const found = await call('nurse', '/terminology/vaccines?q=covid');
  assert.deepStrictEqual(found.body.concepts.map((c) => c.code), [COVID]);
  assert.strictEqual(found.body.concepts[0].status, 'unverified');
  assert.deepStrictEqual((await call('doctor', '/terminology/vaccines?q=flu')).body.concepts.map((c) => c.code), [FLU]);
  for (const q of ['fever', 'diabetes', 'appendectomy', 'penicillin']) assert.deepStrictEqual((await call('doctor', '/terminology/vaccines?q=' + q)).body.concepts, [], q);   // not vaccines
  for (const bad of ['', '%20', 'x'.repeat(101)]) assert.strictEqual((await call('doctor', '/terminology/vaccines?q=' + bad)).status, 400, bad);
  for (const who of ['admin', 'lab']) assert.strictEqual((await call(who, '/terminology/vaccines?q=covid')).status, 403, who);
  const pid = await patient(), url = `/patients/${pid}/immunizations`;
  const added = await call('nurse', url, { code: COVID, occurrence: '2026-12-01T09:30:00', lot: 'AB1234', display: 'made up', status: 'not-done', patient: { reference: 'Patient/other' }, id: 'mine' });
  assert.strictEqual(added.status, 201);
  const rec = await stored(added.body.id);
  assert.deepStrictEqual([rec.status, rec.vaccineCode.coding, rec.patient.reference, rec.occurrenceDateTime, rec.lotNumber, rec.id === 'mine'],
    ['completed', [{ system: SNOMED, code: COVID, display: 'COVID-19 mRNA vaccine' }], 'Patient/' + pid, '2026-12-01T09:30:00+05:45', 'AB1234', false]);
  const [i] = await list(pid, 'viewer');
  assert.deepStrictEqual([i.code, i.display, i.status, i.version, i.id, i.occurrence, i.lot], [COVID, 'COVID-19 mRNA vaccine', 'completed', 1, added.body.id, '2026-12-01T09:30:00+05:45', 'AB1234']);
  const one = `${url}/${added.body.id}`;
  assert.strictEqual((await call('doctor', one + '/entered-in-error', {})).status, 400);                              // no version
  assert.strictEqual((await call('doctor', one + '/entered-in-error', { expectedVersion: '1' })).status, 400);
  assert.strictEqual((await call('doctor', one + '/entered-in-error', { expectedVersion: 9 })).status, 409);          // stale
  assert.deepStrictEqual((await call('nurse', one + '/entered-in-error', { expectedVersion: 1 })).body, { id: added.body.id, version: 2 });
  assert.deepStrictEqual(await list(pid), []);
  assert.strictEqual((await call('doctor', one + '/entered-in-error', { expectedVersion: 2 })).status, 409);          // retired stays retired (store refuses a change)
  assert.strictEqual((await pool.query("SELECT status FROM emr.current WHERE type = 'Immunization' AND id = $1", [added.body.id])).rows[0].status, 'entered-in-error');
});

test('only a vaccine the search knows, with a valid past date and a plain lot, is recorded; newest first; the lot never reaches the feed', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/immunizations`, before = await count();
  const t = '2026-12-01', tomorrow = new Date(Date.now() + 2 * 86400000).toISOString();
  for (const bad of [{}, { occurrence: t }, { code: '', occurrence: t }, { code: 5, occurrence: t }, { code: '386661006', occurrence: t }, { code: '80146002', occurrence: t },
    { code: '140', occurrence: t }, { code: 'no-such', occurrence: t }, { code: 'x'.repeat(21), occurrence: t }, { code: COVID }, { code: COVID, occurrence: '' },
    { code: COVID, occurrence: 'yesterday' }, { code: COVID, occurrence: '2026-13-45' }, { code: COVID, occurrence: tomorrow }, { code: COVID, occurrence: 20261201 },
    { code: COVID, occurrence: t, lot: 'x'.repeat(51) }, { code: COVID, occurrence: t, lot: 5 }, { code: COVID, occurrence: t, lot: ' AB1' }, { code: COVID, occurrence: t, lot: 'A\nB' }]) {
    assert.strictEqual((await call('doctor', url, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual(await count(), before);
  const older = (await call('doctor', url, { code: COVID, occurrence: '2026-11-01' })).body.id;
  const newer = (await call('doctor', url, { code: FLU, occurrence: '2026-12-02T08:00:00Z', lot: 'Z9' })).body.id;
  const noSeconds = (await call('doctor', url, { code: FLU, occurrence: '2026-10-05T07:15' })).body.id;   // a browser date-time field sends no seconds
  assert.strictEqual((await stored(noSeconds)).occurrenceDateTime, '2026-10-05T07:15:00+05:45');
  assert.deepStrictEqual((await list(pid)).map((i) => i.id), [newer, older, noSeconds]);
  assert.strictEqual((await list(pid))[1].lot, null);
  const feed = deidentify(await stored(newer), { key: 'k'.repeat(32) });   // the de-identifier allow-list drops the lot (S3.03a)
  assert.ok(!JSON.stringify(feed).includes('Z9') && !('lotNumber' in feed));
});

test('this patient only: another patient, a non-immunization record and an unknown patient are not reachable', { skip }, async () => {
  const a = await patient(), b = await patient();
  const mine = (await call('doctor', `/patients/${a}/immunizations`, { code: COVID, occurrence: '2026-12-01' })).body.id;
  const cond = (await call('doctor', `/patients/${a}/problems`, { code: '44054006' })).body;
  assert.strictEqual((await call('doctor', `/patients/${b}/immunizations/${mine}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', `/patients/${a}/immunizations/${cond.id || 'none'}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.deepStrictEqual(await list(b), []);
  assert.strictEqual((await call('doctor', '/patients/no-such/immunizations')).status, 404);
  assert.strictEqual((await list(a)).length, 1);
});

test('doctor and nurse record; viewer reads only; lab and admin are refused; permission comes before the body', { skip }, async () => {
  const a = await patient(), url = `/patients/${a}/immunizations`;
  const { body: { id } } = await call('doctor', url, { code: COVID, occurrence: '2026-12-01' });
  const before = await count();
  for (const who of ['viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { code: COVID, occurrence: '2026-12-01' }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, url + path, body)).status, 403, who + path);
    }
  }
  for (const who of ['doctor', 'nurse', 'viewer']) assert.strictEqual((await call(who, url)).status, 200, who);
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, url)).status, 403, who);
  assert.strictEqual((await call('viewer', url, { code: 'nonsense' })).status, 403);
  assert.strictEqual((await call('nurse', url, { code: FLU, occurrence: '2026-12-02' })).status, 201);
  assert.strictEqual((await call('doctor', '/patients/no-such/immunizations', { code: COVID, occurrence: '2026-12-01' })).status, 400);
  assert.strictEqual(await count(), before + 1);
});
