'use strict';
// S3.04c (E3.3, part c): feed rebuild, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (a role that may CREATE DATABASE and ROLE).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');
const path = require('node:path');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const { seedStore } = require('../src/seed/synthetic');
const { ensureFeed, FEED_TABLES } = require('../src/feed/schema');
const { projectPending } = require('../src/feed/project');
const { rebuildFeed } = require('../src/feed/rebuild');
const { pseudonym } = require('../src/feed/deidentify');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const K1 = 'test-feed-key-0123456789', K2 = 'another-feed-key-9876543210', PW = 'correct horse battery';
delete process.env.EMR_FEED_KEY; delete process.env.EMR_FEED_READERS;
const TAG = { system: 'urn:vcf:tag', code: 'synthetic', display: 'Synthetic test data, not a real patient' };
const ROLE = 'rb_' + crypto.randomBytes(3).toString('hex');
let admin, c, dbName, doctor, ro;
const urlFor = (name, user, pw) => { const x = new URL(ADMIN); x.pathname = '/' + name; if (user) { x.username = user; x.password = pw; } return x.toString(); };
const asRole = async () => { const { Client } = require('pg'); const k = new Client({ connectionString: urlFor(dbName, ROLE, 'rolepw') }); await k.connect(); return k; };
// every feed row, every column except imported_at (a clock) and id (the table's own serial number, new after a rebuild), sorted, as text
const snapshot = async () => { const out = []; for (const t of FEED_TABLES) for (const r of (await c.query(`SELECT * FROM ${t}`)).rows) { delete r.imported_at; delete r.id; out.push(t + ' ' + JSON.stringify(r)); } return out.sort(); };

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName); await admin.query(`CREATE ROLE ${ROLE} LOGIN PASSWORD 'rolepw'`);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c); await ensureFeed(c);
  await A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' });
  doctor = (await A.login(c, 'u-doctor', PW)).user;
  await seedStore(c, doctor, { seed: 51, count: 4 });
  await S.create(c, doctor, { resourceType: 'Procedure', id: 'proc-x', status: 'completed', code: { coding: [{ system: 'http://snomed.info/sct', code: '399208008', display: 'Plain chest X-ray' }] }, subject: { reference: 'Patient/syn-51-001' }, performedDateTime: '2026-03-04T10:00:00+05:45', meta: { tag: [TAG] } });
  await projectPending(c, { key: K1 });
});
test.after(async () => { if (skip) return; if (ro) await ro.end().catch(() => {}); await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.query(`DROP ROLE IF EXISTS ${ROLE}`); await admin.end(); });

test('no key or a short key: nothing is changed, not even emptied', { skip }, async () => {
  const before = await snapshot(); assert.ok(before.length > 30);
  await assert.rejects(rebuildFeed(c, {}), (e) => e.code === 'feed-key-missing');
  await assert.rejects(rebuildFeed(c, { key: 'short' }), (e) => e.code === 'feed-key-missing');
  assert.deepStrictEqual(await snapshot(), before);
});

test('a rebuild with a new key replaces every row: same count, no old-key id left, every id the new pseudonym', { skip }, async () => {
  const before = await snapshot();
  const r = await rebuildFeed(c, { key: K2 });
  assert.strictEqual(r.cleared, before.length);
  assert.deepStrictEqual(r.projected, { processed: (await c.query("SELECT count(*) n FROM emr.current WHERE type <> 'Practitioner'")).rows[0].n * 1, failed: 0, deleted: 0 });
  const after = await snapshot();
  assert.strictEqual(after.length, before.length, 'same number of rows');
  const old = pseudonym(K1, 'Patient', 'syn-51-001'), neu = pseudonym(K2, 'Patient', 'syn-51-001');
  assert.ok(before.some((x) => x.includes(old))); assert.ok(!after.some((x) => x.includes(old)), 'no old-key pseudonym left');
  assert.ok(after.some((x) => x.includes(neu)));
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM fhir_patient_emr WHERE fhir_resource_id = $1', [neu])).rows[0].n, 1);
});

test('rebuilding again with the same key gives exactly the same rows', { skip }, async () => {
  const a = await snapshot();
  await rebuildFeed(c, { key: K2 });
  assert.deepStrictEqual(await snapshot(), a);
});

test('a batch delete in an analytics app, a stray row and a wrong value are all cured; entered-in-error stays out; component rows come back', { skip }, async () => {
  const good = await snapshot();
  await c.query('DELETE FROM fhir_observation_emr'); await c.query('DELETE FROM fhir_patient_emr WHERE fhir_resource_id IN (SELECT fhir_resource_id FROM fhir_patient_emr LIMIT 2)');
  await c.query("INSERT INTO fhir_diagnosis_emr (fhir_resource_id, patient_id) VALUES ('stray-1', 'stray')");
  await c.query("UPDATE fhir_encounter_emr SET encounter_type = 'XXX'");
  assert.notDeepStrictEqual(await snapshot(), good);
  await rebuildFeed(c, { key: K2 });
  assert.deepStrictEqual(await snapshot(), good);
  assert.ok((await c.query("SELECT count(*) n FROM fhir_observation_emr WHERE code IN ('8480-6', '8462-4')")).rows[0].n > 0, 'blood pressure component rows are back');
  await S.markEnteredInError(c, doctor, 'Procedure', 'proc-x');
  await rebuildFeed(c, { key: K2 });
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM fhir_procedure_emr WHERE fhir_resource_id = $1', [pseudonym(K2, 'Procedure', 'proc-x')])).rows[0].n, 0);
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM emr.resource WHERE id = 'proc-x'")).rows[0].n, 2, 'the history stays in emr.resource');
});

test('the rebuild uses the latest version only and leaves the private record and older outbox rows alone', { skip }, async () => {
  const cur = (await c.query("SELECT json FROM emr.current JOIN emr.resource USING (type, id, version) WHERE type = 'Condition' ORDER BY id LIMIT 1")).rows[0].json;
  const base = { ...cur }; delete base.meta;
  await S.amend(c, doctor, { ...base, onsetDateTime: '2002-02-02', meta: { tag: [TAG] } });       // v2 waits in the outbox
  const resources = +(await c.query('SELECT count(*) n FROM emr.resource')).rows[0].n, outbox = +(await c.query('SELECT count(*) n FROM emr.outbox')).rows[0].n;
  const cur2 = +(await c.query("SELECT count(*) n FROM emr.current WHERE type <> 'Practitioner'")).rows[0].n;
  const rb = await rebuildFeed(c, { key: K2 });
  assert.strictEqual(rb.projected.processed, cur2, 'one projection per current resource: the older version rows are not queued again');
  assert.strictEqual(String((await c.query('SELECT onset_date FROM fhir_diagnosis_emr WHERE fhir_resource_id = $1', [pseudonym(K2, 'Condition', cur.id)])).rows[0].onset_date.getFullYear()), '2002');
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM emr.resource')).rows[0].n, resources);
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM emr.outbox')).rows[0].n, outbox);
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM emr.outbox WHERE processed_at IS NULL')).rows[0].n, 0);
});

test('small batches still rebuild everything (limit 7)', { skip }, async () => {
  const good = await snapshot();
  const r = await rebuildFeed(c, { key: K2, limit: 7 });
  assert.ok(r.projected.processed > 21, 'several batches were needed');
  assert.deepStrictEqual(await snapshot(), good);
});

test('emptying and queueing again are one transaction: if queueing fails, the feed is NOT emptied', { skip }, async () => {
  const good = await snapshot();
  await c.query(`CREATE FUNCTION emr.test_fail_requeue() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.processed_at IS NULL AND OLD.processed_at IS NOT NULL THEN RAISE EXCEPTION 'requeue failed on purpose'; END IF; RETURN NEW; END $$`);
  await c.query('CREATE TRIGGER zz_fail_requeue BEFORE UPDATE ON emr.outbox FOR EACH ROW EXECUTE FUNCTION emr.test_fail_requeue()');
  try {
    await assert.rejects(rebuildFeed(c, { key: K2 }), /requeue failed on purpose/);
    assert.deepStrictEqual(await snapshot(), good, 'the feed is as it was');
  } finally { await c.query('DROP TRIGGER zz_fail_requeue ON emr.outbox; DROP FUNCTION emr.test_fail_requeue()'); }
  await rebuildFeed(c, { key: K2 });
  assert.deepStrictEqual(await snapshot(), good);
});

test('grants: kept by the rebuild; given again when roles are named, also on a table made new; missing role named = error', { skip }, async () => {
  const { grantFeed } = require('../src/feed/grants');
  await grantFeed(c, { roles: [ROLE] });
  ro = await asRole();
  assert.deepStrictEqual((await rebuildFeed(c, { key: K2 })).granted, [], 'no roles named: nothing granted by the rebuild');
  await ro.query('SELECT 1 FROM fhir_patient_emr');                                            // TRUNCATE kept the grant
  await c.query('DROP TABLE fhir_allergy_emr');
  assert.deepStrictEqual((await rebuildFeed(c, { key: K2, roles: [ROLE] })).granted, [ROLE]);
  for (const t of FEED_TABLES) await ro.query(`SELECT 1 FROM ${t}`);                           // the new table has its grant again
  assert.ok(+(await ro.query('SELECT count(*) n FROM fhir_allergy_emr')).rows[0].n >= 0);
  await assert.rejects(rebuildFeed(c, { key: K2, roles: ['no_such_role_' + ROLE] }), (e) => e.code === 'role-missing');
});

test('rows that cannot be projected are counted, not hidden; the rebuild does not loop', { skip }, async () => {
  await c.query('ALTER TABLE fhir_diagnosis_emr RENAME COLUMN code_system TO code_system_away');
  try {
    const r = await rebuildFeed(c, { key: K2 });
    assert.ok(r.projected.failed > 0 && r.projected.processed > 0);
    assert.ok(+(await c.query('SELECT count(*) n FROM emr.outbox WHERE processed_at IS NULL AND last_error IS NOT NULL')).rows[0].n > 0, 'the failure is recorded in the outbox');
  } finally { await c.query('ALTER TABLE fhir_diagnosis_emr RENAME COLUMN code_system_away TO code_system'); }
  const r2 = await rebuildFeed(c, { key: K2 });
  assert.strictEqual(r2.projected.failed, 0);
});

test('npm run feed:rebuild: needs a database url and a key, prints the result, exits 0', { skip }, async () => {
  const root = path.join(__dirname, '..');
  const run = (env) => spawnSync('node', ['scripts/feed-rebuild.js'], { cwd: root, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  let r = run({}); assert.strictEqual(r.status, 2); assert.match(r.stderr, /EMR_DATABASE_URL/);
  r = run({ EMR_DATABASE_URL: urlFor(dbName) }); assert.strictEqual(r.status, 2); assert.match(r.stderr, /feed-key-missing/);
  const before = await snapshot();
  r = run({ EMR_DATABASE_URL: urlFor(dbName), EMR_FEED_KEY: K2 });
  assert.strictEqual(r.status, 0, r.stderr); const out = JSON.parse(r.stdout); assert.strictEqual(out.cleared, before.length); assert.strictEqual(out.projected.failed, 0);
  assert.deepStrictEqual(await snapshot(), before);
  assert.strictEqual(require('../package.json').scripts['feed:rebuild'], 'node scripts/feed-rebuild.js');
});
