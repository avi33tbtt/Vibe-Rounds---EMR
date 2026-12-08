'use strict';
// S3.02b (E3.1): the nine feed tables, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// Expected columns are read from the vendored FHIR_TABLES `extra` text and the common columns written out here, not from batchDdl itself.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { FHIR_TABLES, ORG_TABLE } = require('../vendor/case-schema');
const { ensureFeed, FEED_TABLES, FEED_SUFFIX } = require('../src/feed/schema');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
let admin, c, dbName;
const urlFor = (name) => { const x = new URL(ADMIN); x.pathname = '/' + name; return x.toString(); };
const PG_TYPE = { VARCHAR: 'character varying', DATE: 'date', JSONB: 'jsonb', TIMESTAMP: 'timestamp without time zone', NUMERIC: 'numeric', TEXT: 'text' };
const parse = (extra) => extra.split(/,\s*(?![^()]*\))/).map(d => { const m = /^(\w+)\s+(\w+)/.exec(d.trim()); return [m[1], PG_TYPE[m[2]]]; });
const COMMON = [['id', 'integer'], ['fhir_resource_id', 'character varying'], ['fhir_resource_type', 'character varying'], ['patient_id', 'character varying'], ['json_content', 'jsonb'], ['imported_at', 'timestamp without time zone'], ['ingestion_batch_id', 'character varying']];
const ORG_COLS = [['id', 'integer'], ['fhir_resource_id', 'character varying'], ['name', 'text'], ['city', 'character varying'], ['state', 'character varying'], ['zip', 'character varying'], ['phone', 'character varying'], ['json_content', 'jsonb'], ['ingestion_batch_id', 'character varying']];
const expected = {};
for (const t of FHIR_TABLES) { const own = parse(t.extra); expected[`${t.tbl}_emr`] = [...COMMON.slice(0, 4), ...own, ...COMMON.slice(4)]; }
expected[`${ORG_TABLE}_emr`] = ORG_COLS;
const snapshot = async () => (await c.query(`SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`)).rows;
const indexes = async () => (await c.query(`SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1, 2`)).rows;

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('the table names are the nine fhir_*_emr names', () => {
  assert.strictEqual(FEED_SUFFIX, 'emr');
  assert.deepStrictEqual([...FEED_TABLES].sort(), ['fhir_allergy_emr', 'fhir_diagnosis_emr', 'fhir_encounter_emr', 'fhir_immunization_emr', 'fhir_medication_emr', 'fhir_observation_emr', 'fhir_organization_emr', 'fhir_patient_emr', 'fhir_procedure_emr']);
  assert.ok(Object.isFrozen(FEED_TABLES));
});

test('ensureFeed creates the nine tables with exactly the vendored columns, in order, and nothing else', { skip }, async () => {
  assert.deepStrictEqual(await ensureFeed(c), [...FEED_TABLES]);
  const tables = (await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1")).rows.map(r => r.table_name);
  assert.deepStrictEqual(tables, Object.keys(expected).sort(), 'only the nine tables');
  const rows = await snapshot();
  for (const [tbl, cols] of Object.entries(expected)) {
    const got = rows.filter(r => r.table_name === tbl).map(r => [r.column_name, r.data_type]);
    assert.deepStrictEqual(got, cols, tbl);
  }
});

test('keys, defaults and indexes: unique resource id, patient id required, an index on patient id and batch (and code where the case app has one)', { skip }, async () => {
  const rows = await snapshot();
  for (const t of FHIR_TABLES) {
    const name = `${t.tbl}_emr`, col = (n) => rows.find(r => r.table_name === name && r.column_name === n);
    assert.strictEqual(col('fhir_resource_id').is_nullable, 'NO', name);
    assert.strictEqual(col('patient_id').is_nullable, 'NO', name);
    assert.match(col('fhir_resource_type').column_default, new RegExp(`'${t.res}'`), name + ' default type');
    assert.match(col('imported_at').column_default, /now\(\)/i, name);
  }
  const idx = (await indexes()).map(r => r.indexname);
  for (const t of FHIR_TABLES) for (const k of ['patient_id', 'batch', ...t.idx]) assert.ok(idx.includes(`idx_fhir_emr_${t.type}_${k}`), `${t.type} ${k}`);
  const uniq = (await c.query("SELECT tc.table_name FROM information_schema.table_constraints tc WHERE tc.table_schema = 'public' AND tc.constraint_type = 'UNIQUE' ORDER BY 1")).rows.map(r => r.table_name);
  assert.deepStrictEqual(uniq, Object.keys(expected).sort(), 'fhir_resource_id is unique in every table');
  await assert.rejects(c.query("INSERT INTO fhir_patient_emr (fhir_resource_id, patient_id) VALUES ('a', NULL)"), e => e.code === '23502');
  await c.query("INSERT INTO fhir_patient_emr (fhir_resource_id, patient_id, ingestion_batch_id) VALUES ('p-1', 'p-1', 'emr')");
  await assert.rejects(c.query("INSERT INTO fhir_patient_emr (fhir_resource_id, patient_id) VALUES ('p-1', 'p-1')"), e => e.code === '23505');
  assert.strictEqual((await c.query("SELECT fhir_resource_type FROM fhir_patient_emr WHERE fhir_resource_id = 'p-1'")).rows[0].fhir_resource_type, 'Patient');
});

test('running it again changes nothing: same columns, same indexes, rows kept', { skip }, async () => {
  const before = [await snapshot(), await indexes()];
  await ensureFeed(c); await ensureFeed(c);
  assert.deepStrictEqual([await snapshot(), await indexes()], before);
  assert.strictEqual((await c.query('SELECT count(*)::int n FROM fhir_patient_emr')).rows[0].n, 1, 'the row written earlier is still there');
});

test('the tables are in public with the suffix emr only: other batches are not created, and a failure rolls everything back', { skip }, async () => {
  assert.strictEqual((await c.query("SELECT count(*)::int n FROM information_schema.tables WHERE table_schema = 'public' AND table_name NOT LIKE '%\\_emr'")).rows[0].n, 0);
  const { Client } = require('pg');
  const name = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  await admin.query('CREATE DATABASE ' + name);
  const u = new URL(ADMIN); u.pathname = '/' + name;
  const d = new Client({ connectionString: u.toString() }); await d.connect();
  try {
    await d.query('CREATE TABLE fhir_observation_emr (clash int)');        // a table with the wrong shape is already there
    await assert.rejects(ensureFeed(d), e => e.code === '42703');           // its patient_id index cannot be made, after patient and encounter were

  } finally { await d.end(); }
  const e = new Client({ connectionString: u.toString() }); await e.connect();
  const left = (await e.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1")).rows.map(r => r.table_name);
  await e.end(); await admin.query('DROP DATABASE ' + name);
  assert.deepStrictEqual(left, ['fhir_observation_emr'], 'the failed run left none of the other tables behind');
});
