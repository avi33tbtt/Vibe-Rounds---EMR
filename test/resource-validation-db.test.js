'use strict';
// S2.03b (E1.3): validation and the patient check inside the store, on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
let admin, c, dbName, doc;
const count = async (sql, args) => +(await c.query(sql, args)).rows[0].n;
const total = () => count('SELECT count(*) n FROM emr.resource');
const cc = (system, code) => ({ coding: [{ system, code }] });
const meta = { tag: [{ system: 'urn:vcf:tag', code: 'synthetic' }] };
const cond = (id, pid, extra) => ({ resourceType: 'Condition', id, meta, subject: { reference: 'Patient/' + pid }, code: cc('http://snomed.info/sct', '44054006'), ...extra });
const obs = (id, pid, extra) => ({ resourceType: 'Observation', id, meta, subject: { reference: 'Patient/' + pid }, status: 'final', category: [cc('http://terminology.hl7.org/CodeSystem/observation-category', 'laboratory')], code: cc('http://loinc.org', '4548-4'),
  effectiveDateTime: '2026-09-01', valueQuantity: { value: 7.1, unit: '%' }, ...extra });

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  const x = new URL(ADMIN); x.pathname = '/' + dbName;
  c = new Client({ connectionString: x.toString() }); await c.connect();
  await migrate(c);
  await A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' });
  doc = (await A.login(c, 'u-doctor', PW)).user;
  await S.create(c, doc, { resourceType: 'Patient', id: 'p1', meta, gender: 'female', birthDate: '1970-05-01' });
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('the three refusals of the row: Condition with no code, Observation with a bad status, unknown patient', { skip }, async () => {
  const before = await total();
  const noCode = cond('c-nocode', 'p1'); delete noCode.code;
  await assert.rejects(S.create(c, doc, noCode), (e) => e instanceof S.ValidationError && e.code === 'INVALID' && e.problems.includes('Condition: code is required'));
  await assert.rejects(S.create(c, doc, obs('o-bad', 'p1', { status: 'finished' })), (e) => e instanceof S.ValidationError && /status must be one of/.test(e.message));
  await assert.rejects(S.create(c, doc, cond('c-ghost', 'ghost')), (e) => e instanceof S.ValidationError && e.message === 'Patient/ghost does not exist');
  assert.strictEqual(await total(), before, 'nothing may be stored');
});

test('all problems come back together, as a list', { skip }, async () => {
  await assert.rejects(S.create(c, doc, obs('o-many', 'p1', { status: 'x', valueQuantity: { value: 'high' }, effectiveDateTime: '2026-02-30' })),
    (e) => { assert.ok(e.problems.length >= 3, e.problems.join('|')); assert.strictEqual(e.message, e.problems.join('; ')); return true; });
});

test('a valid record is stored; a patient entered in error takes no new records', { skip }, async () => {
  assert.strictEqual((await S.create(c, doc, cond('c-ok', 'p1'))).version, 1);
  await S.create(c, doc, { resourceType: 'Patient', id: 'p-err', meta });
  await S.create(c, doc, cond('c-before-err', 'p-err'));
  await S.markEnteredInError(c, doc, 'Patient', 'p-err');
  await assert.rejects(S.create(c, doc, cond('c-after-err', 'p-err')), /Patient\/p-err was entered in error/);
  assert.strictEqual(await count("SELECT count(*) n FROM emr.resource WHERE id = 'c-after-err'"), 0);
});

test('an amendment is checked too, and the failed one stores nothing', { skip }, async () => {
  const bad = cond('c-ok', 'p1'); delete bad.code;
  await assert.rejects(S.amend(c, doc, bad), S.ValidationError);
  await assert.rejects(S.amend(c, doc, obs('c-ok', 'p1')), S.NotFoundError);   // no Observation has this id
  assert.strictEqual(await count("SELECT count(*) n FROM emr.resource WHERE id = 'c-ok'"), 1);
  const good = cond('c-ok', 'p1', { onsetDateTime: '2020-01-15' });
  assert.strictEqual((await S.amend(c, doc, good)).version, 2);
});

test('records of the directory types need no patient; a Practitioner without a name is refused', { skip }, async () => {
  const admin2 = await (async () => { await A.createUser(c, { username: 'u-admin', password: PW, role: 'admin' }); return (await A.login(c, 'u-admin', PW)).user; })();
  assert.strictEqual((await S.create(c, admin2, { resourceType: 'Organization', id: 'org1', name: 'Synthetic Clinic' })).patient_id, null);
  await assert.rejects(S.create(c, admin2, { resourceType: 'Practitioner', id: 'dr1' }), /name must be a list/);
  assert.strictEqual((await S.create(c, admin2, { resourceType: 'Practitioner', id: 'dr1', name: [{ family: 'Synthetic' }] })).version, 1);
});

test('marking entered-in-error does not re-validate the stored content', { skip }, async () => {
  // a record written before a rule existed must still be possible to retire
  await c.query(`INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by)
    VALUES ('Condition', 'c-legacy', 1, 'p1', 'active', '{"resourceType":"Condition","id":"c-legacy","subject":{"reference":"Patient/p1"}}', 'legacy')`);
  assert.strictEqual((await S.markEnteredInError(c, doc, 'Condition', 'c-legacy')).status, 'entered-in-error');
});
