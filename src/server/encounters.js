'use strict';
// S4.04a (E4.4): encounters (visits and admissions). PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/patients/:id/encounters                             current encounters (not entered in error), newest first
//   POST /api/patients/:id/encounters                             { class: 'AMB'|'EMER'|'IMP', start? }  starts an in-progress encounter
//   POST /api/patients/:id/encounters/:encId/status               { status: 'finished'|'cancelled', end?, expectedVersion }
//   POST /api/patients/:id/encounters/:encId/entered-in-error     { expectedVersion }
// The class code is the feed's `encounter_type` (PLAN section 4: AMB, EMER, IMP). The server writes the class display and the status;
// the caller sends neither. Only an in-progress encounter can be finished or cancelled. A doctor or a nurse writes (S2.02a matrix).
// expectedVersion is required on every change, so nobody overwrites a change they have not seen.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const { withOffset } = require('./clock');

const ACTCODE = 'http://terminology.hl7.org/CodeSystem/v3-ActCode';
const CLASSES = { AMB: 'ambulatory', EMER: 'emergency', IMP: 'inpatient encounter' };
const ENDINGS = ['finished', 'cancelled'];
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const LATE = () => Date.now() + 14 * 3600000;     // the same slack as a birth date: the clock of a far-east site is ahead

const encounter = (row) => {
  const r = row.json, p = r.period || {};
  return { id: r.id, version: row.version, class: (r.class && r.class.code) || null, status: r.status || null, start: p.start || null, end: p.end || null };
};

const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};

// A time the caller sent: a date or a date-time that exists and is not in the future. Absent means now.
function timeOf(value, what) {
  if (value === undefined || value === null || value === '') return new Date().toISOString();
  if (typeof value !== 'string' || !DATE.test(value) || Number.isNaN(Date.parse(withOffset(value)))) throw new S.ValidationError(`${what} must be a date or a date and time`);
  const v = withOffset(value);   // a browser date-time field sends HH:MM with no zone: fill in :00 (FHIR needs seconds) and the clinic offset
  if (Date.parse(v) > LATE()) throw new S.ValidationError(`${what} cannot be in the future`);
  return v;
}

// Permission first, then the record, which must belong to the patient in the address.
async function encounterOf(client, user, action, req) {
  const { id, encId } = req.params;
  await authorize(client, user, action, 'Encounter', { id: encId, patientId: id });
  const row = await S.get(client, user, 'Encounter', encId);
  if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such encounter');
  return row;
}

function encounterRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/patients/:id/encounters', async (req, res) => {
      await authorize(pool, req.user, 'read', 'Encounter', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Encounter' AND c.patient_id = $1 AND c.status = 'active'
         ORDER BY r.json#>>'{period,start}' DESC NULLS LAST, r.id`, [patient.id]);
      res.json({ encounters: r.rows.map(encounter) });
    });

    api.post('/patients/:id/encounters', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'Encounter', { patientId: req.params.id });
      const { class: cls, start } = bodyOf(req);
      if (typeof cls !== 'string' || !Object.hasOwn(CLASSES, cls)) throw new S.ValidationError('class must be one of: ' + Object.keys(CLASSES).join(', '));
      const row = await S.create(client, req.user, { resourceType: 'Encounter', id: crypto.randomUUID(), status: 'in-progress',
        class: { system: ACTCODE, code: cls, display: CLASSES[cls] }, subject: { reference: 'Patient/' + req.params.id }, period: { start: timeOf(start, 'start') } });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/encounters/:encId/status', withClient(async (client, req, res) => {
      const cur = await encounterOf(client, req.user, 'amend', req);
      const body = bodyOf(req), expectedVersion = versionOf(body);
      if (!ENDINGS.includes(body.status)) throw new S.ValidationError('status must be one of: ' + ENDINGS.join(', '));
      if (cur.json.status !== 'in-progress') throw new S.ConflictError(`this encounter is ${cur.json.status}; only an in-progress encounter can be ${body.status}`);
      const next = { ...cur.json, status: body.status };
      if (body.status === 'finished') next.period = { ...cur.json.period, end: timeOf(body.end, 'end') };
      else if (body.end !== undefined) throw new S.ValidationError('a cancelled encounter has no end time');
      const row = await S.amend(client, req.user, next, { expectedVersion });
      res.json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/encounters/:encId/entered-in-error', withClient(async (client, req, res) => {
      await encounterOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'Encounter', req.params.encId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { encounterRoutes, CLASSES, timeOf };
