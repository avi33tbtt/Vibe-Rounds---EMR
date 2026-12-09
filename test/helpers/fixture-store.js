'use strict';
// S5.06d2a: a throwaway PostgreSQL database holding the four S1.05 fixtures, stored through the resource store.
// Needs env EMR_TEST_ADMIN_URL (a superuser connection, see emr-core-db.test.js). close() always drops the database.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { migrate } = require('../../src/db/migrate');
const A = require('../../src/auth/accounts');
const S = require('../../src/store/resources');
const { ROLES } = require('../../src/auth/permissions');

const PW = 'correct horse battery';
const dir = path.join(__dirname, '..', '..', 'contracts', 'fixtures');

function skipReason(env = process.env) {
  return env.EMR_TEST_ADMIN_URL ? null : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
}

// Resolves { client, users, dbName, close() }. A failure part way drops what was made.
async function makeFixtureStore(adminUrl = process.env.EMR_TEST_ADMIN_URL) {
  const { Client } = require('pg');
  const dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  let client = null; let made = false;
  const close = async () => {
    try { if (client) await client.end(); } catch (e) { /* already closed */ }
    client = null;
    try { if (made) await admin.query('DROP DATABASE IF EXISTS ' + dbName); } finally { made = false; await admin.end().catch(() => {}); }
  };
  try {
    await admin.query('CREATE DATABASE ' + dbName); made = true;
    const u = new URL(adminUrl); u.pathname = '/' + dbName;
    client = new Client({ connectionString: u.toString() }); await client.connect();
    await migrate(client);
    const users = {};
    for (const role of ROLES) { await A.createUser(client, { username: 'u-' + role, password: PW, role }); users[role] = (await A.login(client, 'u-' + role, PW)).user; }
    const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).bundles;
    for (const b of index) {
      const bundle = JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8'));
      for (const e of bundle.entry) await S.create(client, users.doctor, e.resource);   // patient first in each fixture
    }
    return { client, users, dbName, close };
  } catch (e) { await close(); throw e; }
}

module.exports = { makeFixtureStore, skipReason, PW };
