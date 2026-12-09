'use strict';
// S4.07e2: queue decisions over HTTP and decisions shown in the queue. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
const fx = require('../contracts/fixtures/pt-dm2htn-c.json').entry.map((e) => e.resource);
const patient = fx.find((r) => r.resourceType === 'Patient'), allergy = fx.find((r) => r.resourceType === 'AllergyIntolerance');
const PATH = 'reaction[0].manifestation[0]';
let admin, pool, srv, base, dbName, doctor;
const cookies = {};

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
  await S.create(pool, doctor, patient);
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

async function call(who, method, path, body) {
  const headers = { 'content-type': 'application/json' };
  if (who) {
    if (!cookies[who]) { const l = await fetch(base + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) }); cookies[who] = l.headers.get('set-cookie').split(';')[0]; }
    headers.cookie = cookies[who];
  }
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const queue = async (who = 'doctor') => (await call(who, 'GET', '/coding/queue')).body.items;
const item = async (id, who) => (await queue(who)).find((i) => i.id === id && i.path === PATH);
const post = (who, b) => call(who, 'POST', '/coding/queue/decision', b);
const mk = (id, text = 'rash') => S.create(pool, doctor, { ...allergy, id, reaction: [{ manifestation: [{ text }] }] });
const el = (id, v = 1) => ({ type: 'AllergyIntolerance', id, path: PATH, resourceVersion: v });
const audit = async () => (await pool.query("SELECT outcome, username FROM emr.audit_log WHERE action = 'coding.review' ORDER BY id")).rows;
const count = async (t) => +(await pool.query(`SELECT count(*) n FROM ${t}`)).rows[0].n;

test('only the doctor decides; every other role gets 403 before the body is judged; each call leaves one audit row', { skip }, async () => {
  await mk('p1');
  const before = (await audit()).length;
  for (const who of ['nurse', 'viewer', 'lab', 'admin']) {
    const r = await post(who, { garbage: true });
    assert.strictEqual(r.status, 403, who);
    assert.strictEqual(r.body.decision, undefined);
  }
  assert.strictEqual((await call(null, 'POST', '/coding/queue/decision', {})).status, 401);
  const rows = (await audit()).slice(before);
  assert.deepStrictEqual(rows.map((r) => [r.username, r.outcome]), [['nurse', 'refused'], ['viewer', 'refused'], ['lab', 'refused'], ['admin', 'refused']]);
  assert.strictEqual(await count('emr.coding_review'), 0, 'nothing stored by a refused role');
  assert.strictEqual((await post('doctor', { garbage: true })).status, 400, 'the doctor is judged on the body');
  assert.strictEqual((await audit()).length, before + 5, 'the doctor call left one row too');
  assert.strictEqual((await audit()).at(-1).outcome, 'allowed');
});

test('the reviewer is the signed-in user; a name in the body is refused', { skip }, async () => {
  const b = { action: 'propose', ...el('p1'), expectedVersion: 0, code: '271807003' };
  for (const extra of [{ reviewer: 'Dr Else' }, { decidedBy: 'Dr Else' }]) {
    const r = await post('doctor', { ...b, ...extra }); assert.strictEqual(r.status, 400, JSON.stringify(extra));
  }
  assert.strictEqual(await count('emr.coding_review'), 0);
  const r = await post('doctor', b);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.decision.decidedBy, 'doctor');
});

test('the queue shows the current decision; nurse sees it too; text stays text; the resource is not changed', { skip }, async () => {
  await mk('q1', 'itch <script>alert(1)</script>');
  const before = await count('emr.resource');
  let it = await item('q1', 'nurse');
  assert.deepStrictEqual([it.state, it.decision], ['proposed', null], 'no decision yet');
  const p = (await post('doctor', { action: 'propose', ...el('q1'), expectedVersion: 0, code: '271807003' })).body.decision;
  it = await item('q1', 'nurse');
  assert.deepStrictEqual([it.state, it.decision.version, it.decision.code, it.decision.display, it.decision.decidedBy, it.decision.system], ['proposed', 1, '271807003', p.display, 'doctor', 'http://snomed.info/sct']);
  assert.strictEqual(it.text, 'itch <script>alert(1)</script>');
  assert.strictEqual((await post('doctor', { action: 'approve', ...el('q1'), expectedVersion: 1 })).body.decision.state, 'approved');
  assert.strictEqual((await item('q1')).state, 'approved');
  assert.strictEqual((await post('doctor', { action: 'edit', ...el('q1'), expectedVersion: 2, code: '386661006' })).body.decision.state, 'edited');
  it = await item('q1');
  assert.deepStrictEqual([it.state, it.decision.version, it.decision.code], ['edited', 3, '386661006'], 'only the latest version is shown');
  assert.strictEqual((await post('doctor', { action: 'reject', ...el('q1'), expectedVersion: 3 })).body.decision.state, 'rejected');
  it = await item('q1');
  assert.deepStrictEqual([it.state, it.decision.code, it.decision.display], ['rejected', null, null]);
  assert.strictEqual(await count('emr.resource'), before, 'no resource version was written');
});

test('refusals: stale version 409, unknown element 404, unknown code 400; nothing is stored', { skip }, async () => {
  await mk('r1');
  const n = await count('emr.coding_review');
  assert.strictEqual((await post('doctor', { action: 'propose', ...el('r1'), expectedVersion: 3, code: '271807003' })).status, 409);
  assert.strictEqual((await post('doctor', { action: 'propose', ...el('r1', 9), expectedVersion: 0, code: '271807003' })).status, 409, 'stale resource version');
  assert.strictEqual((await post('doctor', { action: 'propose', ...el('nope'), expectedVersion: 0, code: '271807003' })).status, 404);
  assert.strictEqual((await post('doctor', { action: 'propose', ...el('r1'), path: 'code', expectedVersion: 0, code: '271807003' })).status, 404);
  assert.strictEqual((await post('doctor', { action: 'propose', ...el('r1'), expectedVersion: 0, code: 'not-a-code' })).status, 400);
  assert.strictEqual((await post('doctor', { action: 'approve', ...el('r1'), expectedVersion: 0 })).status, 409, 'nothing proposed to approve');
  assert.strictEqual(await count('emr.coding_review'), n);
});

test('a new version of the resource shows no old decision; a retired resource leaves the queue', { skip }, async () => {
  await mk('s1');
  await post('doctor', { action: 'propose', ...el('s1'), expectedVersion: 0, code: '271807003' });
  assert.strictEqual((await item('s1')).state, 'proposed');
  assert.strictEqual((await item('s1')).decision.version, 1);
  await S.amend(pool, doctor, { ...allergy, id: 's1', reaction: [{ manifestation: [{ text: 'a different rash' }] }] });
  const it = await item('s1');
  assert.deepStrictEqual([it.version, it.text, it.state, it.decision], [2, 'a different rash', 'proposed', null], 'the decision about the old words is not shown');
  await S.markEnteredInError(pool, doctor, 'AllergyIntolerance', 's1');
  assert.strictEqual(await item('s1'), undefined);
});
