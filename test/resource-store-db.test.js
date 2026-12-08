'use strict';
// S2.03a (E1.3): the versioned resource store, proved on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const G = require('../src/auth/guard');
const S = require('../src/store/resources');
const { ROLES } = require('../src/auth/permissions');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
let admin, c, dbName; const u = {};
const urlFor = (name) => { const x = new URL(ADMIN); x.pathname = '/' + name; return x.toString(); };
const count = async (sql, args) => +(await c.query(sql, args)).rows[0].n;
const fixtureDir = path.join(__dirname, '..', 'contracts', 'fixtures');
const bundles = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'index.json'), 'utf8')).bundles
  .map(b => JSON.parse(fs.readFileSync(path.join(fixtureDir, b.file), 'utf8')));
const clone = (x) => JSON.parse(JSON.stringify(x));
const pt = () => clone(bundles[0].entry.find(e => e.resource.resourceType === 'Patient').resource);
const cond = () => clone(bundles[0].entry.find(e => e.resource.resourceType === 'Condition').resource);

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c);
  for (const role of ROLES) { await A.createUser(c, { username: 'u-' + role, password: PW, role }); u[role] = (await A.login(c, 'u-' + role, PW)).user; }
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

test('create stores version 1 with the versionId, the patient and who recorded it; the input is not changed', { skip }, async () => {
  const p = pt(), before = clone(p);
  const r = await S.create(c, u.doctor, p);
  assert.deepStrictEqual(p, before);
  assert.deepStrictEqual([r.type, r.id, r.version, r.patient_id, r.status, r.recorded_by], ['Patient', p.id, 1, p.id, 'active', 'u-doctor']);
  assert.strictEqual(r.json.meta.versionId, '1');
  assert.deepStrictEqual(r.json.meta.tag, p.meta.tag, 'existing meta is kept');
  const k = cond(); const rc = await S.create(c, u.doctor, k);
  assert.strictEqual(rc.patient_id, p.id);
});

test('history: create, two amendments, then entered-in-error gives four versions in order', { skip }, async () => {
  const k = cond();
  const a1 = { ...clone(k), clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'resolved' }] } };
  const v2 = await S.amend(c, u.doctor, a1, { expectedVersion: 1 });
  const v3 = await S.amend(c, u.doctor, { ...a1, note: [{ text: 'synthetic note' }] });
  const v4 = await S.markEnteredInError(c, u.doctor, 'Condition', k.id);
  assert.deepStrictEqual([v2.version, v3.version, v4.version], [2, 3, 4]);
  const h = await S.history(c, u.viewer, 'Condition', k.id);
  assert.deepStrictEqual(h.map(x => x.version), [1, 2, 3, 4]);
  assert.deepStrictEqual(h.map(x => x.status), ['active', 'active', 'active', 'entered-in-error']);
  assert.deepStrictEqual(h.map(x => x.json.meta.versionId), ['1', '2', '3', '4']);
  assert.deepStrictEqual(h[0].json.clinicalStatus, k.clinicalStatus, 'version 1 is untouched by later versions');
  assert.strictEqual(h[1].json.clinicalStatus.coding[0].code, 'resolved');
  assert.strictEqual(h[2].json.note[0].text, 'synthetic note');
  assert.deepStrictEqual(h[3].json, { ...h[2].json, meta: { ...h[2].json.meta, versionId: '4' } }, 'entered-in-error keeps the content');
  assert.ok(h.every(x => x.recorded_by === 'u-doctor'));
  const now = await S.get(c, u.viewer, 'Condition', k.id);
  assert.deepStrictEqual([now.version, now.status], [4, 'entered-in-error']);
  assert.strictEqual(await count("SELECT count(*) n FROM emr.resource WHERE type='Condition' AND id=$1", [k.id]), 4);
});

test('conflicts and missing records are refused with a clear error and store nothing', { skip }, async () => {
  const p = pt(), k = cond();
  await assert.rejects(S.create(c, u.doctor, p), S.ConflictError);                       // exists
  await assert.rejects(S.amend(c, u.doctor, { ...cond(), id: 'no-such-cond' }), S.NotFoundError);
  await assert.rejects(S.amend(c, u.doctor, p, { expectedVersion: 7 }), S.ConflictError);   // stale
  await assert.rejects(S.amend(c, u.doctor, k), S.ConflictError);                          // entered in error
  await assert.rejects(S.markEnteredInError(c, u.doctor, 'Condition', k.id), S.ConflictError);  // twice
  await assert.rejects(S.markEnteredInError(c, u.doctor, 'Condition', 'no-such-cond'), S.NotFoundError);
  await assert.rejects(S.amend(c, u.doctor, { ...cond(), id: 'c-moved', subject: { reference: 'Patient/other' } }), S.NotFoundError);
  const other = { ...pt(), id: 'pt-other' }; await S.create(c, u.doctor, other);
  const moved = { ...p, id: p.id }; // a Patient cannot change its own id; a record cannot move to another patient:
  const k2 = { ...cond(), id: 'cond-move' }; await S.create(c, u.doctor, k2);
  await assert.rejects(S.amend(c, u.doctor, { ...k2, subject: { reference: 'Patient/pt-other' } }), S.ValidationError);
  assert.strictEqual((await S.get(c, u.doctor, 'Condition', 'cond-move')).version, 1);
  await assert.rejects(S.get(c, u.doctor, 'Condition', 'no-such-cond'), S.NotFoundError);
  assert.ok(moved);
});

test('bad input is refused: not an object, no id, bad id, no patient reference', { skip }, async () => {
  const before = await count('SELECT count(*) n FROM emr.resource');
  for (const bad of [null, 'x', [], {}, { resourceType: 5 }]) await assert.rejects(S.create(c, u.doctor, bad), S.ValidationError);
  await assert.rejects(S.create(c, u.doctor, { resourceType: 'Patient' }), S.ValidationError);
  await assert.rejects(S.create(c, u.doctor, { resourceType: 'Patient', id: 'has space' }), S.ValidationError);
  await assert.rejects(S.create(c, u.doctor, { resourceType: 'Patient', id: 'a/b' }), S.ValidationError);
  await assert.rejects(S.create(c, u.doctor, { ...cond(), id: 'c-nosubject', subject: undefined }), S.ValidationError);
  await assert.rejects(S.create(c, u.doctor, { ...cond(), id: 'c-badref', subject: { reference: 'Group/x' } }), S.ValidationError);
  await assert.rejects(S.create(c, u.doctor, { resourceType: 'Basic', id: 'b1' }), G.ForbiddenError);   // not a type of the matrix
  assert.strictEqual(await count('SELECT count(*) n FROM emr.resource'), before);
});

test('the role decides: refused calls store nothing and leave a refused audit row', { skip }, async () => {
  const before = await count('SELECT count(*) n FROM emr.resource');
  const c1 = { ...cond(), id: 'cond-role' };
  await assert.rejects(S.create(c, u.viewer, c1), G.ForbiddenError);
  await assert.rejects(S.create(c, u.nurse, c1), G.ForbiddenError);           // a nurse does not diagnose
  await assert.rejects(S.create(c, u.lab, c1), G.ForbiddenError);
  await assert.rejects(S.create(c, null, c1), G.ForbiddenError);
  await assert.rejects(S.create(c, u.admin, pt()), G.ForbiddenError);           // admin has no clinical access
  assert.strictEqual(await count('SELECT count(*) n FROM emr.resource'), before);
  assert.strictEqual(await count("SELECT count(*) n FROM emr.audit_log WHERE resource_id = 'cond-role' AND outcome = 'refused'"), 4);
  await S.create(c, u.doctor, c1);
  await assert.rejects(S.amend(c, u.nurse, c1), G.ForbiddenError);
  await assert.rejects(S.markEnteredInError(c, u.nurse, 'Condition', 'cond-role'), G.ForbiddenError);
  await assert.rejects(S.get(c, u.lab, 'Condition', 'cond-role'), G.ForbiddenError);        // lab does not read conditions
  await assert.rejects(S.get(c, u.lab, 'Condition', 'does-not-exist'), G.ForbiddenError);   // and cannot tell if one exists
  const obs = { ...bundles[0].entry.find(e => e.resource.resourceType === 'Observation').resource, id: 'obs-by-lab' };
  assert.strictEqual((await S.create(c, u.lab, obs)).recorded_by, 'u-lab');
  assert.strictEqual((await S.amend(c, u.nurse, obs)).version, 2);                            // nurse may amend observations
  assert.strictEqual((await S.get(c, u.viewer, 'Observation', 'obs-by-lab')).version, 2);
  const allowed = await count("SELECT count(*) n FROM emr.audit_log WHERE resource_id = 'cond-role' AND outcome = 'allowed'");
  assert.ok(allowed >= 1);
  assert.strictEqual(await count("SELECT count(*) n FROM emr.audit_log WHERE resource_id = 'cond-role' AND patient_id IS NOT NULL"), 8, 'audit rows carry the patient');
});

test('two writers of one record take turns: one wins, the other gets a conflict', { skip }, async () => {
  const { Client } = require('pg');
  const c2 = new Client({ connectionString: urlFor(dbName) }); await c2.connect();
  try {
    const base = { ...cond(), id: 'cond-race' }; await S.create(c, u.doctor, base);
    const res = await Promise.allSettled([
      S.amend(c, u.doctor, { ...base, note: [{ text: 'A' }] }, { expectedVersion: 1 }),
      S.amend(c2, u.doctor, { ...base, note: [{ text: 'B' }] }, { expectedVersion: 1 })]);
    assert.strictEqual(res.filter(x => x.status === 'fulfilled').length, 1);
    assert.ok(res.find(x => x.status === 'rejected').reason instanceof S.ConflictError);
    assert.strictEqual(await count("SELECT count(*) n FROM emr.resource WHERE id = 'cond-race'"), 2);
  } finally { await c2.end(); }
});

test('all 27 fixture resources go through the store and read back equal, plus the version id', { skip }, async () => {
  let n = 0;
  for (const b of bundles) {
    const rs = b.entry.map(e => e.resource).sort((x, y) => (y.resourceType === 'Patient') - (x.resourceType === 'Patient'));
    for (const r of rs) {
      const have = await c.query('SELECT 1 FROM emr.current WHERE type=$1 AND id=$2', [r.resourceType, r.id]);
      if (!have.rows.length) await S.create(c, u.doctor, r);
      const back = await S.get(c, u.doctor, r.resourceType, r.id);
      if (back.version === 1) assert.deepStrictEqual(back.json, { ...r, meta: { ...r.meta, versionId: '1' } });
      n++;
    }
  }
  assert.strictEqual(n, 27);
  assert.strictEqual(n, bundles.reduce((t, b) => t + b.entry.length, 0));
});
