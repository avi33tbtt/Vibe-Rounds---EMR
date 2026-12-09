'use strict';
// S5.06a (E5.1): the Bundle sent to VCF, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const G = require('../src/auth/guard');
const { buildPatientBundle } = require('../src/vcf/bundle');
const TYPES = ['Patient', 'Condition', 'Observation', 'QuestionnaireResponse'];   // written out here on purpose: not imported from the module under test
const { ROLES } = require('../src/auth/permissions');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
let admin, c, dbName; const u = {};
const urlFor = (name) => { const x = new URL(ADMIN); x.pathname = '/' + name; return x.toString(); };
const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
const fixtures = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).bundles
  .map(b => JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')));
const resources = (b) => b.entry.map(e => e.resource);
const ofPatient = (id) => fixtures.find(b => resources(b).some(r => r.resourceType === 'Patient' && r.id === id));
const noMeta = (r) => { const x = JSON.parse(JSON.stringify(r)); if (x.meta) { delete x.meta.versionId; if (!Object.keys(x.meta).length) delete x.meta; } return x; };
const sent = (b) => b.entry.map(e => noMeta(e.resource));
const refused = (e) => e && e.name === 'ForbiddenError';

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c);
  for (const role of ROLES) { await A.createUser(c, { username: 'u-' + role, password: PW, role }); u[role] = (await A.login(c, 'u-' + role, PW)).user; }
  for (const b of fixtures) for (const r of resources(b)) await S.create(c, u.doctor, r);   // patients first in each fixture
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('the Bundle holds the patient\'s four types in a fixed order, the Patient first, and equals what was stored', { skip }, async () => {
  const b = await buildPatientBundle(c, u.doctor, 'pt-dm2-a');
  assert.strictEqual(b.resourceType, 'Bundle'); assert.strictEqual(b.type, 'collection');
  const want = resources(ofPatient('pt-dm2-a')).filter(r => TYPES.includes(r.resourceType));
  const rank = (t) => TYPES.indexOf(t);
  want.sort((x, y) => rank(x.resourceType) - rank(y.resourceType) || (x.id < y.id ? -1 : 1));
  assert.deepStrictEqual(sent(b), want.map(noMeta));
  assert.strictEqual(b.entry[0].resource.resourceType, 'Patient');
  assert.deepStrictEqual(await buildPatientBundle(c, u.doctor, 'pt-dm2-a'), b, 'the same call gives the same Bundle');
});

test('only that patient and only the four types: no other patient, no Encounter', { skip }, async () => {
  assert.ok(resources(ofPatient('pt-dm2-a')).some(r => r.resourceType === 'Encounter'), 'the fixture does hold an Encounter, so this test means something');
  const b = await buildPatientBundle(c, u.doctor, 'pt-dm2-a');
  assert.ok(b.entry.every(e => TYPES.includes(e.resource.resourceType)), 'only the four types');
  assert.ok(b.entry.every(e => e.resource.id === 'pt-dm2-a' || /pt-dm2-a/.test(JSON.stringify(e.resource.subject))), 'only this patient');
  assert.ok(!JSON.stringify(b).includes('pt-htn-b'), 'nothing of another patient');
});

test('the latest version is sent; an amended record shows its new value', { skip }, async () => {
  const obs = (await buildPatientBundle(c, u.doctor, 'pt-dm2-a')).entry.map(e => e.resource).find(r => r.resourceType === 'Observation' && r.valueQuantity);
  const next = JSON.parse(JSON.stringify(obs)); next.valueQuantity.value = obs.valueQuantity.value + 1;
  await S.amend(c, u.doctor, next);
  const again = (await buildPatientBundle(c, u.doctor, 'pt-dm2-a')).entry.map(e => e.resource).find(r => r.id === obs.id);
  assert.strictEqual(again.valueQuantity.value, obs.valueQuantity.value + 1);
  assert.strictEqual((await buildPatientBundle(c, u.doctor, 'pt-dm2-a')).entry.filter(e => e.resource.id === obs.id).length, 1, 'one entry per record, not one per version');
});

test('a record entered in error is left out', { skip }, async () => {
  const before = (await buildPatientBundle(c, u.doctor, 'pt-htn-b')).entry.map(e => e.resource);
  const o = before.find(r => r.resourceType === 'Observation');
  await S.markEnteredInError(c, u.doctor, 'Observation', o.id);
  const after = (await buildPatientBundle(c, u.doctor, 'pt-htn-b')).entry.map(e => e.resource);
  assert.strictEqual(after.length, before.length - 1); assert.ok(!after.some(r => r.id === o.id));
});

test('doctor, nurse and viewer may build it; lab and admin are refused as a whole, with an audit row each', { skip }, async () => {
  for (const role of ['doctor', 'nurse', 'viewer']) assert.ok((await buildPatientBundle(c, u[role], 'pt-fever-d')).entry.length > 0, role);
  for (const role of ['lab', 'admin']) {
    const n0 = +(await c.query("SELECT count(*) n FROM emr.audit_log WHERE outcome = 'refused'")).rows[0].n;
    await assert.rejects(buildPatientBundle(c, u[role], 'pt-fever-d'), refused, role);
    const n1 = +(await c.query("SELECT count(*) n FROM emr.audit_log WHERE outcome = 'refused'")).rows[0].n;
    assert.ok(n1 > n0, role + ': the refusal is in the audit log');
  }
  await assert.rejects(buildPatientBundle(c, null, 'pt-fever-d'), refused, 'not signed in');
});

test('an unknown patient, a patient entered in error and a bad id are refused; the permission check comes first', { skip }, async () => {
  await assert.rejects(buildPatientBundle(c, u.doctor, 'nobody'), { name: 'NotFoundError' });
  await assert.rejects(buildPatientBundle(c, u.doctor, 'bad id!'), { name: 'ValidationError' });
  await assert.rejects(buildPatientBundle(c, u.doctor, undefined), { name: 'ValidationError' });
  await assert.rejects(buildPatientBundle(c, u.lab, 'nobody'), refused, 'a role that may not read learns nothing about existence');
  await S.markEnteredInError(c, u.doctor, 'Patient', 'pt-dm2htn-c');
  await assert.rejects(buildPatientBundle(c, u.doctor, 'pt-dm2htn-c'), { name: 'NotFoundError' });
});

test('the order is by type then id, whatever order the records were stored in', { skip }, async () => {
  const first = resources(ofPatient('pt-fever-d')).find(r => r.resourceType === 'Condition');
  const early = JSON.parse(JSON.stringify(first)); early.id = 'a-stored-last-sorts-first'; delete early.meta;   // stored after the Observations, must still come before them
  await S.create(c, u.doctor, early);
  const ids = (await buildPatientBundle(c, u.doctor, 'pt-fever-d')).entry.map(e => e.resource.resourceType + ':' + e.resource.id);
  const conds = ids.filter(x => x.startsWith('Condition:'));
  assert.deepStrictEqual(conds, [...conds].sort());
  assert.strictEqual(conds[0], 'Condition:a-stored-last-sorts-first');
  assert.ok(ids.lastIndexOf(conds[conds.length - 1]) < ids.findIndex(x => x.startsWith('Observation:')), 'Conditions come before Observations');
});
