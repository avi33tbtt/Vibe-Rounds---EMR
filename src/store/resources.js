'use strict';
// S2.03a (E1.3): the versioned resource store. create, amend (a new version), mark entered-in-error, get, history.
// Every call goes through guard.authorize first (permission + audit row), then writes inside one transaction.
// Nothing is ever updated or deleted: a change is a new row in emr.resource (S2.01 triggers enforce that).
// A resource's content is checked by validate.js and the patient must exist (S2.03b); coding-system rules (S2.05) are checked by coding.js in the same step.
// Call these on a connection that is not already inside a transaction (see guard.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const { authorize } = require('../auth/guard');
const { validate } = require('./validate');
const { validateResourceCodings } = require('./coding');

class ValidationError extends Error { constructor(m, problems) { super(m); this.name = 'ValidationError'; this.code = 'INVALID'; this.problems = problems || [m]; } }
class NotFoundError extends Error { constructor(m) { super(m); this.name = 'NotFoundError'; this.code = 'NOT_FOUND'; } }
class ConflictError extends Error { constructor(m) { super(m); this.name = 'ConflictError'; this.code = 'CONFLICT'; } }

const ID = /^[A-Za-z0-9.-]{1,64}$/;                 // FHIR id
const NO_PATIENT = new Set(['Practitioner', 'Organization']);
const ref = (v) => { const m = /^Patient\/([A-Za-z0-9.-]{1,64})$/.exec((v && v.reference) || ''); return m ? m[1] : null; };

// Which patient a record belongs to: the Patient itself, else subject, patient, or (Provenance) the first target.
function patientIdOf(r) {
  if (r.resourceType === 'Patient') return r.id;
  if (NO_PATIENT.has(r.resourceType)) return null;
  return ref(r.subject) || ref(r.patient) || (r.resourceType === 'Provenance' && Array.isArray(r.target) ? ref(r.target[0]) : null);
}

function plain(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.resourceType !== 'string') throw new ValidationError('a resource must be an object with a resourceType');
}
function shape(r) {
  if (typeof r.id !== 'string' || !ID.test(r.id)) throw new ValidationError('resource id must be 1 to 64 letters, digits, "-" or "."');
  const pid = patientIdOf(r);
  if (!NO_PATIENT.has(r.resourceType) && !pid) throw new ValidationError(r.resourceType + ' must refer to its patient (subject or patient as "Patient/<id>")');
  const problems = validate(r).concat(validateResourceCodings(r).problems.map(p => p.message));
  if (problems.length) throw new ValidationError(problems.join('; '), problems);
  return pid;
}

// A record needs an existing Patient that was not entered in error.
async function patientMustExist(client, type, pid) {
  if (type === 'Patient' || NO_PATIENT.has(type)) return;
  const r = await client.query("SELECT status FROM emr.current WHERE type = 'Patient' AND id = $1", [pid]);
  if (!r.rows.length) throw new ValidationError(`Patient/${pid} does not exist`);
  if (r.rows[0].status === 'entered-in-error') throw new ValidationError(`Patient/${pid} was entered in error; no record can be added to it`);
}
const stamp = (r, version) => ({ ...r, meta: { ...(r.meta || {}), versionId: String(version) } });

async function current(client, type, id) {
  const r = await client.query(
    `SELECT r.type, r.id, r.version, r.patient_id, r.status, r.json, r.recorded_at, r.recorded_by
     FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version) WHERE c.type = $1 AND c.id = $2`, [type, id]);
  return r.rows[0] || null;
}

// One insert in its own transaction. A lost race on the version (the trigger refuses it) becomes a ConflictError.
async function insert(client, user, type, id, version, patientId, status, json) {
  try {
    await client.query('BEGIN');
    const r = await client.query(
      `INSERT INTO emr.resource (type, id, version, patient_id, status, json, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING type, id, version, patient_id, status, json, recorded_at, recorded_by`,
      [type, id, version, patientId, status, JSON.stringify(json), user.username]);
    await client.query('COMMIT');
    return r.rows[0];
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23514' && /version must be/.test(e.message)) throw new ConflictError(`${type}/${id} was changed by someone else; read it again`);
    throw e;
  }
}

async function create(client, user, resource) {
  plain(resource);
  const type = resource.resourceType;
  await authorize(client, user, 'create', type, { id: typeof resource.id === 'string' ? resource.id : undefined, patientId: patientIdOf(resource) });
  const pid = shape(resource);
  await patientMustExist(client, type, pid);
  if (await current(client, type, resource.id)) throw new ConflictError(`${type}/${resource.id} already exists; amend it instead`);
  return insert(client, user, type, resource.id, 1, pid, 'active', stamp(resource, 1));
}

// A new version of an existing resource. `expectedVersion` (optional) guards against overwriting someone else's change.
async function amend(client, user, resource, { expectedVersion } = {}) {
  plain(resource);
  const type = resource.resourceType, cur = typeof resource.id === 'string' ? await current(client, type, resource.id) : null;
  await authorize(client, user, 'amend', type, { id: typeof resource.id === 'string' ? resource.id : undefined, patientId: cur ? cur.patient_id : patientIdOf(resource) });
  const pid = shape(resource);
  if (!cur) throw new NotFoundError(`${type}/${resource.id} does not exist`);
  if (cur.status === 'entered-in-error') throw new ConflictError(`${type}/${resource.id} was entered in error and cannot be amended; create a new record`);
  if (expectedVersion !== undefined && expectedVersion !== cur.version) throw new ConflictError(`${type}/${resource.id} is at version ${cur.version}, not ${expectedVersion}`);
  if (pid !== cur.patient_id) throw new ValidationError('a record cannot be moved to another patient; mark it entered in error and create a new one');
  return insert(client, user, type, resource.id, cur.version + 1, pid, 'active', stamp(resource, cur.version + 1));
}

// A mistake is a new version with the record status entered-in-error. The resource content is kept as it was.
async function markEnteredInError(client, user, type, id, { expectedVersion } = {}) {
  const cur = typeof type === 'string' && typeof id === 'string' ? await current(client, type, id) : null;
  await authorize(client, user, 'mark_error', type, { id, patientId: cur ? cur.patient_id : undefined });
  if (!cur) throw new NotFoundError(`${type}/${id} does not exist`);
  if (cur.status === 'entered-in-error') throw new ConflictError(`${type}/${id} is already entered in error`);
  if (expectedVersion !== undefined && expectedVersion !== cur.version) throw new ConflictError(`${type}/${id} is at version ${cur.version}, not ${expectedVersion}`);
  return insert(client, user, type, id, cur.version + 1, cur.patient_id, 'entered-in-error', stamp(cur.json, cur.version + 1));
}

async function get(client, user, type, id) {
  const cur = typeof type === 'string' && typeof id === 'string' ? await current(client, type, id) : null;
  await authorize(client, user, 'read', type, { id, patientId: cur ? cur.patient_id : undefined });   // refused before "not found", so existence is not revealed
  if (!cur) throw new NotFoundError(`${type}/${id} does not exist`);
  return cur;
}

// Every version, oldest first.
async function history(client, user, type, id) {
  await get(client, user, type, id);
  return (await client.query(
    'SELECT type, id, version, patient_id, status, json, recorded_at, recorded_by FROM emr.resource WHERE type = $1 AND id = $2 ORDER BY version', [type, id])).rows;
}

module.exports = { create, amend, markEnteredInError, get, history, patientIdOf, ValidationError, NotFoundError, ConflictError };
