'use strict';
// S2.02c (E1.2): the audit log, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// The fail-closed test needs no database and always runs. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const G = require('../src/auth/guard');
const { ROLES, TYPES, ACTIONS, ADMIN_PERMISSIONS, can, canAdmin } = require('../src/auth/permissions');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
let admin, c, dbName; const users = {};
const urlFor = (name) => { const u = new URL(ADMIN); u.pathname = '/' + name; return u.toString(); };
const count = async (sql, args) => +(await c.query(sql, args)).rows[0].n;
const refused = async (p, code) => assert.rejects(p, (e) => { assert.strictEqual(e.code, code, e.message); return true; });

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c);
  for (const role of ROLES) { await A.createUser(c, { username: 'u-' + role, password: PW, role }); users[role] = (await A.login(c, 'u-' + role, PW)).user; }
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('fail closed: when the audit row cannot be written the call is not allowed', async () => {
  const broken = { query: async () => { throw new Error('disk full'); } };
  await assert.rejects(G.authorize(broken, { id: 1, username: 'x', role: 'doctor' }, 'read', 'Patient'), /disk full/);
  await assert.rejects(G.authorizeAdmin(broken, { id: 1, username: 'x', role: 'admin' }, 'audit.read'), /disk full/);
});

test('the migration adds emr.audit_log', { skip }, async () => {
  assert.strictEqual(await count("SELECT count(*) n FROM information_schema.tables WHERE table_schema='emr' AND table_name='audit_log'"), 1);
});

test('an allowed call writes an allowed row; a refused call writes a refused row and throws', { skip }, async () => {
  assert.strictEqual(await G.authorize(c, users.doctor, 'create', 'Condition', { id: 'c1', patientId: 'p1' }), true);
  await assert.rejects(G.authorize(c, users.viewer, 'create', 'Condition', { id: 'c2', patientId: 'p1' }),
    (e) => e instanceof G.ForbiddenError && e.code === 'FORBIDDEN');
  const rows = (await c.query("SELECT * FROM emr.audit_log WHERE patient_id = 'p1' ORDER BY id")).rows;
  assert.strictEqual(rows.length, 2);
  assert.deepStrictEqual([rows[0].outcome, rows[0].username, rows[0].role, rows[0].action, rows[0].resource_type, rows[0].resource_id, rows[0].reason],
    ['allowed', 'u-doctor', 'doctor', 'create', 'Condition', 'c1', null]);
  assert.deepStrictEqual([rows[1].outcome, rows[1].username, rows[1].reason, String(rows[1].user_id)],
    ['refused', 'u-viewer', 'role-not-permitted', String(users.viewer.id)]);
  assert.ok(rows[0].at instanceof Date);
});

test('nobody signed in, an unknown role, an unknown action or type: refused and written', { skip }, async () => {
  const before = await count('SELECT count(*) n FROM emr.audit_log');
  await assert.rejects(G.authorize(c, null, 'read', 'Patient'), G.ForbiddenError);
  await assert.rejects(G.authorize(c, undefined, 'read', 'Patient', { patientId: 'p9' }), G.ForbiddenError);
  await assert.rejects(G.authorize(c, { id: 1, username: 'x', role: 'root' }, 'read', 'Patient'), G.ForbiddenError);
  await assert.rejects(G.authorize(c, users.doctor, 'delete', 'Patient'), G.ForbiddenError);
  await assert.rejects(G.authorize(c, users.doctor, 'read', 'Basic'), G.ForbiddenError);
  await assert.rejects(G.authorize(c, users.doctor, { evil: 1 }, 'Patient'), G.ForbiddenError);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.audit_log') - before, 6);
  const r = (await c.query("SELECT * FROM emr.audit_log WHERE patient_id = 'p9'")).rows[0];
  assert.deepStrictEqual([r.outcome, r.reason, r.user_id, r.username], ['refused', 'not-signed-in', null, null]);
  assert.strictEqual((await c.query("SELECT action FROM emr.audit_log ORDER BY id DESC LIMIT 1")).rows[0].action, 'invalid');
});

test('every role, action and type: the answer equals the matrix and each call leaves one row', { skip }, async () => {
  const before = await count('SELECT count(*) n FROM emr.audit_log'); let calls = 0, allowed = 0;
  for (const role of ROLES) for (const action of ACTIONS) for (const type of TYPES) {
    calls++; const want = can(role, action, type); if (want) allowed++;
    const p = G.authorize(c, users[role], action, type, { id: 'x', patientId: 'pm' });
    if (want) assert.strictEqual(await p, true); else await assert.rejects(p, G.ForbiddenError);
  }
  assert.strictEqual(calls, 5 * 5 * 16);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.audit_log') - before, calls);
  assert.strictEqual(await count("SELECT count(*) n FROM emr.audit_log WHERE patient_id = 'pm' AND outcome = 'allowed'"), allowed);
  for (const role of ROLES) for (const perm of ADMIN_PERMISSIONS) {
    const p = G.authorizeAdmin(c, users[role], perm);
    if (canAdmin(role, perm)) assert.strictEqual(await p, true); else await assert.rejects(p, G.ForbiddenError);
  }
});

test('UPDATE, DELETE and TRUNCATE on emr.audit_log are refused', { skip }, async () => {
  const id = (await c.query('SELECT id FROM emr.audit_log LIMIT 1')).rows[0].id;
  const n = await count('SELECT count(*) n FROM emr.audit_log');
  await refused(c.query("UPDATE emr.audit_log SET outcome = 'allowed' WHERE id = $1", [id]), '23001');
  await refused(c.query('DELETE FROM emr.audit_log WHERE id = $1', [id]), '23001');
  await refused(c.query('DELETE FROM emr.audit_log'), '23001');
  await refused(c.query('TRUNCATE emr.audit_log'), '23001');
  assert.strictEqual(await count('SELECT count(*) n FROM emr.audit_log'), n);
});

test('only the admin reads the audit log, and the read is itself audited', { skip }, async () => {
  const rows = await G.readAudit(c, users.admin, { patientId: 'p1' });
  assert.strictEqual(rows.length, 2); assert.ok(rows[0].id > rows[1].id, 'newest first');
  assert.strictEqual((await G.readAudit(c, users.admin, { limit: 1 })).length, 1);
  assert.strictEqual((await G.readAudit(c, users.admin, { limit: 100000 })).length <= 500, true);
  const byUser = await G.readAudit(c, users.admin, { userId: users.viewer.id });
  assert.ok(byUser.length > 0);
  assert.deepStrictEqual(byUser.every(r => String(r.user_id) === String(users.viewer.id)), true);
  const last = (await c.query('SELECT * FROM emr.audit_log ORDER BY id DESC LIMIT 1')).rows[0];
  assert.deepStrictEqual([last.action, last.outcome, last.username], ['audit.read', 'allowed', 'u-admin']);
  for (const role of ['doctor', 'nurse', 'lab', 'viewer']) await assert.rejects(G.readAudit(c, users[role]), G.ForbiddenError);
  await assert.rejects(G.readAudit(c, null), G.ForbiddenError);
});

test('the log keeps its rows when the user is switched off, and holds no clinical content', { skip }, async () => {
  await c.query("UPDATE emr.users SET active = false WHERE username = 'u-nurse'");
  assert.ok(await count("SELECT count(*) n FROM emr.audit_log WHERE username = 'u-nurse'") > 0);
  const cols = (await c.query("SELECT column_name FROM information_schema.columns WHERE table_schema='emr' AND table_name='audit_log' ORDER BY 1")).rows.map(r => r.column_name);
  assert.deepStrictEqual(cols, ['action', 'at', 'id', 'outcome', 'patient_id', 'reason', 'resource_id', 'resource_type', 'role', 'user_id', 'username']);
});
