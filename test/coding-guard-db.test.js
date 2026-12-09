'use strict';
// S4.07b: guard.authorizeCoding writes one audit row per call and agrees with canCoding for every role and permission.
// Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js). PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const G = require('../src/auth/guard');
const { ROLES, CODING_PERMISSIONS, canCoding } = require('../src/auth/permissions');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
let admin, c, dbName; const users = {};
const urlFor = (name) => { const u = new URL(ADMIN); u.pathname = '/' + name; return u.toString(); };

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

test('every role and coding permission: allowed or refused as the table says, one audit row each', { skip }, async () => {
  const n = async () => +(await c.query('SELECT count(*) n FROM emr.audit_log')).rows[0].n;
  const before = await n(); let calls = 0;
  for (const role of ROLES) for (const perm of CODING_PERMISSIONS) {
    calls++;
    const p = G.authorizeCoding(c, users[role], perm);
    if (canCoding(role, perm)) assert.strictEqual(await p, true); else await assert.rejects(p, G.ForbiddenError);
    const row = (await c.query('SELECT * FROM emr.audit_log ORDER BY id DESC LIMIT 1')).rows[0];
    assert.deepStrictEqual([row.action, row.role, row.outcome, row.resource_type], [perm, role, canCoding(role, perm) ? 'allowed' : 'refused', null]);
  }
  assert.strictEqual(calls, 15);
  assert.strictEqual(await n() - before, calls);
});

test('nobody signed in, an unknown permission and an admin permission are refused and audited', { skip }, async () => {
  const before = +(await c.query('SELECT count(*) n FROM emr.audit_log')).rows[0].n;
  await assert.rejects(G.authorizeCoding(c, null, 'coding.review'), /not signed in/);
  await assert.rejects(G.authorizeCoding(c, users.doctor, 'coding.delete'), G.ForbiddenError);
  await assert.rejects(G.authorizeCoding(c, users.admin, 'audit.read'), G.ForbiddenError);
  await assert.rejects(G.authorizeCoding(c, { role: 'doctor' }, undefined), G.ForbiddenError);
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM emr.audit_log')).rows[0].n - before, 4);
  const broken = { query: async () => { throw new Error('disk full'); } };
  await assert.rejects(G.authorizeCoding(broken, users.doctor, 'coding.review'), /disk full/, 'fail closed');
});
