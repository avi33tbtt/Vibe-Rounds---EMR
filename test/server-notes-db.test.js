'use strict';
// S4.06e1: note routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
  for (const role of ['doctor', 'nurse', 'viewer', 'admin', 'lab']) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { for (const [m, f] of [['patients', 'patientRoutes'], ['encounters', 'encounterRoutes'], ['notes', 'noteRoutes']]) require('../src/server/' + m)[f](pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const count = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'DocumentReference'")).rows[0].n;

test('add and list: newest first, text kept as typed, server writes author, time, status and content type', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/notes`;
  const enc = (await call('doctor', `/patients/${pid}/encounters`, { class: 'AMB' })).body.id;
  const first = await call('doctor', url, { text: 'Seen today.\r\n\t<script>x</script> नमस्ते', encounter: enc });
  assert.strictEqual(first.status, 201);
  const second = await call('nurse', url, { text: 'x'.repeat(10000) });
  assert.strictEqual(second.status, 201);
  const { notes } = (await call('viewer', url)).body;
  assert.deepStrictEqual(notes.map((n) => [n.id, n.author, n.encounter, n.version]), [[second.body.id, 'nurse', null, 1], [first.body.id, 'doctor', enc, 1]]);
  assert.strictEqual(notes[1].text, 'Seen today.\n\t<script>x</script> नमस्ते');
  assert.ok(Math.abs(Date.now() - Date.parse(notes[0].time)) < 60000);
  const rec = (await pool.query("SELECT json FROM emr.resource WHERE id = $1", [first.body.id])).rows[0].json;
  assert.deepStrictEqual([rec.status, rec.subject.reference, rec.content[0].attachment.contentType], ['current', 'Patient/' + pid, 'text/plain; charset=utf-8']);
});

test('nothing but text is accepted; the encounter must be this patient\'s', { skip }, async () => {
  const pid = await patient(), other = await patient(), url = `/patients/${pid}/notes`, before = await count();
  const foreign = (await call('doctor', `/patients/${other}/encounters`, { class: 'AMB' })).body.id;
  for (const bad of [{}, { text: '' }, { text: ' \n ' }, { text: 5 }, { text: ['a'] }, { text: 'x'.repeat(10001) }, { text: 'a\u0000b' }, { text: 'a\u001bb' }, { text: 'a\ud800' },
    { text: 'ok', status: 'superseded' }, { text: 'ok', author: 'me' }, { text: 'ok', content: [] }, { text: 'ok', encounter: foreign }, { text: 'ok', encounter: 'no-such' }, { text: 'ok', encounter: 7 }]) {
    assert.strictEqual((await call('doctor', url, bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  assert.strictEqual(await count(), before);
});

test('viewer reads only; lab and admin are refused; unknown patient', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/notes`, before = await count();
  for (const who of ['viewer', 'lab', 'admin']) assert.strictEqual((await call(who, url, { text: 'no' })).status, 403, who);
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, url)).status, 403, who);
  assert.strictEqual((await call('doctor', '/patients/no-such/notes')).status, 404);
  assert.strictEqual((await call('doctor', '/patients/no-such/notes', { text: 'x' })).status, 400);
  assert.strictEqual(await count(), before);
});
