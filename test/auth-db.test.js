'use strict';
// S2.02b (E1.2): accounts, passwords and sessions, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// The password tests need no database and always run. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const { hashPassword, verifyPassword } = require('../src/auth/password');
const A = require('../src/auth/accounts');
const { ROLES } = require('../src/auth/permissions');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
let admin, c, dbName;
const urlFor = (name) => { const u = new URL(ADMIN); u.pathname = '/' + name; return u.toString(); };
const count = async (sql, args) => +(await c.query(sql, args)).rows[0].n;

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c);
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('password hashes: salted, verifiable, wrong and malformed values refused, short password refused', async () => {
  const h1 = await hashPassword(PW), h2 = await hashPassword(PW);
  assert.match(h1, /^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.notStrictEqual(h1, h2);
  assert.ok(!h1.includes(PW));
  assert.strictEqual(await verifyPassword(PW, h1), true);
  assert.strictEqual(await verifyPassword(PW + 'x', h1), false);
  assert.strictEqual(await verifyPassword('', h1), false);
  for (const bad of [undefined, null, '', 'scrypt$', 'md5$1$2$3$a$b', 'scrypt$16384$8$1$AAAA$']) assert.strictEqual(await verifyPassword(PW, bad), false);
  assert.strictEqual(await verifyPassword(undefined, h1), false);
  await assert.rejects(hashPassword('short'), /at least 10/);
  await assert.rejects(hashPassword(12345678901234), /must be text/);
});

test('the migration adds users and sessions; the role list equals the permission roles', { skip }, async () => {
  const t = (await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='emr' ORDER BY 1")).rows.map(r => r.table_name);
  assert.deepStrictEqual(t, ['audit_log', 'coding_review', 'current', 'form_capture', 'formulary', 'import_batch', 'import_item', 'outbox', 'resource', 'schema_migrations', 'sessions', 'smart_code', 'smart_jti', 'smart_launch', 'smart_token', 'users']);
  for (const role of ROLES) await A.createUser(c, { username: 'u-' + role, password: PW, role });
  await assert.rejects(A.createUser(c, { username: 'x-bad', password: PW, role: 'root' }), /unknown role/);
  await assert.rejects(c.query("INSERT INTO emr.users (username, role, password_hash) VALUES ('rawrole', 'root', 'scrypt$x')"), (e) => e.code === '23514');
  await assert.rejects(A.createUser(c, { username: 'U-doctor', password: PW, role: 'doctor' }), (e) => e.code === '23514'); // upper case refused
  await assert.rejects(A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' }), (e) => e.code === '23505'); // duplicate
});

test('login with the right password gives a session; the stored hash is not the password and not the token', { skip }, async () => {
  const s = await A.login(c, 'u-doctor', PW);
  assert.deepStrictEqual(Object.keys(s.user).sort(), ['id', 'role', 'username']);
  assert.strictEqual(s.user.role, 'doctor');
  assert.ok(s.token.length >= 40);
  assert.deepStrictEqual(await A.checkSession(c, s.token), s.user);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.sessions WHERE token_hash = $1', [s.token]), 0);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.users WHERE password_hash LIKE $1', ['%' + PW + '%']), 0);
  assert.deepStrictEqual((await A.login(c, 'U-DOCTOR', PW)).user.username, 'u-doctor'); // user name is not case sensitive
});

test('a wrong password, an unknown user and a switched-off account all get the same refusal', { skip }, async () => {
  const before = await count('SELECT count(*) n FROM emr.sessions');
  const refusal = async (p) => assert.rejects(p, (e) => e instanceof A.AuthError && e.message === 'invalid username or password');
  await refusal(A.login(c, 'u-nurse', 'wrong password here'));
  await refusal(A.login(c, 'nobody', PW));
  await refusal(A.login(c, 'u-nurse', undefined));
  await refusal(A.login(c, undefined, PW));
  await c.query("UPDATE emr.users SET active = false WHERE username = 'u-lab'");
  await refusal(A.login(c, 'u-lab', PW));
  assert.strictEqual(await count('SELECT count(*) n FROM emr.sessions'), before, 'no session may be made by a refused login');
});

test('an unknown, malformed, expired or revoked token is refused', { skip }, async () => {
  assert.strictEqual(await A.checkSession(c, 'x'.repeat(43)), null);
  for (const t of [undefined, null, '', 'short', 42, 'y'.repeat(500)]) assert.strictEqual(await A.checkSession(c, t), null);
  const s = await A.login(c, 'u-viewer', PW);
  assert.ok(await A.checkSession(c, s.token));
  await c.query('UPDATE emr.sessions SET expires_at = now() - interval \'1 second\', created_at = now() - interval \'1 hour\' WHERE token_hash = $1', [crypto.createHash('sha256').update(s.token).digest('hex')]);
  assert.strictEqual(await A.checkSession(c, s.token), null, 'expired');
  const s2 = await A.login(c, 'u-viewer', PW);
  assert.strictEqual(await A.logout(c, s2.token), true);
  assert.strictEqual(await A.checkSession(c, s2.token), null, 'revoked by logout');
  assert.strictEqual(await A.logout(c, s2.token), false, 'second logout does nothing');
  const s3 = await A.login(c, 'u-viewer', PW, { ttlSeconds: 60 });
  assert.ok(Math.abs(new Date(s3.expiresAt) - Date.now() - 60000) < 5000);
});

test('revoking all sessions and switching an account off end its sessions', { skip }, async () => {
  const a = await A.login(c, 'u-admin', PW), b = await A.login(c, 'u-admin', PW);
  assert.strictEqual(await A.revokeAllSessions(c, a.user.id), 2);
  assert.strictEqual(await A.checkSession(c, a.token), null);
  assert.strictEqual(await A.checkSession(c, b.token), null);
  const d = await A.login(c, 'u-doctor', PW);
  await c.query("UPDATE emr.users SET active = false WHERE username = 'u-doctor'");
  assert.strictEqual(await A.checkSession(c, d.token), null, 'an account switched off loses its open sessions');
  await c.query("UPDATE emr.users SET active = true WHERE username = 'u-doctor'");
});
