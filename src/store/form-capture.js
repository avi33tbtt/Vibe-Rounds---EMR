'use strict';
// S5.07c (E5.2): which VCF form a stored QuestionnaireResponse came from (table emr.form_capture, migration 0008, append only).
//   record(client, { patientId, responseId, formId, formVersion, savedBy }) -> row
//     needs a stored, not entered-in-error QuestionnaireResponse of that patient; its current version is recorded.
//     checksum is computed here from the stored response, never taken from the caller.
//   forPatient(client, patientId) -> [row] (oldest first)
//   checksumOf(json) -> sha256 hex of the JSON with object keys sorted (jsonb does not keep key order)
// No permission check here (the route does it). record is one INSERT and opens no transaction, so a caller may include it in its own.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const crypto = require('node:crypto');
const { ValidationError, ConflictError } = require('./resources');

const COLS = 'response_id, response_version, patient_id, form_id, form_version, checksum, saved_by, saved_at';
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const FORM_ID = /^[A-Za-z0-9._-]{1,64}$/;

const shape = (r) => ({
  responseId: r.response_id, responseVersion: r.response_version, patientId: r.patient_id, formId: r.form_id,
  formVersion: r.form_version, checksum: r.checksum, savedBy: r.saved_by, savedAt: r.saved_at,
});
const sorted = (v) => (Array.isArray(v) ? v.map(sorted)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const checksumOf = (json) => crypto.createHash('sha256').update(JSON.stringify(sorted(json))).digest('hex');

function need(ok, message) { if (!ok) throw new ValidationError(message); }

async function record(client, { patientId, responseId, formId, formVersion, savedBy } = {}) {
  need(typeof patientId === 'string' && ID.test(patientId), 'patientId must be a FHIR id');
  need(typeof responseId === 'string' && ID.test(responseId), 'responseId must be a FHIR id');
  need(typeof formId === 'string' && FORM_ID.test(formId), 'formId must be 1 to 64 letters, digits, ".", "_" or "-"');
  need(Number.isInteger(formVersion) && formVersion >= 1, 'formVersion must be a whole number from 1');
  need(typeof savedBy === 'string' && savedBy.trim() !== '', 'savedBy is required');
  const found = (await client.query(
    `SELECT r.version, r.patient_id, r.status, r.json FROM emr.current c
     JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
     WHERE c.type = 'QuestionnaireResponse' AND c.id = $1`, [responseId])).rows[0];
  // One message for "no such response" and "another patient's", so nothing is revealed about other patients.
  need(found && found.patient_id === patientId, `Patient/${patientId} has no stored QuestionnaireResponse/${responseId}`);
  need(found.status !== 'entered-in-error', `QuestionnaireResponse/${responseId} was entered in error`);
  try {
    const r = await client.query(
      `INSERT INTO emr.form_capture (response_id, response_version, patient_id, form_id, form_version, checksum, saved_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${COLS}`,
      [responseId, found.version, patientId, formId, formVersion, checksumOf(found.json), savedBy]);
    return shape(r.rows[0]);
  } catch (e) {
    if (e.code === '23505') throw new ConflictError(`QuestionnaireResponse/${responseId} version ${found.version} is already recorded`);
    throw e;
  }
}

async function forPatient(client, patientId) {
  need(typeof patientId === 'string' && ID.test(patientId), 'patientId must be a FHIR id');
  const r = await client.query(`SELECT ${COLS} FROM emr.form_capture WHERE patient_id = $1 ORDER BY saved_at, response_id, response_version`, [patientId]);
  return r.rows.map(shape);
}

module.exports = { record, forPatient, checksumOf };
