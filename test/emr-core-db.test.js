'use strict';
// S2.01 (E1.1): schema emr, versions and the append-only rule, proved on a real PostgreSQL.
// Needs EMR_TEST_ADMIN_URL, a connection (a role that may CREATE DATABASE) to a throwaway server, for example
//   EMR_TEST_ADMIN_URL=postgres://emr_test:pw@127.0.0.1:5432/postgres npm test
// The test makes its own database and drops it at the end. Without the variable the tests are skipped (not proven).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';

const fixtureDir = path.join(__dirname, '..', 'contracts', 'fixtures');
const bundles = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'index.json'), 'utf8')).bundles
  .map(b => JSON.parse(fs.readFileSync(path.join(fixtureDir, b.file), 'utf8')));

let Client, admin, db, c, dbName;
const urlFor = (name) => { const u = new URL(ADMIN); u.pathname = '/' + name; return u.toString(); };
const patientOf = (r) => r.resourceType === 'Patient' ? r.id : ((r.subject || r.patient || {}).reference || '').replace('Patient/', '');
const insert = (cl, r, version = 1, status = 'active', patientId) => cl.query(
  'INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7)',
  [r.resourceType, r.id, version, patientId === undefined ? patientOf(r) : patientId, status, JSON.stringify(r), 'test']);
const refused = async (p, code) => { await assert.rejects(p, (e) => { assert.strictEqual(e.code, code, e.message); return true; }); };
const count = async (sql, args) => +(await c.query(sql, args)).rows[0].n;

test.before(async () => {
  if (skip) return;
  ({ Client } = require('pg'));
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  db = new Client({ connectionString: urlFor(dbName) }); await db.connect();
  c = db;
});
test.after(async () => {
  if (skip) return;
  await db.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end();
});

test('migrate applies 0001 once, records its checksum, and does nothing the second time', { skip }, async () => {
  assert.deepStrictEqual(await migrate(c), ['0001_emr_core.sql', '0002_users_sessions.sql', '0003_audit_log.sql', '0004_terminology.sql', '0005_outbox.sql', '0006_formulary.sql', '0007_coding_review.sql', '0008_form_capture.sql', '0009_import_staging.sql', '0010_audit_sign_in.sql', '0011_smart_tokens.sql', '0012_smart_codes.sql', '0013_smart_launch.sql']);
  assert.deepStrictEqual(await migrate(c), []);
  const m = (await c.query('SELECT * FROM emr.schema_migrations')).rows;
  assert.strictEqual(m.length, 13);
  assert.match(m[0].sha256, /^[0-9a-f]{64}$/);
  const t = (await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='emr' ORDER BY 1")).rows.map(r => r.table_name);
  assert.deepStrictEqual(t, ['audit_log', 'coding_review', 'current', 'form_capture', 'formulary', 'import_batch', 'import_item', 'outbox', 'resource', 'schema_migrations', 'sessions', 'smart_code', 'smart_jti', 'smart_launch', 'smart_token', 'users']);
});

test('an applied migration that has changed is refused; a bad file name is refused', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  fs.copyFileSync(path.join(__dirname, '..', 'migrations', '0001_emr_core.sql'), path.join(dir, '0001_emr_core.sql'));
  fs.appendFileSync(path.join(dir, '0001_emr_core.sql'), '\n-- edited after it was applied\n');
  await assert.rejects(migrate(c, dir), /has changed; add a new file/);
  fs.rmSync(dir, { recursive: true });
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  fs.writeFileSync(path.join(dir2, 'extra.sql'), 'SELECT 1');
  await assert.rejects(migrate(c, dir2), /must look like 0001_name\.sql/);
  fs.rmSync(dir2, { recursive: true });
});

test('a failing migration rolls back and is not recorded', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  fs.copyFileSync(path.join(__dirname, '..', 'migrations', '0001_emr_core.sql'), path.join(dir, '0001_emr_core.sql'));
  fs.writeFileSync(path.join(dir, '0002_bad.sql'), 'CREATE TABLE emr.half (a int); SELECT 1/0;');
  await assert.rejects(migrate(c, dir), /division by zero/);
  assert.strictEqual(await count("SELECT count(*) n FROM information_schema.tables WHERE table_schema='emr' AND table_name='half'"), 0);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.schema_migrations'), 13);
  fs.rmSync(dir, { recursive: true });
});

test('UPDATE, DELETE and TRUNCATE on emr.resource are refused', { skip }, async () => {
  const pt = bundles[0].entry[0].resource;
  await insert(c, pt);
  await refused(c.query("UPDATE emr.resource SET status = 'entered-in-error' WHERE id = $1", [pt.id]), '23001');
  await refused(c.query('UPDATE emr.resource SET json = $1 WHERE id = $2', [JSON.stringify({ ...pt, gender: 'female' }), pt.id]), '23001');
  await refused(c.query('DELETE FROM emr.resource WHERE id = $1', [pt.id]), '23001');
  await refused(c.query('TRUNCATE emr.resource'), '0A000');          // PostgreSQL itself: emr.current has a foreign key to it
  await refused(c.query('TRUNCATE emr.resource CASCADE'), '23001');  // reaches the trigger, which refuses
  assert.strictEqual(await count('SELECT count(*) n FROM emr.resource WHERE id = $1', [pt.id]), 1);
  assert.strictEqual((await c.query('SELECT json FROM emr.resource WHERE id = $1', [pt.id])).rows[0].json.gender, pt.gender);
});

test('versions count up with no gap and no repeat; emr.current follows the latest', { skip }, async () => {
  const pt = bundles[0].entry[0].resource;
  await refused(insert(c, pt, 1), '23514');                       // repeat of version 1 (the version rule; the primary key is the backstop)
  await refused(insert(c, pt, 3), '23514');                       // gap: 3 after 1
  await refused(insert(c, pt, 0), '23514');                       // below 1
  await insert(c, { ...pt, gender: 'other' }, 2);
  const cur = (await c.query('SELECT version, recorded_by FROM emr.current WHERE type = $1 AND id = $2', ['Patient', pt.id])).rows;
  assert.deepStrictEqual(cur, [{ version: 2, recorded_by: 'test' }]);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.resource WHERE id = $1', [pt.id]), 2);
});

test('entered-in-error is a new version; the history stays', { skip }, async () => {
  const cond = bundles[0].entry[1].resource;
  await insert(c, cond, 1);
  await insert(c, cond, 2, 'entered-in-error');
  const h = (await c.query('SELECT version, status FROM emr.resource WHERE id = $1 ORDER BY version', [cond.id])).rows;
  assert.deepStrictEqual(h, [{ version: 1, status: 'active' }, { version: 2, status: 'entered-in-error' }]);
  assert.strictEqual((await c.query('SELECT status FROM emr.current WHERE id = $1', [cond.id])).rows[0].status, 'entered-in-error');
});

test('record checks: status, json type and id, patient rule', { skip }, async () => {
  const obs = bundles[0].entry[2].resource;
  await refused(insert(c, obs, 1, 'deleted'), '23514');                              // status
  await refused(c.query("INSERT INTO emr.resource (type,id,version,patient_id,status,json,recorded_by) VALUES ('Observation',$1,1,'pt-dm2-a','active',$2,'test')", [obs.id, JSON.stringify({ ...obs, resourceType: 'Condition' })]), '23514'); // json type differs from column
  await refused(c.query("INSERT INTO emr.resource (type,id,version,patient_id,status,json,recorded_by) VALUES ('Observation','x-1',1,'pt-dm2-a','active',$1,'test')", [JSON.stringify(obs)]), '23514'); // json id differs
  await refused(insert(c, obs, 1, 'active', null), '23514');                          // Observation needs a patient
  await refused(c.query("INSERT INTO emr.resource (type,id,version,patient_id,status,json,recorded_by) VALUES ('Patient','pt-other',1,'pt-dm2-a','active',$1,'test')", [JSON.stringify({ resourceType: 'Patient', id: 'pt-other' })]), '23514'); // Patient's patient_id is its own id
  await refused(c.query("INSERT INTO emr.resource (type,id,version,patient_id,status,json,recorded_by) VALUES ('Organization','org-1',1,'pt-dm2-a','active',$1,'test')", [JSON.stringify({ resourceType: 'Organization', id: 'org-1' })]), '23514'); // Organization has none
  await refused(c.query("INSERT INTO emr.resource (type,id,version,patient_id,status,json,recorded_by) VALUES ('Observation','obs-no-who',1,'pt-dm2-a','active',$1,'')", [JSON.stringify({ resourceType: 'Observation', id: 'obs-no-who' })]), '23514'); // recorded_by empty
  await insert(c, { resourceType: 'Organization', id: 'org-1' }, 1, 'active', null);   // allowed with no patient
});

test('every resource of the four shared fixture Bundles can be stored, one version 1 each', { skip }, async () => {
  let n = 0;
  for (const b of bundles) for (const { resource } of b.entry) {
    const have = await count('SELECT count(*) n FROM emr.resource WHERE type = $1 AND id = $2', [resource.resourceType, resource.id]);
    if (have === 0) { await insert(c, resource); n++; }
  }
  assert.ok(n >= 25, 'stored ' + n);
  for (const b of bundles) {
    const pid = b.entry[0].resource.id;
    assert.strictEqual(await count('SELECT count(*) n FROM emr.current WHERE patient_id = $1', [pid]), b.entry.length, pid);
  }
});

test('two writers of the same next version: exactly one wins', { skip }, async () => {
  const pt = bundles[3].entry[0].resource;
  const other = new Client({ connectionString: urlFor(dbName) }); await other.connect();
  try {
    const res = await Promise.allSettled([insert(c, { ...pt, gender: 'male' }, 2), insert(other, { ...pt, gender: 'other' }, 2)]);
    assert.strictEqual(res.filter(r => r.status === 'fulfilled').length, 1);
    assert.strictEqual(await count('SELECT count(*) n FROM emr.resource WHERE id = $1', [pt.id]), 2);
  } finally { await other.end(); }
});
