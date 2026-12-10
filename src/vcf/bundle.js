'use strict';
// S5.06a (E5.1): the request body for VCF's /suggest and /prefill (contracts/integration.md section 2).
// buildPatientBundle(client, user, patientId) -> a `collection` Bundle with that one patient's COMPLETE current records of the four types
// VCF reads: Patient, Condition, Observation, QuestionnaireResponse. Ids are the EMR's own (not the feed pseudonym).
//   - Every type is checked with guard.authorize first (one audit row each). If any is refused nothing is read and nothing is returned:
//     a half Bundle would make VCF judge on partial context.
//   - Only the latest version of each record; records entered in error are left out.
//   - A patient that does not exist or was entered in error is NotFoundError (after the permission check, so existence is not revealed).
//   - Stable order: the Patient, then Conditions, Observations, QuestionnaireResponses, each by id.
// This module builds the body only. Sending it, the size limit and the "unavailable" rule are S5.06b. PROTOTYPE. Synthetic data only. Not for clinical use.
const { authorize } = require('../auth/guard');
const { ValidationError, NotFoundError } = require('../store/resources');

const TYPES = Object.freeze(['Patient', 'Condition', 'Observation', 'QuestionnaireResponse']);
const ID = /^[A-Za-z0-9.-]{1,64}$/;                 // the same FHIR id shape the store enforces

// S5.07b: the permission and patient check on its own (no records read), so a route that sends no Bundle (extract) has the same roles,
// the same audit rows and the same 404 as suggest and prefill.
async function assertPatientAccess(client, user, patientId, types = TYPES) {
  if (typeof patientId !== 'string' || !ID.test(patientId)) throw new ValidationError('patient id must be 1 to 64 letters, digits, "-" or "."');
  for (const type of types) await authorize(client, user, 'read', type, { patientId });
  const p = await client.query("SELECT status FROM emr.current WHERE type = 'Patient' AND id = $1", [patientId]);
  if (!p.rows.length || p.rows[0].status === 'entered-in-error') throw new NotFoundError(`Patient/${patientId} does not exist`);
}

// S6.12b: a caller that needs more record types (VCC also reads medicines) names them; every one of them is permission checked.
async function buildPatientBundle(client, user, patientId, types = TYPES) {
  await assertPatientAccess(client, user, patientId, types);
  const r = await client.query(
    `SELECT r.type, r.id, r.json
       FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
      WHERE r.patient_id = $1 AND r.type = ANY($2) AND r.status <> 'entered-in-error'`, [patientId, types]);
  const rank = (t) => types.indexOf(t);
  r.rows.sort((a, b) => rank(a.type) - rank(b.type) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { resourceType: 'Bundle', type: 'collection', entry: r.rows.map((x) => ({ resource: x.json })) };
}

module.exports = { buildPatientBundle, assertPatientAccess, TYPES };
