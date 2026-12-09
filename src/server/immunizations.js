'use strict';
// S4.06c (E4.6): vaccine search and Immunization routes. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/terminology/vaccines?q=                           SNOMED CT concepts; the unverified demo subset answers only for its vaccine codes
//   GET  /api/patients/:id/immunizations                        current immunizations (not entered in error), newest first
//   POST /api/patients/:id/immunizations                        { code, occurrence, lot? }  the server writes display, subject and status (completed)
//   POST /api/patients/:id/immunizations/:immId/entered-in-error  { expectedVersion }
// Doctor and nurse record and retire (S2.02a matrix); viewer reads; lab and admin are refused. The caller never sends a display or a status.
// CVX is accepted on import only (coding rules), so it is never offered or written here. The lot is free text kept in the private record;
// the de-identifier drops it, so it never reaches the analytics feed (S3.03a allow-list).
// Known limit: a loaded SNOMED release carries no semantic tag here (the loader drops it), so with a release loaded the search is not
// limited to vaccines; the demo subset is limited to DEMO_VACCINES. Choosing the right concept stays the clinician's job.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const { withOffset } = require('./clock');
const store = require('../terminology/store');
const { catalog } = require('./catalog');

const SNOMED = 'http://snomed.info/sct';
const DEMO_VACCINES = new Set(['1119349007', '46233009']);   // see terminology/demo-subset.json (unverified)
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
function timeOf(v) {
  if (typeof v !== 'string' || !ISO.test(v) || Number.isNaN(Date.parse(withOffset(v)))) throw new S.ValidationError('occurrence must be a date or a date and time');
  const w = withOffset(v);   // a browser date-time field sends no seconds and no zone; FHIR needs both: add :00 and the clinic offset
  if (Date.parse(w) > Date.now() + 14 * 3600000) throw new S.ValidationError('occurrence cannot be in the future');   // same slack as a birth date
  return w;
}
const lotOf = (v) => {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || v.trim() !== v || v.length > 50 || /[\u0000-\u001f\u007f]/.test(v)) throw new S.ValidationError('lot must be plain text of 1 to 50 characters');
  return v;
};
const immunization = (row) => {
  const r = row.json, c = (r.vaccineCode && r.vaccineCode.coding && r.vaccineCode.coding[0]) || {};
  return { id: r.id, version: row.version, code: c.code || null, display: c.display || null, status: r.status || null, occurrence: r.occurrenceDateTime || null, lot: r.lotNumber || null };
};
const inDemoMode = async (db) => !(await store.releases(db)).some((r) => r.system === SNOMED);

async function immOf(client, user, action, req) {
  const { id, immId } = req.params;
  await authorize(client, user, action, 'Immunization', { id: immId, patientId: id });
  const row = await S.get(client, user, 'Immunization', immId);
  if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such immunization');
  return row;
}

function immunizationRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  const allowed = async (db, c) => !(await inDemoMode(db)) || DEMO_VACCINES.has(c.code);
  return (api) => {
    api.get('/terminology/vaccines', async (req, res) => {
      const q = req.query.q;
      if (typeof q !== 'string' || !q.trim() || q.length > 100) throw new S.ValidationError('q must be 1 to 100 characters');
      await authorize(pool, req.user, 'read', 'Immunization');
      const demo = await inDemoMode(pool);
      const found = (await (await catalog(pool, SNOMED)).search(q, { limit: demo ? 100 : 20 })).filter((c) => !demo || DEMO_VACCINES.has(c.code)).slice(0, 20);
      res.json({ concepts: found.map((c) => ({ code: c.code, display: c.display, status: c.status })) });
    });

    api.get('/patients/:id/immunizations', async (req, res) => {
      await authorize(pool, req.user, 'read', 'Immunization', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Immunization' AND c.patient_id = $1 AND c.status <> 'entered-in-error'
         ORDER BY r.json->>'occurrenceDateTime' DESC NULLS LAST, r.id`, [patient.id]);
      res.json({ immunizations: r.rows.map(immunization) });
    });

    api.post('/patients/:id/immunizations', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'Immunization', { patientId: req.params.id });
      const body = bodyOf(req);
      const concept = typeof body.code === 'string' && body.code.length <= 20 ? await (await catalog(client, SNOMED)).lookup(body.code) : null;
      if (!concept || !(await allowed(client, concept))) throw new S.ValidationError('choose a SNOMED CT vaccine from the search');
      const occurrence = timeOf(body.occurrence), lot = lotOf(body.lot);
      const rec = { resourceType: 'Immunization', id: crypto.randomUUID(), status: 'completed',
        vaccineCode: { coding: [{ system: SNOMED, code: concept.code, display: concept.display }] },
        patient: { reference: 'Patient/' + req.params.id }, occurrenceDateTime: occurrence };
      if (lot) rec.lotNumber = lot;
      const row = await S.create(client, req.user, rec);
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/immunizations/:immId/entered-in-error', withClient(async (client, req, res) => {
      await immOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'Immunization', req.params.immId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { immunizationRoutes, DEMO_VACCINES };
