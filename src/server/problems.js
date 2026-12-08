'use strict';
// S4.02b (E4.2): SNOMED CT search and problem list writes. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/terminology/conditions?q=                       SNOMED CT concepts; from the loaded release, else the unverified demo subset
//   POST /api/patients/:id/problems                           { code, onset?, verificationStatus? }  a code the search knows; the server writes the display
//   POST /api/patients/:id/problems/:problemId/status         { clinicalStatus, expectedVersion }
//   POST /api/patients/:id/problems/:problemId/entered-in-error   { expectedVersion }
// expectedVersion is required, so nobody overwrites a change they have not seen.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const demo = require('../terminology');
const store = require('../terminology/store');

const SNOMED = 'http://snomed.info/sct';
const CS = 'http://terminology.hl7.org/CodeSystem/';
const CLINICAL = ['active', 'recurrence', 'relapse', 'inactive', 'remission', 'resolved'];
const VERIFICATION = ['confirmed', 'provisional'];
const status = (system, code) => ({ coding: [{ system: CS + system, code }] });
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

// One source for both search and save: a loaded SNOMED release replaces the demo subset completely.
const terminology = async (db) => ((await store.releases(db)).some((r) => r.system === SNOMED)
  ? { search: (q, o) => store.search(db, q, o), lookup: (c) => store.lookup(db, SNOMED, c) }
  : { search: (q, o) => demo.search(q, o), lookup: (c) => demo.lookup(SNOMED, c) });

const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};

// Permission first, then the record, which must belong to the patient in the address.
async function problemOf(client, user, action, req) {
  const { id, problemId } = req.params;
  await authorize(client, user, action, 'Condition', { id: problemId, patientId: id });
  const row = await S.get(client, user, 'Condition', problemId);
  if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such problem');
  return row;
}

function problemRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();               // the store runs transactions
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/terminology/conditions', async (req, res) => {
      const q = req.query.q;
      if (typeof q !== 'string' || !q.trim() || q.length > 100) throw new S.ValidationError('q must be 1 to 100 characters');
      await authorize(pool, req.user, 'read', 'Condition');
      const found = await (await terminology(pool)).search(q, { system: SNOMED, limit: 20 });
      res.json({ concepts: found.map((c) => ({ code: c.code, display: c.display, status: c.status })) });
    });

    api.post('/patients/:id/problems', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'Condition', { patientId: req.params.id });
      const { code, onset, verificationStatus = 'confirmed' } = bodyOf(req);
      if (!VERIFICATION.includes(verificationStatus)) throw new S.ValidationError('verificationStatus must be one of: ' + VERIFICATION.join(', '));
      const concept = typeof code === 'string' && code.length <= 20 ? await (await terminology(client)).lookup(code) : null;
      if (!concept) throw new S.ValidationError('choose a SNOMED CT code from the search');
      const row = await S.create(client, req.user, { resourceType: 'Condition', id: crypto.randomUUID(),
        subject: { reference: 'Patient/' + req.params.id }, code: { coding: [{ system: SNOMED, code: concept.code, display: concept.display }] },
        clinicalStatus: status('condition-clinical', 'active'), verificationStatus: status('condition-ver-status', verificationStatus),
        recordedDate: new Date().toISOString(), ...(onset && { onsetDateTime: onset }) });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/problems/:problemId/status', withClient(async (client, req, res) => {
      const cur = await problemOf(client, req.user, 'amend', req);
      const body = bodyOf(req), expectedVersion = versionOf(body);
      if (!CLINICAL.includes(body.clinicalStatus)) throw new S.ValidationError('clinicalStatus must be one of: ' + CLINICAL.join(', '));
      const row = await S.amend(client, req.user, { ...cur.json, clinicalStatus: status('condition-clinical', body.clinicalStatus) }, { expectedVersion });
      res.json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/problems/:problemId/entered-in-error', withClient(async (client, req, res) => {
      await problemOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'Condition', req.params.problemId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { problemRoutes, CLINICAL };
