'use strict';
// S3.02c (E3.1): the projector, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// Every feed row is compared with what the VENDORED mapResource gives for the stored resource, for all nine types. No de-identification yet (S3.03).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const { seedStore } = require('../src/seed/synthetic');
const { ensureFeed, FEED_TABLES } = require('../src/feed/schema');
const { projectPending } = require('../src/feed/project');
const { mapResource, DEFS, safeJson } = require('../vendor/case-map');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const TAG = { system: 'urn:vcf:tag', code: 'synthetic', display: 'Synthetic test data, not a real patient' };
let admin, c, dbName, doctor, boss;
const urlFor = (name) => { const x = new URL(ADMIN); x.pathname = '/' + name; return x.toString(); };
const n = async (sql, a) => +(await c.query(sql, a)).rows[0].n;

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c); await ensureFeed(c);
  await A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' });
  await A.createUser(c, { username: 'u-admin', password: PW, role: 'admin' });
  doctor = (await A.login(c, 'u-doctor', PW)).user; boss = (await A.login(c, 'u-admin', PW)).user;
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const feedRow = async (key, id) => (await c.query(`SELECT * FROM ${DEFS[key].tbl}_emr WHERE fhir_resource_id = $1`, [id])).rows[0];
// what the feed row must hold: the vendored mapping of the stored resource, column by column
async function expectRow(r) {
  const [key, values] = mapResource(r, r.id, safeJson(r), 'emr');
  const got = await feedRow(key, r.id);
  assert.ok(got, `${r.resourceType}/${r.id} has a feed row`);
  DEFS[key].cols.forEach((col, i) => {
    const want = values[i], have = got[col];
    if (col === 'json_content') return assert.deepStrictEqual(have, JSON.parse(want), `${r.id} json_content`);
    if (col === 'address') return assert.deepStrictEqual(have, want === null ? null : JSON.parse(want), `${r.id} address`);
    if (col.endsWith('_date')) {            // DATE or TIMESTAMP column: pg returns a local Date; the mapped value is 'YYYY-MM-DD' or 'YYYY-MM-DD HH:MM'
      if (want === null) return assert.strictEqual(have, null, `${r.id} ${col}`);
      return assert.strictEqual(have.getTime(), new Date(String(want).replace(' ', 'T')).getTime(), `${r.id} ${col}`);
    }
    if (col === 'value') return assert.strictEqual(have === null ? null : Number(have), want, `${r.id} value`);
    assert.strictEqual(have, want, `${r.id} ${col}`);
  });
  assert.strictEqual(got.ingestion_batch_id, 'emr');
  return key;
}
const stored = async () => (await c.query("SELECT r.json, r.status FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE type <> 'Practitioner' ORDER BY type, id")).rows;

test('after seeding and four more types, every feed row equals the vendored mapResource output (all nine types)', { skip }, async () => {
  const seeded = await seedStore(c, doctor, { seed: 31, count: 8 });
  const pid = 'syn-31-001', ref = { reference: `Patient/${pid}` };
  const extra = [
    { resourceType: 'Procedure', id: 'proc-1', status: 'completed', code: { coding: [{ system: 'http://snomed.info/sct', code: '399208008', display: 'Plain chest X-ray' }] }, subject: ref, performedDateTime: '2026-03-04T10:00:00' },
    { resourceType: 'Immunization', id: 'imm-1', status: 'completed', vaccineCode: { coding: [{ system: 'http://snomed.info/sct', code: '1119349007', display: 'COVID-19 mRNA vaccine' }] }, patient: ref, occurrenceDateTime: '2026-02-01' },
    { resourceType: 'AllergyIntolerance', id: 'alg-1', clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: 'active' }] }, code: { coding: [{ system: 'http://www.nlm.nih.gov/research/umls/rxnorm', code: '7980', display: 'Penicillin G' }] }, patient: ref, recordedDate: '2018-04-02', reaction: [{ manifestation: [{ coding: [{ system: 'http://snomed.info/sct', code: '271807003', display: 'Skin rash' }] }], severity: 'mild' }] },
  ];
  for (const r of extra) await S.create(c, doctor, { ...r, meta: { tag: [TAG] } });
  await S.create(c, boss, { resourceType: 'Organization', id: 'org-1', name: 'Synthetic clinic', address: [{ city: 'Butwal', state: 'Lumbini', postalCode: '32907' }], telecom: [{ value: '000-0000' }], meta: { tag: [TAG] } });
  const total = seeded.resources + 4;
  assert.strictEqual(await n('SELECT count(*) n FROM emr.outbox WHERE processed_at IS NULL'), total);
  assert.deepStrictEqual(await projectPending(c), { processed: total, failed: 0, deleted: 0 });
  assert.strictEqual(await n('SELECT count(*) n FROM emr.outbox WHERE processed_at IS NULL'), 0);
  const keys = new Set();
  for (const row of await stored()) keys.add(await expectRow(row.json));
  assert.deepStrictEqual([...keys].sort(), Object.keys(DEFS).sort(), 'all nine types were compared');
  let rows = 0; for (const t of FEED_TABLES) rows += await n(`SELECT count(*) n FROM ${t}`);
  assert.strictEqual(rows, total, 'one feed row per stored resource, no more');
});

test('running again does nothing; an amendment updates the same feed row (no second row)', { skip }, async () => {
  assert.deepStrictEqual(await projectPending(c), { processed: 0, failed: 0, deleted: 0 });
  const cur = (await c.query("SELECT json FROM emr.current JOIN emr.resource USING (type, id, version) WHERE type = 'Condition' ORDER BY id LIMIT 1")).rows[0].json;
  const before = await n('SELECT count(*) n FROM fhir_diagnosis_emr');
  const amended = { ...cur, onsetDateTime: '2001-02-03' }; delete amended.meta;
  await S.amend(c, doctor, { ...amended, meta: { tag: [TAG] } });
  assert.deepStrictEqual(await projectPending(c), { processed: 1, failed: 0, deleted: 0 });
  assert.strictEqual(await n('SELECT count(*) n FROM fhir_diagnosis_emr'), before);
  assert.strictEqual(String((await feedRow('diagnosis', cur.id)).onset_date.getFullYear()), '2001');
});

test('several waiting versions of one resource are projected from the latest one, and every outbox row is marked', { skip }, async () => {
  const obs = (await c.query("SELECT json FROM emr.current JOIN emr.resource USING (type, id, version) WHERE type = 'Observation' AND id LIKE '%-a1c-%' ORDER BY id LIMIT 1")).rows[0].json;
  const base = { ...obs }; delete base.meta;
  for (const v of [7.1, 7.9]) await S.amend(c, doctor, { ...base, valueQuantity: { ...obs.valueQuantity, value: v }, meta: { tag: [TAG] } });
  assert.strictEqual(await n("SELECT count(*) n FROM emr.outbox WHERE processed_at IS NULL AND id = $1", [obs.id]), 2);
  assert.deepStrictEqual(await projectPending(c), { processed: 2, failed: 0, deleted: 0 });
  assert.strictEqual(Number((await feedRow('observation', obs.id)).value), 7.9);
});

test('an entered-in-error resource is not written to the feed: its earlier feed row is deleted', { skip }, async () => {
  const id = 'proc-1';
  assert.ok(await feedRow('procedure', id));
  await S.markEnteredInError(c, doctor, 'Procedure', id);
  assert.deepStrictEqual(await projectPending(c), { processed: 1, failed: 0, deleted: 1 });
  assert.strictEqual(await feedRow('procedure', id), undefined);
  assert.strictEqual(await n("SELECT count(*) n FROM emr.resource WHERE id = 'proc-1'"), 2, 'the history stays in emr.resource');
  await S.create(c, doctor, { resourceType: 'Immunization', id: 'imm-9', status: 'completed', vaccineCode: { coding: [{ system: 'http://snomed.info/sct', code: '1119349007' }] }, patient: { reference: 'Patient/syn-31-001' }, occurrenceDateTime: '2026-05-05' });
  await S.markEnteredInError(c, doctor, 'Immunization', 'imm-9');
  assert.deepStrictEqual(await projectPending(c), { processed: 2, failed: 0, deleted: 0 }, 'created and retired before projecting: nothing was ever written, so nothing to delete');
  assert.strictEqual(await feedRow('immunization', 'imm-9'), undefined);
});

test('a failure is recorded and does not stop the others; it is retried up to maxAttempts', { skip }, async () => {
  await S.create(c, doctor, { resourceType: 'Condition', id: 'cond-ok', clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] }, code: { coding: [{ system: 'http://snomed.info/sct', code: '44054006' }] }, subject: { reference: 'Patient/syn-31-002' }, onsetDateTime: '2020-01-01' });
  await S.create(c, doctor, { resourceType: 'Encounter', id: 'enc-after', status: 'finished', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/syn-31-002' }, period: { start: '2026-06-01T08:00:00', end: '2026-06-01T08:30:00' } });
  await c.query('ALTER TABLE fhir_diagnosis_emr RENAME TO fhir_diagnosis_emr_away');          // the feed table is gone, as if the feed were being rebuilt
  try {
    assert.deepStrictEqual(await projectPending(c), { processed: 1, failed: 1, deleted: 0 }, 'the encounter after the failed row still went through');
    assert.ok(await feedRow('encounter', 'enc-after'));
    const bad = (await c.query("SELECT attempts, last_error, processed_at FROM emr.outbox WHERE id = 'cond-ok'")).rows[0];
    assert.strictEqual(bad.attempts, 1); assert.match(bad.last_error, /fhir_diagnosis_emr/); assert.strictEqual(bad.processed_at, null);
    for (let i = 0; i < 6; i++) await projectPending(c);
    assert.strictEqual(+(await c.query("SELECT attempts FROM emr.outbox WHERE id = 'cond-ok'")).rows[0].attempts, 5, 'stops at maxAttempts');
    assert.deepStrictEqual(await projectPending(c, { maxAttempts: 6 }), { processed: 0, failed: 1, deleted: 0 }, 'a higher limit tries it once more');
  } finally { await c.query('ALTER TABLE fhir_diagnosis_emr_away RENAME TO fhir_diagnosis_emr'); }
  await c.query("UPDATE emr.outbox SET attempts = 0 WHERE id = 'cond-ok'");
  assert.deepStrictEqual(await projectPending(c), { processed: 1, failed: 0, deleted: 0 }, 'once the table is back, it goes through');
  assert.ok(await feedRow('diagnosis', 'cond-ok'));
  assert.strictEqual((await c.query("SELECT last_error FROM emr.outbox WHERE id = 'cond-ok'")).rows[0].last_error, null);
});

test('limit caps one call; bad options are refused', { skip }, async () => {
  for (const id of ['enc-l1', 'enc-l2', 'enc-l3']) await S.create(c, doctor, { resourceType: 'Encounter', id, status: 'finished', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/syn-31-003' }, period: { start: '2026-07-01T08:00:00', end: '2026-07-01T08:30:00' } });
  assert.strictEqual((await projectPending(c, { limit: 2 })).processed, 2);
  assert.strictEqual((await projectPending(c, { limit: 2 })).processed, 1);
  for (const bad of [0, -1, 1.5, '5']) await assert.rejects(projectPending(c, { limit: bad }), /limit must be/);
});

test('the feed write and the processed mark are one transaction: if the mark fails, the feed row is not kept', { skip }, async () => {
  await S.create(c, doctor, { resourceType: 'Encounter', id: 'enc-tx', status: 'finished', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/syn-31-004' }, period: { start: '2026-08-01T08:00:00', end: '2026-08-01T08:30:00' } });
  await c.query(`CREATE FUNCTION emr.test_fail_mark() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.id = 'enc-tx' AND NEW.processed_at IS NOT NULL THEN RAISE EXCEPTION 'mark failed on purpose'; END IF; RETURN NEW; END $$`);
  await c.query('CREATE TRIGGER zz_fail BEFORE UPDATE ON emr.outbox FOR EACH ROW EXECUTE FUNCTION emr.test_fail_mark()');
  try {
    assert.deepStrictEqual(await projectPending(c), { processed: 0, failed: 1, deleted: 0 });
    assert.strictEqual(await feedRow('encounter', 'enc-tx'), undefined, 'the write was rolled back with the failed mark');
    assert.match((await c.query("SELECT last_error FROM emr.outbox WHERE id = 'enc-tx'")).rows[0].last_error, /mark failed on purpose/);
  } finally { await c.query('DROP TRIGGER zz_fail ON emr.outbox; DROP FUNCTION emr.test_fail_mark()'); }
  assert.deepStrictEqual(await projectPending(c), { processed: 1, failed: 0, deleted: 0 });
  assert.ok(await feedRow('encounter', 'enc-tx'));
});
