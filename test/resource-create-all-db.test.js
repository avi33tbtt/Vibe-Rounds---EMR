'use strict';
// S5.07d1: createAll in src/store/resources.js writes all or nothing. Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { makeFixtureStore, skipReason } = require('./helpers/fixture-store');
const S = require('../src/store/resources');
const F = require('../src/store/form-capture');

const skip = skipReason() || false;
let db, c;
const P = 'pt-fever-d';
const qr = (id) => ({ resourceType: 'QuestionnaireResponse', id, status: 'completed', subject: { reference: 'Patient/' + P } });
const capture = (id, formId = 'body-temperature') => (client) =>
  F.record(client, { patientId: P, responseId: id, formId, formVersion: 1, savedBy: 'u-doctor' });
const count = async (t) => +(await c.query(`SELECT count(*) n FROM ${t}`)).rows[0].n;
const totals = async () => [await count('emr.resource'), await count('emr.form_capture'), await count('emr.outbox')];

test.before(async () => { if (skip) return; db = await makeFixtureStore(); c = db.client; });
test.after(async () => { if (db) await db.close(); });

test('records and the extra step are written together', { skip }, async () => {
  const rows = await S.createAll(c, db.users.doctor, [qr('qr-a'), qr('qr-b')], { also: capture('qr-a') });
  assert.deepStrictEqual(rows.map((r) => [r.id, r.version, r.json.meta.versionId]), [['qr-a', 1, '1'], ['qr-b', 1, '1']]);
  assert.strictEqual((await F.forPatient(c, P)).length, 1);
});

test('any failure leaves nothing behind', { skip }, async () => {
  const before = await totals();
  const run = (list, opts) => S.createAll(c, db.users.doctor, list, opts);
  await assert.rejects(run([qr('qr-1'), { ...qr('qr-2'), status: 'nonsense' }]), { name: 'ValidationError' });
  await assert.rejects(run([qr('qr-1'), qr('qr-a')]), { name: 'ConflictError' });
  await assert.rejects(run([qr('qr-1'), qr('qr-1')]), { name: 'ConflictError' });
  await assert.rejects(run([qr('qr-1'), { ...qr('qr-2'), subject: { reference: 'Patient/none' } }]), { name: 'ValidationError' });
  await assert.rejects(run([qr('qr-1')], { also: capture('qr-1', 'bad id') }), { name: 'ValidationError' });
  assert.deepStrictEqual(await totals(), before);
});

test('a refused role writes nothing and the refusal stays in the audit log', { skip }, async () => {
  const before = await totals();
  const refused = async () => +(await c.query("SELECT count(*) n FROM emr.audit_log WHERE outcome = 'refused'")).rows[0].n;
  const n = await refused();
  await assert.rejects(S.createAll(c, db.users.viewer, [qr('qr-9')]), { name: 'ForbiddenError' });
  assert.deepStrictEqual(await totals(), before);
  assert.strictEqual(await refused(), n + 1);
});
