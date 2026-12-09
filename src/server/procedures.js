'use strict';
// S4.06a (E4.6): procedure search and Procedure routes. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/terminology/procedures?q=                         SNOMED CT concepts; the unverified demo subset answers only for its procedure codes
//   GET  /api/patients/:id/procedures                           current procedures (not entered in error), newest performed first
//   POST /api/patients/:id/procedures                           { code, status?, performed }  the server writes display, subject and (default) status
//   POST /api/patients/:id/procedures/:procId/status            { status, expectedVersion }
//   POST /api/patients/:id/procedures/:procId/entered-in-error  { expectedVersion }
// Doctor and nurse record and change (S2.02a matrix); viewer reads; lab and admin are refused. The caller never sends a display.
// Known limit: a loaded SNOMED release carries no semantic tag here (the loader drops it), so with a release loaded the search is not
// limited to procedures; the demo subset is limited to DEMO_PROCEDURES. Choosing the right concept stays the clinician's job.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const { withOffset } = require('./clock');
const store = require('../terminology/store');
const { catalog } = require('./catalog');

const SNOMED = 'http://snomed.info/sct';
const DEMO_PROCEDURES = new Set(['80146002', '399208008', '18286008', '5880005']);   // see terminology/demo-subset.json
const STATUSES = ['preparation', 'in-progress', 'on-hold', 'stopped', 'completed', 'not-done'];   // entered-in-error has its own route
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
function timeOf(v) {
  if (typeof v !== 'string' || !ISO.test(v) || Number.isNaN(Date.parse(withOffset(v)))) throw new S.ValidationError('performed must be a date or a date and time');
  const w = withOffset(v);   // a browser date-time field sends no seconds and no zone; FHIR needs both: add :00 and the clinic offset
  if (Date.parse(w) > Date.now() + 60000) throw new S.ValidationError('performed cannot be in the future');
  return w;
}
const procedure = (row) => {
  const r = row.json, c = (r.code && r.code.coding && r.code.coding[0]) || {};
  return { id: r.id, version: row.version, code: c.code || null, display: c.display || null, status: r.status || null, performed: r.performedDateTime || null };
};
const inDemoMode = async (db) => !(await store.releases(db)).some((r) => r.system === SNOMED);

async function procOf(client, user, action, req) {
  const { id, procId } = req.params;
  await authorize(client, user, action, 'Procedure', { id: procId, patientId: id });
  const row = await S.get(client, user, 'Procedure', procId);
  if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such procedure');
  return row;
}

function procedureRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  const allowed = async (db, c) => !(await inDemoMode(db)) || DEMO_PROCEDURES.has(c.code);
  return (api) => {
    api.get('/terminology/procedures', async (req, res) => {
      const q = req.query.q;
      if (typeof q !== 'string' || !q.trim() || q.length > 100) throw new S.ValidationError('q must be 1 to 100 characters');
      await authorize(pool, req.user, 'read', 'Procedure');
      const demo = await inDemoMode(pool);
      const found = (await (await catalog(pool, SNOMED)).search(q, { limit: demo ? 100 : 20 })).filter((c) => !demo || DEMO_PROCEDURES.has(c.code)).slice(0, 20);
      res.json({ concepts: found.map((c) => ({ code: c.code, display: c.display, status: c.status })) });
    });

    api.get('/patients/:id/procedures', async (req, res) => {
      await authorize(pool, req.user, 'read', 'Procedure', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Procedure' AND c.patient_id = $1 AND c.status <> 'entered-in-error'
         ORDER BY r.json->>'performedDateTime' DESC NULLS LAST, r.id`, [patient.id]);
      res.json({ procedures: r.rows.map(procedure) });
    });

    api.post('/patients/:id/procedures', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'Procedure', { patientId: req.params.id });
      const body = bodyOf(req);
      const status = body.status === undefined ? 'completed' : body.status;
      if (!STATUSES.includes(status)) throw new S.ValidationError('status must be one of: ' + STATUSES.join(', '));
      const concept = typeof body.code === 'string' && body.code.length <= 20 ? await (await catalog(client, SNOMED)).lookup(body.code) : null;
      if (!concept || !(await allowed(client, concept))) throw new S.ValidationError('choose a SNOMED CT procedure from the search');
      const performed = timeOf(body.performed);
      const row = await S.create(client, req.user, { resourceType: 'Procedure', id: crypto.randomUUID(), status,
        code: { coding: [{ system: SNOMED, code: concept.code, display: concept.display }] },
        subject: { reference: 'Patient/' + req.params.id }, performedDateTime: performed });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/procedures/:procId/status', withClient(async (client, req, res) => {
      const cur = await procOf(client, req.user, 'amend', req);
      const body = bodyOf(req), expectedVersion = versionOf(body);
      if (!STATUSES.includes(body.status)) throw new S.ValidationError('status must be one of: ' + STATUSES.join(', '));
      if (cur.status === 'entered-in-error') throw new S.NotFoundError('this patient has no such procedure');
      const row = await S.amend(client, req.user, { ...cur.json, status: body.status }, { expectedVersion });
      res.json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/procedures/:procId/entered-in-error', withClient(async (client, req, res) => {
      await procOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'Procedure', req.params.procId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { procedureRoutes, DEMO_PROCEDURES, STATUSES };
