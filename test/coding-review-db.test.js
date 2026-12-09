'use strict';
// S4.07e1: decisions on the Needs coding queue (src/store/coding-review.js, migration 0007). Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const R = require('../src/store/coding-review');
const { findQueue } = require('../src/server/coding-queue');
const rules = require('../contracts/coding-rules.json');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const SN = rules.systems.snomed.uri, RX = rules.systems.rxnorm.uri, LO = rules.systems.loinc.uri;
const fx = require('../contracts/fixtures/pt-dm2htn-c.json').entry.map((e) => e.resource);
const patient = fx.find((r) => r.resourceType === 'Patient'), allergy = fx.find((r) => r.resourceType === 'AllergyIntolerance');
const urlFor = (name) => { const u = new URL(ADMIN); u.pathname = '/' + name; return u.toString(); };
const known = (code) => require('../src/terminology').lookup(SN, code);
let admin, c, c2, dbName, doctor;
const rowCount = async () => +(await c.query('SELECT count(*) n FROM emr.coding_review')).rows[0].n;
const resCount = async () => +(await c.query('SELECT count(*) n FROM emr.resource')).rows[0].n;

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  c2 = new Client({ connectionString: urlFor(dbName) }); await c2.connect();
  await migrate(c);
  await A.createUser(c, { username: 'doctor', password: 'correct horse battery', role: 'doctor' });
  doctor = (await A.login(c, 'doctor', 'correct horse battery')).user;
  await S.create(c, doctor, patient);
});
test.after(async () => { if (skip) return; await c.end(); await c2.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const mk = (id, manifestation) => S.create(c, doctor, { ...allergy, id, reaction: [{ manifestation: manifestation || [{ text: 'rash' }] }] });
const el = (id, extra) => ({ type: 'AllergyIntolerance', id, path: 'reaction[0].manifestation[0]', resourceVersion: 1, ...extra });
const dec = (id, action, extra) => R.decide(c, { action, ...el(id), expectedVersion: 0, decidedBy: 'Dr Rai', ...extra });
const bad = (p, name = 'ValidationError', msg) => assert.rejects(p, (e) => e.name === name, msg);

test('the systems an element may take come from the rules, not from the caller', () => {
  const sys = (r, path) => R.allowedSystems(r, path);
  assert.deepStrictEqual(sys({ resourceType: 'AllergyIntolerance', code: { text: 'x' } }, 'code'), [SN, RX], 'an allergy substance may be RxNorm or SNOMED CT');
  assert.deepStrictEqual(sys({ resourceType: 'AllergyIntolerance', reaction: [{ manifestation: [{ text: 'x' }] }] }, 'reaction[0].manifestation[0]'), [SN]);
  assert.deepStrictEqual(sys({ resourceType: 'Observation', category: [{ coding: [{ code: 'laboratory' }] }], code: { text: 'x' } }, 'code'), [LO]);
  assert.deepStrictEqual(sys({ resourceType: 'Observation', code: { text: 'x' } }, 'code'), [SN], 'a finding is SNOMED CT');
  assert.deepStrictEqual(sys({ resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'x' } }, 'medicationCodeableConcept'), [RX]);
  assert.deepStrictEqual(sys({ resourceType: 'Condition', code: { text: 'x' } }, 'nothing'), [], 'a path that is not a coded place');
});

test('propose: a code the catalog knows is stored with display and release written by the server; every refusal stores nothing', { skip }, async () => {
  await mk('a1');
  const before = [await rowCount(), await resCount()];
  const ok = { code: '271807003' };
  for (const [what, b] of [
    ['no reviewer', { ...ok, decidedBy: undefined }], ['empty reviewer', { ...ok, decidedBy: ' ' }], ['one letter', { ...ok, decidedBy: 'x' }], ['control char', { ...ok, decidedBy: 'Dr\u0000A' }], ['number', { ...ok, decidedBy: 5 }],
    ['no code', {}], ['empty code', { code: '' }], ['number code', { code: 12 }], ['unknown code', { code: 'not-a-code' }], ['display sent', { ...ok, display: 'Made up' }],
    ['state sent', { ...ok, state: 'approved' }], ['wrong system', { ...ok, system: LO }], ['RxNorm for a manifestation', { ...ok, system: RX }], ['ICD', { ...ok, system: 'http://hl7.org/fhir/sid/icd-10' }],
    ['a real LOINC code for a manifestation', { code: '8310-5', system: LO }], ['a real RxNorm code for a manifestation', { code: '6809', system: RX }], ['system not text', { ...ok, system: 5 }], ['bad action', { ...ok, action: 'approved' }], ['no expectedVersion', { ...ok, expectedVersion: undefined }], ['negative expectedVersion', { ...ok, expectedVersion: -1 }],
    ['float expectedVersion', { ...ok, expectedVersion: 0.5 }], ['no resourceVersion', { ...ok, resourceVersion: undefined }], ['bad path', { ...ok, path: 'reaction[0] .x' }], ['bad type', { ...ok, type: 'Allergy Intolerance' }],
  ]) await bad(dec('a1', 'propose', b), 'ValidationError', what);
  await bad(R.decide(c, null), 'ValidationError', 'not an object');
  assert.deepStrictEqual([await rowCount(), await resCount()], before, 'a refusal stores nothing');
  const d = await dec('a1', 'propose', { ...ok, decidedBy: '  Dr   Rai ' });
  const k = known('271807003');
  assert.deepStrictEqual([d.version, d.state, d.system, d.code, d.display, d.terminology, d.decidedBy, d.resourceVersion], [1, 'proposed', SN, '271807003', k.display, k.version, 'Dr Rai', 1]);
  assert.ok(d.decidedAt instanceof Date);
  assert.deepStrictEqual(await R.get(c, el('a1')), d);
  assert.strictEqual(await R.get(c, el('nothing-here')), null);
  assert.strictEqual((await resCount()), before[1], 'the resource itself is not changed');
});

test('approve: only from proposed, sends no code, looks the proposed code up again', { skip }, async () => {
  await mk('b1');
  await bad(dec('b1', 'approve'), 'ConflictError', 'no proposal yet');
  await dec('b1', 'propose', { code: '271807003' });
  for (const b of [{ code: '271807003' }, { system: SN }, { decidedBy: undefined }, { decidedBy: 'x' }, { display: 'Made up' }])
    await bad(dec('b1', 'approve', { expectedVersion: 1, ...b }), 'ValidationError', JSON.stringify(b));
  await bad(R.decide(c, { action: 'approve', ...el('b1'), expectedVersion: 1, decidedBy: 'Dr Rai' }, { catalogFor: async () => ({ lookup: async () => null }) }), 'ValidationError', 'a code the catalog no longer knows is not approved');
  assert.strictEqual((await R.get(c, el('b1'))).state, 'proposed', 'refusals changed nothing');
  const catalogFor = async () => ({ lookup: async (code) => ({ code, display: 'Display of this release', version: 'rel-2' }) });
  const a = await R.decide(c, { action: 'approve', ...el('b1'), expectedVersion: 1, decidedBy: ' Dr  Sen' }, { catalogFor });
  assert.deepStrictEqual([a.version, a.state, a.system, a.code, a.display, a.terminology, a.decidedBy], [2, 'approved', SN, '271807003', 'Display of this release', 'rel-2', 'Dr Sen']);
  await bad(dec('b1', 'approve', { expectedVersion: 2 }), 'ConflictError', 'approving twice');
  await bad(dec('b1', 'propose', { expectedVersion: 2, code: '386661006' }), 'ConflictError', 'propose over an approved code');
});

test('edit: needs a different code the catalog knows; from proposed, approved or edited, never from nothing', { skip }, async () => {
  await mk('c1');
  await bad(dec('c1', 'edit', { code: '271807003' }), 'ConflictError', 'nothing to edit');
  await dec('c1', 'propose', { code: '271807003' });
  await bad(dec('c1', 'edit', { expectedVersion: 1, code: '271807003' }), 'ValidationError', 'same code');
  await bad(dec('c1', 'edit', { expectedVersion: 1, code: '999999999' }), 'ValidationError', 'unknown code');
  await bad(dec('c1', 'edit', { expectedVersion: 1 }), 'ValidationError', 'no code');
  await bad(dec('c1', 'edit', { expectedVersion: 1, code: '386661006', decidedBy: '' }), 'ValidationError', 'no reviewer');
  const e1 = await dec('c1', 'edit', { expectedVersion: 1, code: '386661006' });
  assert.deepStrictEqual([e1.version, e1.state, e1.code, e1.display], [2, 'edited', '386661006', known('386661006').display]);
  await dec('c1', 'approve', { expectedVersion: 2 }).then(() => assert.fail('an edited code is already decided'), (e) => assert.strictEqual(e.name, 'ConflictError'));
  const e2 = await dec('c1', 'edit', { expectedVersion: 2, code: '38341003' });
  assert.deepStrictEqual([e2.version, e2.state, e2.code], [3, 'edited', '38341003']);
  assert.deepStrictEqual((await R.history(c, el('c1'))).map((h) => [h.version, h.state, h.code]), [[1, 'proposed', '271807003'], [2, 'edited', '386661006'], [3, 'edited', '38341003']], 'the old versions stay');
});

test('reject: keeps no code, from nothing, proposed, approved or edited; once; a new proposal may follow', { skip }, async () => {
  await mk('d1'); await mk('d2'); await mk('d3');
  const r0 = await dec('d1', 'reject');
  assert.deepStrictEqual([r0.version, r0.state, r0.system, r0.code, r0.display, r0.terminology, r0.decidedBy], [1, 'rejected', null, null, null, null, 'Dr Rai']);
  await bad(dec('d1', 'reject', { expectedVersion: 1 }), 'ConflictError', 'rejected twice');
  for (const b of [{ code: '271807003' }, { system: SN }, { decidedBy: '' }]) await bad(dec('d2', 'reject', b), 'ValidationError', JSON.stringify(b));
  await dec('d2', 'propose', { code: '271807003' }); await dec('d2', 'approve', { expectedVersion: 1 });
  assert.strictEqual((await dec('d2', 'reject', { expectedVersion: 2 })).state, 'rejected', 'an approved code can still be rejected');
  const p = await dec('d1', 'propose', { expectedVersion: 1, code: '271807003' });
  assert.deepStrictEqual([p.version, p.state], [2, 'proposed'], 'a rejected element can be proposed again');
  await dec('d3', 'propose', { code: '271807003' });
  assert.strictEqual((await dec('d3', 'reject', { expectedVersion: 1 })).state, 'rejected');
});

test('conflicts: a stale decision version, a stale resource version, and two writers at once', { skip }, async () => {
  await mk('e1');
  await dec('e1', 'propose', { code: '271807003' });
  await bad(dec('e1', 'edit', { expectedVersion: 0, code: '386661006' }), 'ConflictError', 'stale decision version');
  await bad(dec('e1', 'edit', { expectedVersion: 5, code: '386661006' }), 'ConflictError', 'decision version from the future');
  await S.amend(c, doctor, { ...allergy, id: 'e1', reaction: [{ manifestation: [{ text: 'a different rash' }] }] });
  await bad(dec('e1', 'edit', { expectedVersion: 1, code: '386661006' }), 'ConflictError', 'the resource is at version 2');
  assert.strictEqual(await R.get(c, el('e1', { resourceVersion: 2 })), null, 'the new version starts with no decision');
  const v2 = await R.decide(c, { action: 'propose', ...el('e1', { resourceVersion: 2 }), expectedVersion: 0, decidedBy: 'Dr Rai', code: '386661006' });
  assert.deepStrictEqual([v2.resourceVersion, v2.version, v2.code], [2, 1, '386661006']);
  assert.deepStrictEqual((await R.history(c, el('e1'))).map((h) => [h.resourceVersion, h.code]), [[1, '271807003']], 'the decision about the old words is kept');
  await mk('e2');
  const go = (cl, code) => R.decide(cl, { action: 'propose', ...el('e2'), expectedVersion: 0, decidedBy: 'Dr Rai', code });
  const both = await Promise.allSettled([go(c, '271807003'), go(c2, '386661006')]);
  assert.deepStrictEqual(both.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assert.strictEqual(both.find((x) => x.status === 'rejected').reason.name, 'ConflictError');
  assert.strictEqual((await R.history(c, el('e2'))).length, 1);
});

test('only an element that is in the queue now can be decided', { skip }, async () => {
  await mk('f1', [{ coding: [{ system: SN, code: '271807003', display: 'Skin rash' }], text: 'rash' }, { text: 'itch' }]);
  await bad(dec('f1', 'propose', { code: '271807003' }), 'NotFoundError', 'a coded element is not queued');
  const q = await dec('f1', 'propose', { path: 'reaction[0].manifestation[1]', code: '271807003' });
  assert.strictEqual(q.path, 'reaction[0].manifestation[1]');
  for (const path of ['reaction[0].manifestation[7]', 'code', 'reaction[3]', 'id']) await bad(dec('f1', 'propose', { path, code: '271807003' }), 'NotFoundError', path);
  await bad(dec('no-such-id', 'propose', { code: '271807003' }), 'NotFoundError', 'unknown resource');
  await bad(dec('f1', 'propose', { type: 'Condition', code: '271807003' }), 'NotFoundError', 'wrong type');
  await mk('f2'); await S.markEnteredInError(c, doctor, 'AllergyIntolerance', 'f2');
  await bad(dec('f2', 'propose', { code: '271807003' }), 'NotFoundError', 'a retired resource');
  const queued = (await findQueue(c)).map((i) => i.key);
  assert.ok(queued.includes('AllergyIntolerance/f1#reaction[0].manifestation[1]'), 'the queue read still lists it (decisions are joined in S4.07e2)');
});

test('an element that allows two systems needs the caller to choose; nothing is guessed', { skip }, async () => {
  // an allergy whose substance is text only cannot be made through the store (a code is required), so it is an old record written straight to the table
  await c.query(`INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by) VALUES ('AllergyIntolerance', 'legacy-allergy', 1, $1, 'active', $2, 'legacy')`,
    [patient.id, JSON.stringify({ resourceType: 'AllergyIntolerance', id: 'legacy-allergy', patient: { reference: 'Patient/' + patient.id }, code: { text: 'penicillin' } })]);
  const e = { type: 'AllergyIntolerance', id: 'legacy-allergy', path: 'code', resourceVersion: 1, expectedVersion: 0, decidedBy: 'Dr Rai' };
  await bad(R.decide(c, { action: 'propose', ...e, code: '7980' }), 'ValidationError', 'no system chosen');
  await bad(R.decide(c, { action: 'propose', ...e, code: '271807003' }), 'ValidationError', 'no system chosen, even though SNOMED CT knows this code');
  assert.strictEqual(await R.get(c, e), null, 'nothing was stored by a guess');
  await bad(R.decide(c, { action: 'propose', ...e, code: '7980', system: LO }), 'ValidationError', 'LOINC is not allowed for a substance');
  await bad(R.decide(c, { action: 'propose', ...e, code: '271807003', system: RX }), 'ValidationError', 'a SNOMED CT code is not an RxNorm code');
  const d = await R.decide(c, { action: 'propose', ...e, code: '7980', system: RX });
  assert.deepStrictEqual([d.system, d.code, d.display], [RX, '7980', require('../src/terminology').lookup(RX, '7980').display]);
  const ed = await R.decide(c, { action: 'edit', ...e, expectedVersion: 1, code: '271807003', system: SN });
  assert.deepStrictEqual([ed.system, ed.code], [SN, '271807003'], 'an edit may move to the other allowed system');
  await bad(R.decide(c, { action: 'approve', ...e, expectedVersion: 2 }), 'ConflictError', 'an edited code is already decided');
  await c.query(`INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by) VALUES ('AllergyIntolerance', 'legacy-allergy-2', 1, $1, 'active', $2, 'legacy')`,
    [patient.id, JSON.stringify({ resourceType: 'AllergyIntolerance', id: 'legacy-allergy-2', patient: { reference: 'Patient/' + patient.id }, code: { text: 'penicillin' } })]);
  const e2 = { ...e, id: 'legacy-allergy-2' };
  await R.decide(c, { action: 'propose', ...e2, code: '7980', system: RX });
  const ap = await R.decide(c, { action: 'approve', ...e2, expectedVersion: 1 });
  assert.deepStrictEqual([ap.state, ap.system, ap.code], ['approved', RX, '7980'], 'approve keeps the system of the proposed code');
});

test('the table is append only and refuses ICD, a rejected row with a code, and a code with no display, even by raw SQL', { skip }, async () => {
  await mk('g1'); await dec('g1', 'propose', { code: '271807003' });
  const n = await rowCount();
  for (const sql of ['UPDATE emr.coding_review SET code = $$1$$', 'DELETE FROM emr.coding_review', 'TRUNCATE emr.coding_review'])
    await assert.rejects(c.query(sql), (e) => e.code === '23001' || /append|refus|not allowed/i.test(e.message), sql);
  assert.strictEqual(await rowCount(), n);
  const ins = (state, system, code, display, term, by = 'Dr Rai') => c.query(
    `INSERT INTO emr.coding_review (resource_type, resource_id, path, resource_version, version, state, system, code, display, terminology, decided_by)
     VALUES ('Condition', 'raw', 'code', 1, 1, $1, $2, $3, $4, $5, $6)`, [state, system, code, display, term, by]);
  for (const [what, args] of [['ICD', ['proposed', 'http://hl7.org/fhir/sid/icd-10', 'E11', 'Diabetes', 'x']], ['rejected with a code', ['rejected', SN, '1', 'x', 'y']], ['proposed with no display', ['proposed', SN, '1', null, 'y']],
    ['approved with no code', ['approved', SN, null, 'x', 'y']], ['unknown state', ['guessed', SN, '1', 'x', 'y']], ['no reviewer', ['proposed', SN, '1', 'x', 'y', null]], ['one letter reviewer', ['proposed', SN, '1', 'x', 'y', 'x']]])
    await assert.rejects(ins(...args), (e) => e.code === '23514' || e.code === '23502', what);
  await ins('proposed', SN, '1', 'x', 'y');
});
