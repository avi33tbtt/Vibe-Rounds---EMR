'use strict';
// Security finding 2: the limit on failed sign-ins. The route test needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { Pool } = require('pg');
const { makeThrottle } = require('../src/auth/throttle');
const { createApp } = require('../src/server/app');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');

test('8 attempts, then blocked until the window ends; per key; success clears; the table stays small', () => {
  let clock = 0;
  const t = makeThrottle({ now: () => clock });
  for (let i = 0; i < 8; i++) assert.strictEqual(t.attempt('a'), 0);
  assert.strictEqual(t.attempt('a'), 900);
  assert.strictEqual(t.attempt('b'), 0);
  clock = 15 * 60 * 1000;
  assert.strictEqual(t.attempt('a'), 0);
  const one = makeThrottle({ max: 1 });
  one.attempt('x'); one.clear('x');
  assert.strictEqual(one.attempt('x'), 0);
  const small = makeThrottle({ max: 1, size: 2 });
  for (const k of ['x', 'y', 'z']) small.attempt(k);
  assert.strictEqual(small.attempt('x'), 0, 'the oldest was dropped');
});

test('the sign-in route answers 429, even to the right password, and others are not locked out', { skip: skipReason() || false, timeout: 60000 }, async () => {
  const store = await makeFixtureStore();
  const url = new URL(process.env.EMR_TEST_ADMIN_URL);
  url.pathname = `/${store.dbName}`;
  const pool = new Pool({ connectionString: url.toString() });
  const server = createApp({ pool }).listen(0, '127.0.0.1');
  try {
    await new Promise((r) => server.once('listening', r));
    const login = (username, password) => fetch(`http://127.0.0.1:${server.address().port}/api/auth/login`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    // sent at once: only 8 may reach the password check
    const burst = await Promise.all(Array.from({ length: 20 }, (_, i) => login('u-doctor', `wrong-${i}`)));
    assert.deepStrictEqual([401, 429].map((c) => burst.filter((r) => r.status === c).length), [8, 12]);
    const blocked = await login('U-DOCTOR', PW);
    assert.strictEqual(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    assert.strictEqual((await login('u-nurse', PW)).status, 200);
    for (let i = 0; i < 7; i++) await login('u-viewer', 'wrong');
    assert.strictEqual((await login('u-viewer', PW)).status, 200);
    assert.strictEqual((await login('u-viewer', 'wrong')).status, 401, 'success cleared the count');
  } finally {
    server.close();
    server.closeAllConnections();
    await pool.end();
    await store.close();
  }
});
