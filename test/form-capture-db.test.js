'use strict';
// S5.07c: the form capture store (src/store/form-capture.js, migration 0008). Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { makeFixtureStore, skipReason } = require('./helpers/fixture-store');
const S = require('../src/store/resources');
const F = require('../src/store/form-capture');

const skip = skipReason() || false;
let db, c, doctor;
const A = 'pt-fever-d', B = 'pt-dm2-a';
const response = (id, patient) => ({
  resourceType: 'QuestionnaireResponse', id, status: 'completed', subject: { reference: 'Patient/' + patient },
  authored: '2026-12-09T10:00:00+05:45', item: [{ linkId: 'temp', answer: [{ valueDecimal: 38.6 }] }],
});
const input = (extra) => ({ patientId: A, responseId: 'qr-1', formId: 'body-temperature', formVersion: 1, savedBy: 'u-doctor', ...extra });
const count = async () => +(await c.query('SELECT count(*) n FROM emr.form_capture')).rows[0].n;

test.before(async () => {
  if (skip) return;
  db = await makeFixtureStore(); c = db.client; doctor = db.users.doctor;
  await S.create(c, doctor, response('qr-1', A));
});
test.after(async () => { if (db) await db.close(); });

test('a capture needs a stored response of that patient', { skip }, async () => {
  await assert.rejects(F.record(c, input({ responseId: 'qr-missing' })), { name: 'ValidationError' });
  await assert.rejects(F.record(c, input({ patientId: B })), { name: 'ValidationError' });
  for (const bad of [{ formId: 'a b' }, { formVersion: 0 }, { formVersion: '1' }, { savedBy: ' ' }]) {
    await assert.rejects(F.record(c, input(bad)), { name: 'ValidationError' }, JSON.stringify(bad));
  }
  assert.strictEqual(await count(), 0);
});

test('the capture holds the checksum of the stored response', { skip }, async () => {
  const row = await F.record(c, input({ checksum: 'f'.repeat(64) }));
  const stored = await S.get(c, doctor, 'QuestionnaireResponse', 'qr-1');
  assert.strictEqual(row.checksum, F.checksumOf(stored.json), 'from the store, not from the caller');
  assert.notStrictEqual(row.checksum, F.checksumOf(response('qr-1', A)), 'the stored one carries meta.versionId');
  assert.deepStrictEqual([row.responseVersion, row.formId, row.formVersion, row.savedBy], [1, 'body-temperature', 1, 'u-doctor']);
  assert.deepStrictEqual(await F.forPatient(c, A), [row]);
  assert.deepStrictEqual(await F.forPatient(c, B), []);
  await assert.rejects(F.record(c, input()), { name: 'ConflictError' });
});

test('a response entered in error is not captured', { skip }, async () => {
  await S.create(c, doctor, response('qr-2', A));
  await S.markEnteredInError(c, doctor, 'QuestionnaireResponse', 'qr-2');
  await assert.rejects(F.record(c, input({ responseId: 'qr-2' })), { name: 'ValidationError' });
  assert.strictEqual(await count(), 1);
});

test('the table is append only', { skip }, async () => {
  for (const sql of ['UPDATE emr.form_capture SET form_version = 2', 'DELETE FROM emr.form_capture', 'TRUNCATE emr.form_capture']) {
    await assert.rejects(c.query(sql), /append only/, sql);
  }
  assert.strictEqual(await count(), 1);
});
