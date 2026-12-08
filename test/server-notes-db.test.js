'use strict';
// S4.06e1: note routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const { ensureFeed, FEED_TABLES } = require('../src/feed/schema');
const { projectPending } = require('../src/feed/project');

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
  const c = await pool.connect(); await migrate(c); await ensureFeed(c); c.release();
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

test('replace: a new version with its own author and time; history kept; stale, foreign, bad and refused changes write nothing', { skip }, async () => {
  const pid = await patient(), other = await patient(), url = `/patients/${pid}/notes`;
  const enc = (await call('doctor', `/patients/${pid}/encounters`, { class: 'AMB' })).body.id;
  const id = (await call('doctor', url, { text: 'old text', encounter: enc })).body.id;
  const [before] = (await call('doctor', url)).body.notes;
  const one = `${url}/${id}/replace`;
  assert.deepStrictEqual((await call('nurse', one, { text: 'new text', expectedVersion: 1 })).body, { id, version: 2 });
  const { notes } = (await call('viewer', url)).body;
  assert.deepStrictEqual(notes.map((n) => [n.text, n.author, n.version, n.encounter]), [['new text', 'nurse', 2, enc]]);
  assert.ok(notes[0].time > before.time);
  const history = (await pool.query('SELECT json FROM emr.resource WHERE id = $1 ORDER BY version', [id])).rows;
  assert.deepStrictEqual(history.map((r) => Buffer.from(r.json.content[0].attachment.data, 'base64').toString()), ['old text', 'new text']);
  const n = await count();
  assert.strictEqual((await call('doctor', one, { text: 'late', expectedVersion: 1 })).status, 409);
  for (const bad of [{ text: 'x' }, { text: 'x', expectedVersion: '2' }, { text: ' ', expectedVersion: 2 }, { text: 'x'.repeat(10001), expectedVersion: 2 }, { text: 'x', expectedVersion: 2, status: 'superseded' }]) {
    assert.strictEqual((await call('doctor', one, bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  assert.strictEqual((await call('doctor', `/patients/${other}/notes/${id}/replace`, { text: 'x', expectedVersion: 2 })).status, 404);
  assert.strictEqual((await call('doctor', `${url}/no-such/replace`, { text: 'x', expectedVersion: 1 })).status, 404);
  for (const who of ['viewer', 'lab', 'admin']) assert.strictEqual((await call(who, one, { text: 'x', expectedVersion: 2 })).status, 403, who);
  assert.strictEqual(await count(), n);
});

test('entered in error: leaves the list; stale, second, foreign and refused retires change nothing', { skip }, async () => {
  const pid = await patient(), other = await patient(), url = `/patients/${pid}/notes`;
  const id = (await call('doctor', url, { text: 'wrong patient' })).body.id, one = `${url}/${id}/entered-in-error`;
  for (const who of ['viewer', 'lab', 'admin']) assert.strictEqual((await call(who, one, { expectedVersion: 1 })).status, 403, who);
  assert.strictEqual((await call('doctor', one, {})).status, 400);
  assert.strictEqual((await call('doctor', one, { expectedVersion: 9 })).status, 409);
  assert.strictEqual((await call('doctor', `/patients/${other}/notes/${id}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', url)).body.notes.length, 1);
  assert.deepStrictEqual((await call('nurse', one, { expectedVersion: 1 })).body, { id, version: 2 });
  assert.deepStrictEqual((await call('doctor', url)).body.notes, []);
  assert.strictEqual((await call('doctor', one, { expectedVersion: 2 })).status, 409);
});

test('no note text reaches the feed: added, replaced and retired notes are never queued', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/notes`, secrets = ['SECRET-ADDED', 'SECRET-REPLACED', 'SECRET-RETIRED'];
  const a = (await call('doctor', url, { text: secrets[0] })).body.id;
  assert.strictEqual((await call('doctor', `${url}/${a}/replace`, { text: secrets[1], expectedVersion: 1 })).status, 200);
  const b = (await call('doctor', url, { text: secrets[2] })).body.id;
  assert.strictEqual((await call('doctor', `${url}/${b}/entered-in-error`, { expectedVersion: 1 })).status, 200);
  const c = await pool.connect();
  try {
    const done = await projectPending(c, { key: 'k'.repeat(32) });
    assert.ok(done.processed > 0 && done.failed === 0, JSON.stringify(done));
    assert.strictEqual(+(await c.query("SELECT count(*) n FROM emr.outbox WHERE type = 'DocumentReference'")).rows[0].n, 0);
    let all = '';
    for (const t of FEED_TABLES) all += JSON.stringify((await c.query('SELECT * FROM ' + t)).rows);
    assert.ok(all.length > 100, 'the feed has rows to search');
    for (const s of secrets) assert.ok(!all.includes(s) && !all.includes(Buffer.from(s).toString('base64')), s);
  } finally { c.release(); }
});
