'use strict';
// S3.04b (E3.3, part b): grants on the feed, proved on a real PostgreSQL with real login roles. Needs EMR_TEST_ADMIN_URL, a SUPERUSER-like role (it creates
// roles), see emr-core-db.test.js. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const { seedStore } = require('../src/seed/synthetic');
const { ensureFeed, FEED_TABLES } = require('../src/feed/schema');
const { projectPending } = require('../src/feed/project');
const { grantFeed } = require('../src/feed/grants');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const KEY = 'test-feed-key-0123456789', PW = 'correct horse battery';
process.env.EMR_FEED_KEY = KEY;
const sfx = crypto.randomBytes(3).toString('hex');
const R1 = 'ro_' + sfx, R2 = 'app_' + sfx;
let admin, c, dbName, doctor, r1, r2;
const urlFor = (name, user, pw) => { const x = new URL(ADMIN); x.pathname = '/' + name; if (user) { x.username = user; x.password = pw; } return x.toString(); };
const asRole = async (role) => { const { Client } = require('pg'); const k = new Client({ connectionString: urlFor(dbName, role, 'rolepw') }); await k.connect(); return k; };
const refused = (p) => assert.rejects(p, (e) => e.code === '42501', 'permission denied expected');

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  await admin.query(`CREATE ROLE ${R1} LOGIN PASSWORD 'rolepw'`); await admin.query(`CREATE ROLE ${R2} LOGIN PASSWORD 'rolepw'`);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c); await ensureFeed(c);
  await A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' });
  doctor = (await A.login(c, 'u-doctor', PW)).user;
  await seedStore(c, doctor, { seed: 41, count: 3 }); await projectPending(c);
});
test.after(async () => {
  if (skip) return;
  for (const k of [r1, r2]) if (k) await k.end().catch(() => {});
  await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.query(`DROP ROLE IF EXISTS ${R1}`); await admin.query(`DROP ROLE IF EXISTS ${R2}`); await admin.end();
});

test('before any grant a role cannot read the feed; after grantFeed it reads all nine tables and only reads them', { skip }, async () => {
  r1 = await asRole(R1);
  for (const t of FEED_TABLES) await refused(r1.query(`SELECT 1 FROM ${t}`));
  assert.deepStrictEqual(await grantFeed(c, { roles: [R1] }), [R1]);
  let rows = 0;
  for (const t of FEED_TABLES) rows += +(await r1.query(`SELECT count(*) n FROM ${t}`)).rows[0].n;
  assert.ok(rows > 20, 'the projected rows are readable');
  assert.ok(+(await r1.query('SELECT count(*) n FROM fhir_observation_emr WHERE fhir_resource_id LIKE $1', ['obs-%'])).rows[0].n > 0);
  for (const t of FEED_TABLES) {
    await refused(r1.query(`INSERT INTO ${t} (fhir_resource_id) VALUES ('x')`));
    await refused(r1.query(`UPDATE ${t} SET fhir_resource_id = 'y'`));
    await refused(r1.query(`DELETE FROM ${t}`));
    await refused(r1.query(`TRUNCATE ${t}`));
  }
});

test('the granted role cannot read the private record: emr and terminology are closed', { skip }, async () => {
  for (const t of ['emr.resource', 'emr.current', 'emr.users', 'emr.sessions', 'emr.audit_log', 'emr.outbox', 'terminology.concept']) await refused(r1.query(`SELECT 1 FROM ${t}`));
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM information_schema.role_table_grants WHERE grantee = $1 AND table_schema <> 'public'", [R1])).rows[0].n, 0);
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM information_schema.role_table_grants WHERE grantee = $1 AND privilege_type <> 'SELECT'", [R1])).rows[0].n, 0);
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM information_schema.role_table_grants WHERE grantee = $1", [R1])).rows[0].n, 9, 'exactly nine SELECT grants');
});

test('several roles in one call; running again changes nothing; the default list comes from EMR_FEED_READERS', { skip }, async () => {
  assert.deepStrictEqual(await grantFeed(c, { roles: [R1, R2, R2] }), [R1, R2]);
  assert.deepStrictEqual(await grantFeed(c, { roles: [R1, R2] }), [R1, R2]);
  r2 = await asRole(R2);
  for (const t of FEED_TABLES) await r2.query(`SELECT 1 FROM ${t}`);
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM information_schema.role_table_grants WHERE grantee = $1", [R2])).rows[0].n, 9);
  const saved = process.env.EMR_FEED_READERS;
  try { process.env.EMR_FEED_READERS = ` ${R2} , ${R1} `; assert.deepStrictEqual(await grantFeed(c), [R2, R1]); }
  finally { if (saved === undefined) delete process.env.EMR_FEED_READERS; else process.env.EMR_FEED_READERS = saved; }
  await assert.rejects(grantFeed(c), (e) => e.code === 'role-missing' && /vibe_readonly/.test(e.message), 'default role vibe_readonly does not exist in this test database');
});

test('a missing role grants nothing to anyone; bad names, PUBLIC and empty lists are refused', { skip }, async () => {
  await c.query(`REVOKE SELECT ON ALL TABLES IN SCHEMA public FROM ${R2}`);
  await assert.rejects(grantFeed(c, { roles: [R2, 'no_such_role_' + sfx] }), (e) => e.code === 'role-missing');
  await refused(r2.query('SELECT 1 FROM fhir_patient_emr'));
  for (const bad of ['public', 'PUBLIC', 'pg_read_all_data', 'x"; DROP TABLE emr.resource; --', 'a b', '', '1abc', 'x'.repeat(64), null, 5])
    await assert.rejects(grantFeed(c, { roles: [bad] }), (e) => e.code === 'role-name-invalid', String(bad));
  await assert.rejects(grantFeed(c, { roles: [] }), /non-empty/);
  assert.ok(+(await c.query('SELECT count(*) n FROM emr.resource')).rows[0].n > 0, 'nothing was dropped');
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM information_schema.role_table_grants WHERE grantee = 'PUBLIC' AND table_name LIKE 'fhir_%_emr'")).rows[0].n, 0, 'PUBLIC has no grant on the feed');
});

test('a feed table made again has lost its grant; granting again restores it', { skip }, async () => {
  await grantFeed(c, { roles: [R2] });
  await c.query('DROP TABLE fhir_allergy_emr'); await ensureFeed(c);
  await refused(r2.query('SELECT 1 FROM fhir_allergy_emr'));
  await r2.query('SELECT 1 FROM fhir_patient_emr');
  await grantFeed(c, { roles: [R2] });
  await r2.query('SELECT 1 FROM fhir_allergy_emr');
});
