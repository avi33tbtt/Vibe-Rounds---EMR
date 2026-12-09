'use strict';
// S4.07d: the Needs coding queue on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const { textAt } = require('../src/server/coding-queue');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
const SN = 'http://snomed.info/sct';
const fx = require('../contracts/fixtures/pt-dm2htn-c.json').entry.map((e) => e.resource);
const patient = fx.find((r) => r.resourceType === 'Patient'), allergy = fx.find((r) => r.resourceType === 'AllergyIntolerance'), cond = fx.find((r) => r.resourceType === 'Condition');
let admin, pool, srv, base, dbName, doctor;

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
  for (const role of ROLES) await A.createUser(pool, { username: role, password: PW, role });
  doctor = (await A.login(pool, 'doctor', PW)).user;
  srv = createApp({ pool, routes: (api) => { require('../src/server/coding-queue').codingQueueRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const get = async (who) => {
  let headers = { 'content-type': 'application/json' };
  if (who) {
    const login = await fetch(base + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) });
    headers = { ...headers, cookie: login.headers.get('set-cookie').split(';')[0] };
  }
  const r = await fetch(base + '/coding/queue', { headers });
  return { status: r.status, body: await r.json() };
};
const mk = async (r) => S.create(pool, doctor, r);
const queue = async () => (await get('doctor')).body.items;

test('textAt follows paths and is safe with odd ones', () => {
  const r = { reaction: [{ manifestation: [{ text: 'a' }, { text: 'b' }] }], x: { text: 'x' } };
  assert.strictEqual(textAt(r, 'reaction[0].manifestation[1]'), 'b');
  assert.strictEqual(textAt(r, 'x'), 'x');
  for (const p of ['reaction[1]', 'reaction[0].nothing', '__proto__', 'constructor', 'x.text.y', 'reaction[0].manifestation[5]', 'a b', 'reaction[']) assert.strictEqual(textAt(r, p), null, p);
});

test('a text-only element is listed with its text; a coded element, a fully coded record and a retired record are not', { skip }, async () => {
  assert.deepStrictEqual(await queue(), [], 'an empty database gives an empty queue');
  await mk(patient); await mk(cond);
  await mk({ ...allergy, id: 'alg-text', reaction: [{ manifestation: [{ text: 'rash <script>alert(1)</script>' }, { coding: [{ system: SN, code: '271807003', display: 'Skin rash' }] }, { text: 'itching' }] }] });
  await mk({ ...allergy, id: 'alg-coded', reaction: [{ manifestation: [{ coding: [{ system: SN, code: '271807003', display: 'Skin rash' }], text: 'rash' }] }] });
  await mk({ ...allergy, id: 'alg-retired', reaction: [{ manifestation: [{ text: 'wheeze' }] }] });
  await S.markEnteredInError(pool, doctor, 'AllergyIntolerance', 'alg-retired');
  const items = await queue();
  assert.deepStrictEqual(items.map((i) => [i.type, i.id, i.path, i.text, i.state, i.patientId, i.version, i.key]), [
    ['AllergyIntolerance', 'alg-text', 'reaction[0].manifestation[0]', 'rash <script>alert(1)</script>', 'proposed', patient.id, 1, 'AllergyIntolerance/alg-text#reaction[0].manifestation[0]'],
    ['AllergyIntolerance', 'alg-text', 'reaction[0].manifestation[2]', 'itching', 'proposed', patient.id, 1, 'AllergyIntolerance/alg-text#reaction[0].manifestation[2]'],
  ]);
  const r = await get('nurse');
  assert.deepStrictEqual([r.status, r.body.total, r.body.truncated], [200, 2, false]);
});

test('an element that gets a code (a new version) leaves the queue; a new text-only version shows its own text and version', { skip }, async () => {
  const cur = (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'AllergyIntolerance' AND c.id = 'alg-text'")).rows[0].json;
  const m = [{ text: 'rash <script>alert(1)</script>' }, { coding: [{ system: SN, code: '271807003', display: 'Skin rash' }] }, { coding: [{ system: SN, code: '418290006', display: 'Itching' }], text: 'itching' }];
  await S.amend(pool, doctor, { ...cur, reaction: [{ manifestation: m }] }, { expectedVersion: 1 });
  let items = await queue();
  assert.deepStrictEqual(items.map((i) => [i.path, i.version]), [['reaction[0].manifestation[0]', 2]]);
  await S.amend(pool, doctor, { ...cur, reaction: [{ manifestation: [{ text: 'new words' }] }] }, { expectedVersion: 2 });
  items = await queue();
  assert.deepStrictEqual(items.map((i) => [i.path, i.text, i.version]), [['reaction[0].manifestation[0]', 'new words', 3]]);
});

test('doctor and nurse read; admin, lab, viewer and signed-out are refused with nothing returned; every call is audited', { skip }, async () => {
  for (const who of ['doctor', 'nurse']) assert.strictEqual((await get(who)).status, 200, who);
  for (const who of ['admin', 'lab', 'viewer']) { const r = await get(who); assert.strictEqual(r.status, 403, who); assert.strictEqual(r.body.items, undefined, who + ' gets no items'); }
  assert.strictEqual((await get(null)).status, 401);
  const a = (await pool.query("SELECT username, outcome FROM emr.audit_log WHERE action = 'coding.queue.read'")).rows;
  for (const who of ['doctor', 'nurse']) assert.ok(a.some((x) => x.username === who && x.outcome === 'allowed'), who);
  for (const who of ['admin', 'lab', 'viewer']) assert.ok(a.some((x) => x.username === who && x.outcome === 'refused'), who);
});

test('at most `limit` items are returned (500 by default), and truncated and total say so', { skip }, async () => {
  const { createApp } = require('../src/server/app');
  assert.strictEqual(require('../src/server/coding-queue').LIMIT, 500);
  for (let i = 0; i < 3; i++) await mk({ ...allergy, id: 'alg-many-' + i, reaction: [{ manifestation: [{ text: 't' + i }] }] });
  const all = (await get('doctor')).body;
  assert.deepStrictEqual([all.items.length, all.total, all.truncated], [4, 4, false]);
  assert.deepStrictEqual(all.items.map((i) => i.id), ['alg-many-0', 'alg-many-1', 'alg-many-2', 'alg-text'], 'by type, patient, then id');
  const small = createApp({ pool, routes: (api) => { require('../src/server/coding-queue').codingQueueRoutes(pool, { limit: 3 })(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => small.once('listening', r));
  try {
    const b = `http://127.0.0.1:${small.address().port}/api`;
    const login = await fetch(b + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'doctor', password: PW }) });
    const r = await (await fetch(b + '/coding/queue', { headers: { cookie: login.headers.get('set-cookie').split(';')[0] } })).json();
    assert.deepStrictEqual([r.items.length, r.total, r.truncated], [3, 4, true]);
    assert.deepStrictEqual(r.items.map((i) => i.key), all.items.slice(0, 3).map((i) => i.key), 'the same order, cut at the limit');
  } finally { small.close(); }
});
