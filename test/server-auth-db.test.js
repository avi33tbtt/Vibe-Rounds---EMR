'use strict';
// S4.01a: sign-in routes and the API gate on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
  await A.createUser(pool, { username: 'doc', password: PW, role: 'doctor' });
  srv = createApp({ pool, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const signIn = async () => (await post('/auth/login', { username: 'doc', password: PW })).headers.get('set-cookie').split(';')[0];

test('without a session every route but login is refused', { skip }, async () => {
  for (const cookie of ['', 'emr_session=' + 'x'.repeat(43)]) {
    assert.strictEqual((await fetch(base + '/auth/me', { headers: { cookie } })).status, 401);
    assert.strictEqual((await fetch(base + '/anything', { headers: { cookie } })).status, 401);
    assert.strictEqual((await post('/auth/logout', {}, { cookie })).status, 401);
  }
});

test('sign in sets a protected cookie and never returns the token', { skip }, async () => {
  const r = await post('/auth/login', { username: 'doc', password: PW });
  const cookie = r.headers.get('set-cookie'), body = await r.json();
  assert.strictEqual(r.status, 200);
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/);
  assert.deepStrictEqual(body, { user: { username: 'doc', role: 'doctor' } });
  assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  const me = await fetch(base + '/auth/me', { headers: { cookie: cookie.split(';')[0] } });
  assert.deepStrictEqual(await me.json(), body);
});

test('wrong password and unknown user give the same answer; bad bodies are refused', { skip }, async () => {
  const a = await post('/auth/login', { username: 'doc', password: 'wrong password!' }), b = await post('/auth/login', { username: 'nobody', password: PW });
  assert.strictEqual(a.status, 401); assert.strictEqual(b.status, 401);
  assert.deepStrictEqual(await a.json(), await b.json());
  assert.strictEqual((await post('/auth/login', {})).status, 400);
  assert.strictEqual((await fetch(base + '/auth/login', { method: 'POST', body: new URLSearchParams({ username: 'doc', password: PW }) })).status, 415);
  const broken = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.strictEqual(broken.status, 400);
});

test('sign out revokes the session on the server', { skip }, async () => {
  const cookie = await signIn();
  assert.strictEqual((await post('/auth/logout', {}, { cookie })).status, 200);
  assert.strictEqual((await fetch(base + '/auth/me', { headers: { cookie } })).status, 401);
});
