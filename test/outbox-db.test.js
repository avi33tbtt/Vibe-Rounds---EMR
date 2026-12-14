'use strict';
// S3.02a (E3.1): emr.outbox, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const { seedStore, generatePatients } = require('../src/seed/synthetic');
const { FHIR_TABLES } = require('../vendor/case-schema');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const FEED_TYPES = [...FHIR_TABLES.map(t => t.res), 'Organization'];
let admin, c, dbName, doctor, boss;
const urlFor = (name) => { const x = new URL(ADMIN); x.pathname = '/' + name; return x.toString(); };
const count = async (sql, args) => +(await c.query(sql, args)).rows[0].n;
const refused = (p) => assert.rejects(p, e => e.code === '23001');

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c);
  await A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' });
  await A.createUser(c, { username: 'u-admin', password: PW, role: 'admin' });
  doctor = (await A.login(c, 'u-doctor', PW)).user; boss = (await A.login(c, 'u-admin', PW)).user;
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('the types queued are exactly the types the vendored feed has a table for (nine)', () => {
  assert.strictEqual(FEED_TYPES.length, 9);
  const sql = fs.readFileSync(path.join(__dirname, '..', 'migrations', '0005_outbox.sql'), 'utf8');
  const list = /WHEN \(NEW\.type IN \(([^)]*)\)\)/.exec(sql)[1].split(',').map(s => s.trim().replace(/'/g, '')).sort();
  assert.deepStrictEqual(list, [...FEED_TYPES].sort());
});

test('every stored version of a feed type gets one outbox row, in write order, waiting', { skip }, async () => {
  const seeded = await seedStore(c, doctor, { seed: 21, count: 6 });
  assert.strictEqual(await count('SELECT count(*) n FROM emr.outbox'), seeded.resources);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.outbox WHERE processed_at IS NULL AND attempts = 0 AND last_error IS NULL'), seeded.resources);
  const rows = (await c.query('SELECT o.seq, r.recorded_at FROM emr.outbox o JOIN emr.resource r USING (type, id, version) ORDER BY o.seq')).rows;
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].recorded_at >= rows[i - 1].recorded_at, 'seq order is write order');
  assert.strictEqual(await count("SELECT count(*) n FROM emr.outbox WHERE type = 'Patient'"), 6);
});

test('an amendment and an entered-in-error mark are new outbox rows for the same resource', { skip }, async () => {
  const cond = generatePatients({ seed: 21, count: 6 }).flatMap(p => p.resources).find(r => r.resourceType === 'Condition');
  const before = await count('SELECT count(*) n FROM emr.outbox');
  await S.amend(c, doctor, { ...cond, onsetDateTime: '2020-02-02' });
  await S.markEnteredInError(c, doctor, 'Condition', cond.id);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.outbox'), before + 2);
  const v = (await c.query("SELECT version FROM emr.outbox WHERE type = 'Condition' AND id = $1 ORDER BY seq", [cond.id])).rows.map(r => r.version);
  assert.deepStrictEqual(v, [1, 2, 3]);
});

test('types the feed has no table for are not queued; an Organization is', { skip }, async () => {
  const before = await count('SELECT count(*) n FROM emr.outbox');
  await S.create(c, boss, { resourceType: 'Practitioner', id: 'prac-1', name: [{ family: 'Synthetic' }] });
  assert.strictEqual(await count("SELECT count(*) n FROM emr.resource WHERE type = 'Practitioner'"), 1);
  assert.strictEqual(await count('SELECT count(*) n FROM emr.outbox'), before, 'Practitioner is not queued');
  await S.create(c, boss, { resourceType: 'Organization', id: 'org-1', name: 'Synthetic clinic' });
  assert.strictEqual(await count("SELECT count(*) n FROM emr.outbox WHERE type = 'Organization'"), 1);
});

test('a refused or failed write leaves no outbox row, and the row is written in the same transaction', { skip }, async () => {
  const before = await count('SELECT count(*) n FROM emr.outbox');
  await assert.rejects(S.create(c, doctor, { resourceType: 'Condition', id: 'bad-1', subject: { reference: 'Patient/nobody' } }));
  assert.strictEqual(await count('SELECT count(*) n FROM emr.outbox'), before);
  await c.query('BEGIN');
  await c.query("INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by) VALUES ('Patient','tx-1',1,'tx-1','active',$1,'x')", [JSON.stringify({ resourceType: 'Patient', id: 'tx-1' })]);
  assert.strictEqual(await count("SELECT count(*) n FROM emr.outbox WHERE id = 'tx-1'"), 1, 'visible inside the transaction');
  await c.query('ROLLBACK');
  assert.strictEqual(await count("SELECT count(*) n FROM emr.outbox WHERE id = 'tx-1'"), 0, 'gone with the rollback');
});

test('progress can be recorded; the version a row names cannot change; a waiting row cannot be deleted', { skip }, async () => {
  const seq = (await c.query("SELECT seq FROM emr.outbox WHERE type = 'Patient' ORDER BY seq LIMIT 1")).rows[0].seq;
  await c.query("UPDATE emr.outbox SET attempts = attempts + 1, last_error = 'boom' WHERE seq = $1", [seq]);
  await c.query('UPDATE emr.outbox SET processed_at = now(), last_error = NULL WHERE seq = $1', [seq]);
  for (const sql of ["UPDATE emr.outbox SET id = 'other' WHERE seq = $1", 'UPDATE emr.outbox SET version = 9 WHERE seq = $1', "UPDATE emr.outbox SET type = 'Condition' WHERE seq = $1", "UPDATE emr.outbox SET enqueued_at = now() - interval '1 day' WHERE seq = $1"]) await refused(c.query(sql, [seq]));
  const waiting = (await c.query('SELECT seq FROM emr.outbox WHERE processed_at IS NULL ORDER BY seq LIMIT 1')).rows[0].seq;
  await refused(c.query('DELETE FROM emr.outbox WHERE seq = $1', [waiting]));
  assert.strictEqual((await c.query('DELETE FROM emr.outbox WHERE seq = $1', [seq])).rowCount, 1, 'a processed row can be cleaned up');
  await assert.rejects(c.query("INSERT INTO emr.outbox (type, id, version) VALUES ('Patient', 'ghost', 1)"), e => e.code === '23503');
  await assert.rejects(c.query("INSERT INTO emr.outbox (type, id, version) SELECT type, id, version FROM emr.outbox LIMIT 1"), e => e.code === '23505' || e.code === '23503');
});

test('the migration list now has thirteen files', { skip }, async () => {
  assert.strictEqual(await count('SELECT count(*) n FROM emr.schema_migrations'), 13);
});
