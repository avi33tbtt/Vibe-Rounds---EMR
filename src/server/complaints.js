'use strict';
// S4.08a: complaints (what the patient reports). PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/patients/:id/complaints
//   POST /api/patients/:id/complaints                                   { code, onset? }  a SNOMED CT code the search knows; the server writes the rest
//   POST /api/patients/:id/complaints/:complaintId/entered-in-error     { expectedVersion }
// Shape (docs/DECISIONS_S4_08a.md): an Observation with the local category `complaint`, never a Condition, so it is not counted as a diagnosis.
// With an onset: effectivePeriod { start } (since then); without: effectiveDateTime (when reported). `issued` is when it was recorded.
// Permissions are those of the problem list: every route also needs the same action on Condition (doctor writes; lab and admin see nothing).
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const demo = require('../terminology');
const store = require('../terminology/store');

const SNOMED = 'http://snomed.info/sct';
const CATEGORY = { system: 'urn:vibe-rounds:local:observation-category', code: 'complaint' };
const COMPLAINT = JSON.stringify({ category: [{ coding: [CATEGORY] }] });
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const isComplaint = (json) => (json.category || []).some((c) => (c.coding || []).some((k) => k.system === CATEGORY.system && k.code === CATEGORY.code));

// One source of codes, as for problems: a loaded SNOMED release replaces the demo subset completely.
const lookup = async (db, code) => ((await store.releases(db)).some((r) => r.system === SNOMED) ? store.lookup(db, SNOMED, code) : demo.lookup(SNOMED, code));

// Both permissions, before anything is read or written.
async function allowed(db, user, action, ctx) {
  await authorize(db, user, action, 'Condition', ctx);
  await authorize(db, user, action, 'Observation', ctx);
}

function complaintRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();               // the store runs transactions
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/patients/:id/complaints', async (req, res) => {
      await allowed(pool, req.user, 'read', { patientId: req.params.id });
      const r = await pool.query(
        `SELECT r.id, r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Observation' AND c.patient_id = $1 AND c.status = 'active' AND r.json @> $2::jsonb ORDER BY r.json->>'issued' DESC, r.id`,
        [req.params.id, COMPLAINT]);
      res.json({ complaints: r.rows.map(({ id, version, json }) => ({ id, version, code: json.code.coding[0].code, display: json.code.coding[0].display,
        onset: (json.effectivePeriod && json.effectivePeriod.start) || null, recorded: json.issued })) });
    });

    api.post('/patients/:id/complaints', withClient(async (client, req, res) => {
      await allowed(client, req.user, 'create', { patientId: req.params.id });
      const { code, onset } = bodyOf(req);
      const concept = typeof code === 'string' && code.length <= 20 ? await lookup(client, code) : null;
      if (!concept) throw new S.ValidationError('choose a SNOMED CT code from the search');
      const now = new Date().toISOString();
      const row = await S.create(client, req.user, { resourceType: 'Observation', id: crypto.randomUUID(), status: 'final',
        category: [{ coding: [CATEGORY] }], code: { coding: [{ system: SNOMED, code: concept.code, display: concept.display }] },
        subject: { reference: 'Patient/' + req.params.id }, issued: now, valueBoolean: true,
        ...(onset !== undefined && onset !== '' ? { effectivePeriod: { start: onset } } : { effectiveDateTime: now }) });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/complaints/:complaintId/entered-in-error', withClient(async (client, req, res) => {
      const { id, complaintId } = req.params;
      await allowed(client, req.user, 'mark_error', { id: complaintId, patientId: id });
      const cur = await S.get(client, req.user, 'Observation', complaintId);
      if (cur.patient_id !== id || !isComplaint(cur.json)) throw new S.NotFoundError('this patient has no such complaint');
      const { expectedVersion } = bodyOf(req);
      if (!Number.isInteger(expectedVersion)) throw new S.ValidationError('expectedVersion is required');
      const row = await S.markEnteredInError(client, req.user, 'Observation', complaintId, { expectedVersion });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { complaintRoutes, CATEGORY };
