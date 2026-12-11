'use strict';
// Security finding 3 (S8.15g1): sign-ins, failed sign-ins, throttled attempts and sign-outs are audited. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { Pool } = require('pg');
const { makeThrottle } = require('../src/auth/throttle');
const { createApp } = require('../src/server/app');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');

test('login, bad login, throttled attempt and logout each write one audit row; no password is stored', { skip: skipReason() || false, timeout: 60000 }, async () => {
  const store = await makeFixtureStore();
  const url = new URL(process.env.EMR_TEST_ADMIN_URL);
  url.pathname = `/${store.dbName}`;
  const pool = new Pool({ connectionString: url.toString() });
  const server = createApp({ pool, throttle: makeThrottle({ max: 3 }) }).listen(0, '127.0.0.1');
  try {
    await new Promise((r) => server.once('listening', r));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const post = (p, body, cookie) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
    const rows = async () => (await pool.query("SELECT username, role, action, outcome, reason, user_id FROM emr.audit_log WHERE action LIKE 'auth.%' ORDER BY id")).rows;

    assert.strictEqual((await post('/auth/login', { username: 'u-doctor', password: 'wrong-secret-xyz' })).status, 401);
    assert.strictEqual((await post('/auth/login', { username: 'Nobody-Here', password: 'wrong-secret-xyz' })).status, 401);
    const ok = await post('/auth/login', { username: 'u-doctor', password: PW });
    assert.strictEqual(ok.status, 200);
    const cookie = ok.headers.get('set-cookie').split(';')[0];
    assert.strictEqual((await post('/auth/logout', {}, cookie)).status, 200);
    for (let i = 0; i < 3; i++) await post('/auth/login', { username: 'u-viewer', password: 'wrong' });
    assert.strictEqual((await post('/auth/login', { username: 'u-viewer', password: PW })).status, 429);

    const r = await rows();
    assert.deepStrictEqual(r.map((x) => [x.action, x.outcome, x.reason, x.username]), [
      ['auth.login', 'refused', 'bad-login', 'u-doctor'],
      ['auth.login', 'refused', 'bad-login', 'nobody-here'],
      ['auth.login', 'allowed', null, 'u-doctor'],
      ['auth.logout', 'allowed', null, 'u-doctor'],
      ['auth.login', 'refused', 'bad-login', 'u-viewer'],
      ['auth.login', 'refused', 'bad-login', 'u-viewer'],
      ['auth.login', 'refused', 'bad-login', 'u-viewer'],
      ['auth.login', 'refused', 'throttled', 'u-viewer'],
    ]);
    assert.strictEqual(r[2].role, 'doctor');
    assert.ok(r[2].user_id !== null && r[0].user_id === null, 'a known account on success, none on a failure');
    const all = JSON.stringify((await pool.query('SELECT * FROM emr.audit_log')).rows);
    assert.ok(!all.includes('wrong-secret-xyz') && !all.includes(PW), 'no password in the log');
  } finally {
    server.close(); server.closeAllConnections(); await pool.end(); await store.close();
  }
});
