'use strict';
// S2.05b (E2.3): the coding rules are enforced inside the store, on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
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
const SN = 'http://snomed.info/sct', LN = 'http://loinc.org', RX = 'http://www.nlm.nih.gov/research/umls/rxnorm';
const OBS_CAT = 'http://terminology.hl7.org/CodeSystem/observation-category';
const ICD = 'http://hl7.org/fhir/sid/icd-10';
const meta = { tag: [{ system: 'urn:vcf:tag', code: 'synthetic' }] };
const subject = { reference: 'Patient/p1' };
const cond = (id, code) => ({ resourceType: 'Condition', id, meta, subject, code });
const lab = (id, code) => ({ resourceType: 'Observation', id, meta, subject, status: 'final', category: [cc(OBS_CAT, 'laboratory')], code, effectiveDateTime: '2026-09-01', valueQuantity: { value: 7.1, unit: '%', system: 'http://unitsofmeasure.org', code: '%' } });
const med = (id, code) => ({ resourceType: 'MedicationRequest', id, meta, subject, status: 'active', intent: 'order', medicationCodeableConcept: code });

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

test('the three refusals of the row store nothing: ICD problem, lab with SNOMED CT first, drug with a wrong system', { skip }, async () => {
  const before = await total();
  await assert.rejects(S.create(c, doc, cond('c-icd', cc(ICD, 'E11'))), (e) => e instanceof S.ValidationError && e.problems.some(p => /ICD is never/.test(p)));
  await assert.rejects(S.create(c, doc, lab('o-sn', cc(SN, '43396009'))), (e) => e instanceof S.ValidationError && e.problems.some(p => /wrong-primary/.test(p)));
  await assert.rejects(S.create(c, doc, med('m-ndc', cc('http://hl7.org/fhir/sid/ndc', '0000-0000'))), (e) => e instanceof S.ValidationError && e.problems.some(p => /wrong-primary/.test(p)));
  assert.strictEqual(await total(), before, 'nothing may be stored');
  assert.strictEqual(await count("SELECT count(*) n FROM emr.resource WHERE id IN ('c-icd','o-sn','m-ndc')"), 0);
});

test('ICD as a second coding, or outside the coded fields, is refused too', { skip }, async () => {
  const before = await total();
  await assert.rejects(S.create(c, doc, cond('c-icd2', { coding: [{ system: SN, code: '44054006' }, { system: ICD, code: 'E11' }] })), /ICD is never/);
  await assert.rejects(S.create(c, doc, { ...cond('c-icd3', cc(SN, '44054006')), extension: [{ url: 'urn:x', valueCoding: { system: 'http://hl7.org/fhir/sid/icd-10-cm', code: 'E11.9' } }] }), /ICD is never/);
  assert.strictEqual(await total(), before);
});

test('an amendment is checked too: a good record cannot be amended to ICD, and keeps its history', { skip }, async () => {
  await S.create(c, doc, cond('c-amend', cc(SN, '44054006')));
  await assert.rejects(S.amend(c, doc, cond('c-amend', cc(ICD, 'E11'))), /ICD is never/);
  assert.strictEqual(await count("SELECT count(*) n FROM emr.resource WHERE id = 'c-amend'"), 1);
  assert.strictEqual((await S.amend(c, doc, { ...cond('c-amend', cc(SN, '44054006')), onsetDateTime: '2020-01-15' })).version, 2);
});

test('valid codings are stored: lab with LOINC, drug with RxNorm then a local code, a body site with text only', { skip }, async () => {
  assert.ok(await S.create(c, doc, lab('o-ok', cc(LN, '4548-4'))));
  assert.ok(await S.create(c, doc, med('m-ok', { coding: [{ system: RX, code: '6809' }, { system: 'urn:vibe-rounds:local:formulary', code: 'GLU-500' }] })));
  assert.ok(await S.create(c, doc, { resourceType: 'Procedure', id: 'pr-text', meta, subject, status: 'completed', code: cc(SN, '387713003'), performedDateTime: '2026-09-01', bodySite: [{ text: 'left knee, not yet coded' }] }));
});

test('markEnteredInError still works on a record that holds an old, wrongly coded value', { skip }, async () => {
  await c.query(`INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by)
    VALUES ('Condition', 'c-legacy', 1, 'p1', 'active', $1, 'legacy')`, [JSON.stringify(cond('c-legacy', cc(ICD, 'E11')))]);
  assert.strictEqual((await S.markEnteredInError(c, doc, 'Condition', 'c-legacy')).status, 'entered-in-error');
});

test('all 27 fixtures still store', { skip }, async () => {
  const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
  const idx = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const admin2 = await (async () => { await A.createUser(c, { username: 'u-admin', password: PW, role: 'admin' }); return (await A.login(c, 'u-admin', PW)).user; })();
  let n = 0;
  for (const b of idx.bundles) {
    const res = JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')).entry.map(e => e.resource);
    for (const r of res.filter(r => r.resourceType === 'Patient')) { await S.create(c, doc, r); n++; }
    for (const r of res.filter(r => r.resourceType !== 'Patient')) { await S.create(c, ['Practitioner', 'Organization'].includes(r.resourceType) ? admin2 : doc, r); n++; }
  }
  assert.strictEqual(n, 27);
});
