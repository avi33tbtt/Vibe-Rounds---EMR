'use strict';
// S4.07c: formulary routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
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
  for (const role of ROLES) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { require('../src/server/formulary').formularyRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const call = async (who, path, body) => {
  let headers = { 'content-type': 'application/json' };
  if (who) {
    const login = await fetch(base + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) });
    headers = { ...headers, cookie: login.headers.get('set-cookie').split(';')[0] };
  }
  const r = await fetch(base + path, body !== undefined ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  return { status: r.status, body: await r.json() };
};
const rows = async () => +(await pool.query('SELECT count(*) n FROM emr.formulary')).rows[0].n;
const audit = async (action) => (await pool.query('SELECT username, outcome FROM emr.audit_log WHERE action = $1 ORDER BY id', [action])).rows;
const add = async (product) => (await call('doctor', '/coding/formulary', { product })).body.product;

test('only a doctor adds a product; it starts proposed with no code; nurse, admin, lab, viewer and signed-out are refused and store nothing', { skip }, async () => {
  const r = await call('doctor', '/coding/formulary', { product: '  Glycomet   500 ' });
  assert.strictEqual(r.status, 201);
  assert.deepStrictEqual([r.body.product.product, r.body.product.state, r.body.product.code, r.body.product.version, r.body.product.reviewer], ['Glycomet 500', 'proposed', null, 1, null]);
  const n = await rows();
  for (const who of ['nurse', 'admin', 'lab', 'viewer']) assert.strictEqual((await call(who, '/coding/formulary', { product: 'X' + who })).status, 403, who);
  assert.strictEqual((await call(null, '/coding/formulary', { product: 'Nobody' })).status, 401);
  assert.strictEqual(await rows(), n);
  for (const bad of [{}, { product: '' }, { product: 'ok', code: '6809' }, { product: 'ok', state: 'approved' }, { product: 5 }]) assert.strictEqual((await call('doctor', '/coding/formulary', bad)).status, 400, JSON.stringify(bad));
  assert.strictEqual((await call('nurse', '/coding/formulary', { product: 5 })).status, 403, 'a refused role is refused before its body is judged');
  assert.strictEqual(await rows(), n);
});

test('doctor, nurse and admin read the list and one product; lab and viewer do not; state filter works', { skip }, async () => {
  const p = await add('Brand Read');
  for (const who of ['doctor', 'nurse', 'admin']) {
    const l = await call(who, '/coding/formulary');
    assert.strictEqual(l.status, 200, who);
    assert.ok(l.body.products.some((x) => x.id === p.id), who);
    assert.strictEqual((await call(who, '/coding/formulary/' + p.id)).body.product.product, 'Brand Read', who);
  }
  for (const who of ['lab', 'viewer']) for (const path of ['/coding/formulary', '/coding/formulary/' + p.id]) assert.strictEqual((await call(who, path)).status, 403, who + path);
  assert.strictEqual((await call(null, '/coding/formulary')).status, 401);
  assert.ok((await call('nurse', '/coding/formulary?state=proposed')).body.products.every((x) => x.state === 'proposed'));
  assert.strictEqual((await call('nurse', '/coding/formulary?state=done')).status, 400);
  assert.strictEqual((await call('nurse', '/coding/formulary/424242')).status, 404);
  assert.strictEqual((await call('nurse', '/coding/formulary/abc')).status, 400);
});

test('a doctor approves with a known code: the server writes display and release, and the reviewer is the signed-in user', { skip }, async () => {
  const p = await add('Brand Approve');
  const url = `/coding/formulary/${p.id}/review`;
  const ok = await call('doctor', url, { action: 'approve', code: '6809', expectedVersion: 1, display: 'made up' });
  assert.strictEqual(ok.status, 400, 'a display from the caller is refused');
  assert.strictEqual((await call('doctor', url, { action: 'approve', code: '6809', expectedVersion: 1, reviewer: 'Dr Someone Else' })).status, 400, 'no name from the caller');
  assert.strictEqual((await call('doctor', url, { action: 'approve', code: 'nope', expectedVersion: 1 })).status, 400, 'unknown code');
  assert.strictEqual((await call('doctor', url, { action: 'approve', code: '6809' })).status, 400, 'version required');
  assert.strictEqual((await call('nurse', '/coding/formulary/' + p.id)).body.product.state, 'proposed', 'every refusal changed nothing');
  const done = await call('doctor', url, { action: 'approve', code: '6809', expectedVersion: 1 });
  assert.strictEqual(done.status, 200);
  const d = done.body.product;
  assert.deepStrictEqual([d.state, d.code, d.display, d.reviewer, d.version], ['approved', '6809', 'Metformin', 'doctor', 2]);
  assert.ok(d.terminology && d.reviewedAt);
});

test('nurse, admin, lab, viewer and signed-out cannot review; a stale version is 409; unknown product 404; edit and reject', { skip }, async () => {
  const p = await add('Brand Review');
  const url = `/coding/formulary/${p.id}/review`;
  const n = await rows();
  for (const who of ['nurse', 'admin', 'lab', 'viewer']) assert.strictEqual((await call(who, url, { action: 'reject', expectedVersion: 1 })).status, 403, who);
  assert.strictEqual((await call(null, url, { action: 'reject', expectedVersion: 1 })).status, 401);
  assert.strictEqual(await rows(), n);
  assert.strictEqual((await call('doctor', url, { action: 'approve', code: '6809', expectedVersion: 1 })).status, 200);
  assert.strictEqual((await call('doctor', url, { action: 'reject', expectedVersion: 1 })).status, 409, 'stale');
  assert.strictEqual((await call('doctor', url, { action: 'edit', code: '6809', expectedVersion: 2 })).status, 400, 'same code');
  const codes = require('../src/terminology').demo().all().filter((x) => x.system === 'http://www.nlm.nih.gov/research/umls/rxnorm').map((x) => x.code).filter((c) => c !== '6809');
  const e = await call('doctor', url, { action: 'edit', code: codes[0], expectedVersion: 2 });
  assert.deepStrictEqual([e.status, e.body.product.state, e.body.product.code, e.body.product.version], [200, 'edited', codes[0], 3]);
  const r = await call('doctor', url, { action: 'reject', expectedVersion: 3 });
  assert.deepStrictEqual([r.status, r.body.product.state, r.body.product.code], [200, 'rejected', null]);
  assert.strictEqual((await call('doctor', '/coding/formulary/424242/review', { action: 'reject', expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', '/coding/formulary/abc/review', { action: 'reject', expectedVersion: 1 })).status, 400);
  assert.strictEqual((await call('doctor', url, 'text')).status, 400);
});

test('every call leaves an audit row with the permission as the action, allowed or refused', { skip }, async () => {
  const rv = await audit('coding.review'), rd = await audit('coding.formulary.read');
  assert.ok(rv.some((x) => x.username === 'doctor' && x.outcome === 'allowed'));
  for (const who of ['nurse', 'admin', 'lab', 'viewer']) assert.ok(rv.some((x) => x.username === who && x.outcome === 'refused'), who + ' review');
  for (const who of ['doctor', 'nurse', 'admin']) assert.ok(rd.some((x) => x.username === who && x.outcome === 'allowed'), who + ' read');
  for (const who of ['lab', 'viewer']) assert.ok(rd.some((x) => x.username === who && x.outcome === 'refused'), who + ' read');
});
