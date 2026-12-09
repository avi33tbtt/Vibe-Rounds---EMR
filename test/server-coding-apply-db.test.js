'use strict';
// S4.07f: apply an approved or edited decision to the resource, over HTTP. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
const find = async (id, path = PATH) => (await queue()).find((i) => i.id === id && i.path === path);
const dec = (b) => call('doctor', 'POST', '/coding/queue/decision', b);
const apply = (who, b) => call(who, 'POST', '/coding/queue/apply', b);
const mk = (id, ms = [{ text: 'rash' }]) => S.create(pool, doctor, { ...allergy, id, reaction: [{ manifestation: ms }] });
const el = (id, v = 1, path = PATH) => ({ type: 'AllergyIntolerance', id, path, resourceVersion: v });
const count = async (t) => +(await pool.query(`SELECT count(*) n FROM ${t}`)).rows[0].n;
const versions = async (id) => (await pool.query("SELECT version, json FROM emr.resource WHERE type = 'AllergyIntolerance' AND id = $1 ORDER BY version", [id])).rows;
const SN = 'http://snomed.info/sct';
const known = (code) => require('../src/terminology').lookup(SN, code);
const approved = async (id, code = '271807003', path = PATH) => {
  await dec({ action: 'propose', ...el(id, 1, path), expectedVersion: 0, code });
  return (await dec({ action: 'approve', ...el(id, 1, path), expectedVersion: 1 })).body.decision;
};

test('only the doctor applies; other roles get 403 before the body is judged; each call leaves one audit row; nothing is written', { skip }, async () => {
  await mk('a1'); await approved('a1');
  const n = [await count('emr.resource'), await count("emr.audit_log WHERE action = 'coding.review'")];
  for (const who of ['nurse', 'viewer', 'lab', 'admin']) assert.strictEqual((await apply(who, { garbage: true })).status, 403, who);
  assert.strictEqual((await call(null, 'POST', '/coding/queue/apply', {})).status, 401);
  assert.strictEqual(await count("emr.audit_log WHERE action = 'coding.review'"), n[1] + 4);
  assert.strictEqual(await count('emr.resource'), n[0]);
  assert.strictEqual((await apply('doctor', { garbage: true })).status, 400, 'the doctor is judged on the body');
});

test('an approved code is written as a new version: text kept, code, display and release added; the old version stays; the element leaves the queue', { skip }, async () => {
  const before = (await versions('a1'))[0].json;
  const r = await apply('doctor', { ...el('a1'), expectedVersion: 2 });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.resource, { type: 'AllergyIntolerance', id: 'a1', version: 2 });
  const [v1, v2] = await versions('a1');
  assert.deepStrictEqual(v1.json, before, 'version 1 is exactly as it was');
  const k = known('271807003');
  assert.deepStrictEqual(v2.json.reaction[0].manifestation[0], { text: 'rash', coding: [{ system: SN, code: '271807003', display: k.display, version: k.version }] });
  const strip = (j) => { const c = structuredClone(j); delete c.meta; delete c.reaction[0].manifestation[0].coding; return c; };
  assert.deepStrictEqual(strip(v2.json), strip(v1.json), 'nothing else changed');
  assert.strictEqual(await find('a1'), undefined, 'the element left the queue');
  assert.strictEqual((await apply('doctor', { ...el('a1'), expectedVersion: 2 })).status, 409, 'applying twice (the resource is at version 2)');
  assert.strictEqual(await count("emr.coding_review WHERE resource_id = 'a1'"), 2, 'decision history kept');
});

test('an edited decision applies its edited code', { skip }, async () => {
  await mk('b1');
  await approved('b1');
  await dec({ action: 'edit', ...el('b1'), expectedVersion: 2, code: '386661006' });
  assert.strictEqual((await apply('doctor', { ...el('b1'), expectedVersion: 3 })).status, 200);
  const v = (await versions('b1'))[1].json.reaction[0].manifestation[0].coding[0];
  assert.deepStrictEqual([v.code, v.display], ['386661006', known('386661006').display]);
});

test('only an approved or edited decision is applied; nothing is written otherwise', { skip }, async () => {
  await mk('c1'); await mk('c2'); await mk('c3');
  const n = await count('emr.resource');
  assert.strictEqual((await apply('doctor', { ...el('c1'), expectedVersion: 1 })).status, 409, 'no decision');
  await dec({ action: 'propose', ...el('c2'), expectedVersion: 0, code: '271807003' });
  assert.strictEqual((await apply('doctor', { ...el('c2'), expectedVersion: 1 })).status, 409, 'only proposed');
  await dec({ action: 'reject', ...el('c3'), expectedVersion: 0 });
  assert.strictEqual((await apply('doctor', { ...el('c3'), expectedVersion: 1 })).status, 409, 'rejected');
  assert.strictEqual(await count('emr.resource'), n);
  assert.ok(await find('c2'));
});

test('stale versions get 409, a missing one 400, an unknown element 404; the caller cannot send a code or a display', { skip }, async () => {
  await mk('d1'); await approved('d1');
  const n = await count('emr.resource');
  assert.strictEqual((await apply('doctor', { ...el('d1'), expectedVersion: 5 })).status, 409, 'stale decision version');
  assert.strictEqual((await apply('doctor', { ...el('d1', 4), expectedVersion: 2 })).status, 409, 'stale resource version');
  await dec({ action: 'edit', ...el('d1'), expectedVersion: 2, code: '386661006' });
  assert.strictEqual((await apply('doctor', { ...el('d1'), expectedVersion: 2 })).status, 409, 'the reviewer saw version 2, which was edited since');
  for (const extra of [{ code: '999' }, { display: 'Made up' }, { system: SN }, { decidedBy: 'x' }]) assert.strictEqual((await apply('doctor', { ...el('d1'), expectedVersion: 3, ...extra })).status, 400, JSON.stringify(extra));
  assert.strictEqual((await apply('doctor', { ...el('d1') })).status, 400, 'no expectedVersion');
  assert.strictEqual((await apply('doctor', { ...el('zzz'), expectedVersion: 1 })).status, 404);
  assert.strictEqual((await apply('doctor', { ...el('d1'), path: 'code', expectedVersion: 3 })).status, 404);
  assert.strictEqual(await count('emr.resource'), n, 'every refusal wrote nothing');
  await S.amend(pool, doctor, { ...allergy, id: 'd1', reaction: [{ manifestation: [{ text: 'changed meanwhile' }] }] });
  assert.strictEqual((await apply('doctor', { ...el('d1'), expectedVersion: 3 })).status, 409, 'the resource was amended after the decision');
});

test('another element of the same resource stays in the queue, but its decision belongs to the old version and is no longer shown', { skip }, async () => {
  const P1 = 'reaction[0].manifestation[1]';
  await mk('e1', [{ text: 'rash' }, { text: 'itch' }]);
  await approved('e1'); await approved('e1', '386661006', P1);
  assert.strictEqual((await apply('doctor', { ...el('e1'), expectedVersion: 2 })).status, 200);
  assert.strictEqual(await find('e1'), undefined);
  const other = await find('e1', P1);
  assert.deepStrictEqual([other.version, other.state, other.decision], [2, 'proposed', null], 'documented limit: a decision is tied to one resource version');
  const v2 = (await versions('e1'))[1].json.reaction[0].manifestation;
  assert.deepStrictEqual([v2[0].coding.length, v2[1].coding], [1, undefined], 'only the applied element was coded');
});

test('two applies at once: one writes version 2, the other gets 409; there is never a double write', { skip }, async () => {
  await mk('f1'); await approved('f1');
  const rs = await Promise.all([1, 2, 3].map(() => apply('doctor', { ...el('f1'), expectedVersion: 2 })));
  assert.deepStrictEqual(rs.map((r) => r.status).sort(), [200, 409, 409]);
  assert.strictEqual((await versions('f1')).length, 2);
});
