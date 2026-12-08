'use strict';
// S4.03c (E4.3): medication list and writes (MedicationStatement), and the RxNorm search. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/terminology/medications?q=                          RxNorm concepts; a loaded RxNorm release replaces the demo subset
//   GET  /api/patients/:id/medications                            current medications (not entered in error), any status
//   POST /api/patients/:id/medications                            { code, dose?, start? }  a code the search knows; the server writes the display
//   POST /api/patients/:id/medications/:medId/status              { status, expectedVersion }   stop, put on hold, complete, or resume
//   POST /api/patients/:id/medications/:medId/entered-in-error    { expectedVersion }
// Only a doctor writes (S2.02a matrix); the server enforces it. `dose` is free text of at most 200 characters (it never reaches the feed: S3.03).
// expectedVersion is required on every change, so nobody overwrites a change they have not seen.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const { catalog } = require('./catalog');

const RXNORM = 'http://www.nlm.nih.gov/research/umls/rxnorm';
const STATUSES = ['active', 'on-hold', 'stopped', 'completed'];
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const coding = (c) => (c && c.coding && c.coding[0]) || {};

const medication = (row) => {
  const r = row.json, c = coding(r.medicationCodeableConcept);
  return { id: r.id, version: row.version, code: c.code || null, display: c.display || (r.medicationCodeableConcept && r.medicationCodeableConcept.text) || null,
    status: r.status || null, start: r.effectiveDateTime || null, dose: (r.dosage && r.dosage[0] && r.dosage[0].text) || null };
};

const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};

// Permission first, then the record, which must belong to the patient in the address.
async function medOf(client, user, action, req) {
  const { id, medId } = req.params;
  await authorize(client, user, action, 'MedicationStatement', { id: medId, patientId: id });
  const row = await S.get(client, user, 'MedicationStatement', medId);
  if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such medication');
  return row;
}

function medicationRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/terminology/medications', async (req, res) => {
      const q = req.query.q;
      if (typeof q !== 'string' || !q.trim() || q.length > 100) throw new S.ValidationError('q must be 1 to 100 characters');
      await authorize(pool, req.user, 'read', 'MedicationStatement');
      const found = await (await catalog(pool, RXNORM)).search(q, { limit: 20 });
      res.json({ concepts: found.map((c) => ({ code: c.code, display: c.display, status: c.status })) });
    });

    api.get('/patients/:id/medications', async (req, res) => {
      await authorize(pool, req.user, 'read', 'MedicationStatement', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'MedicationStatement' AND c.patient_id = $1 AND c.status = 'active'
         ORDER BY (r.json->>'status' = 'active') DESC, lower(r.json#>>'{medicationCodeableConcept,coding,0,display}') NULLS LAST, r.id`, [patient.id]);
      res.json({ medications: r.rows.map(medication) });
    });

    api.post('/patients/:id/medications', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'MedicationStatement', { patientId: req.params.id });
      const { code, dose, start } = bodyOf(req);
      if (dose !== undefined && (typeof dose !== 'string' || dose.length > 200)) throw new S.ValidationError('dose must be text of at most 200 characters');
      const concept = typeof code === 'string' && code.length <= 20 ? await (await catalog(client, RXNORM)).lookup(code) : null;
      if (!concept) throw new S.ValidationError('choose an RxNorm medication from the search');
      const row = await S.create(client, req.user, { resourceType: 'MedicationStatement', id: crypto.randomUUID(), status: 'active',
        subject: { reference: 'Patient/' + req.params.id },
        medicationCodeableConcept: { coding: [{ system: RXNORM, code: concept.code, display: concept.display }] },
        dateAsserted: new Date().toISOString(), ...(start && { effectiveDateTime: start }), ...(dose && dose.trim() && { dosage: [{ text: dose.trim() }] }) });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/medications/:medId/status', withClient(async (client, req, res) => {
      const cur = await medOf(client, req.user, 'amend', req);
      const body = bodyOf(req), expectedVersion = versionOf(body);
      if (!STATUSES.includes(body.status)) throw new S.ValidationError('status must be one of: ' + STATUSES.join(', '));
      const row = await S.amend(client, req.user, { ...cur.json, status: body.status }, { expectedVersion });
      res.json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/medications/:medId/entered-in-error', withClient(async (client, req, res) => {
      await medOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'MedicationStatement', req.params.medId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { medicationRoutes, STATUSES, RXNORM };
