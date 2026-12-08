'use strict';
// S4.01b (E4.1): search and register patients. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/patients?q=   current patients (not entered in error) whose name, MRN or id contains q; at most 50
//   GET  /api/patients/:id/chart   the patient and its problem list (S4.02a); needs read on Patient and on Condition
//   POST /api/patients      { family, given, gender, birthDate, mrn? } -> a new Patient through the resource store
// Both go through guard.authorize (permission and audit row). The server chooses the id and builds the resource, so no other field gets in.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');

const LIMIT = 50;
const MRN_SYSTEM = 'urn:viberounds:mrn';
const SYNTHETIC = { system: 'urn:vcf:tag', code: 'synthetic', display: 'Synthetic test data, not a real patient' };

const summary = (r) => {
  const name = (r.name && r.name[0]) || {};
  const mrn = (r.identifier || []).find((i) => i.system === MRN_SYSTEM);
  return { id: r.id, family: name.family || null, given: (name.given || []).join(' ') || null,
    gender: r.gender || null, birthDate: r.birthDate || null, mrn: mrn ? mrn.value : null };
};

function text(body, key, { required = true } = {}) {
  const v = body[key] === undefined || body[key] === null ? '' : body[key];
  if (typeof v !== 'string' || v.trim().length > 100) throw new S.ValidationError(`${key} must be text of at most 100 characters`);
  if (required && !v.trim()) throw new S.ValidationError(`${key} is required`);
  return v.trim();
}

function toResource(body) {
  const family = text(body, 'family'), given = text(body, 'given'), gender = text(body, 'gender');
  const birthDate = text(body, 'birthDate'), mrn = text(body, 'mrn', { required: false });
  if (birthDate > new Date(Date.now() + 14 * 3600000).toISOString().slice(0, 10)) throw new S.ValidationError('birthDate cannot be in the future');
  return { resourceType: 'Patient', id: crypto.randomUUID(), meta: { tag: [SYNTHETIC] }, name: [{ family, given: [given] }],
    gender, birthDate, ...(mrn && { identifier: [{ system: MRN_SYSTEM, value: mrn }] }) };
}

const coding = (c) => (c && c.coding && c.coding[0]) || {};
const problem = (row) => {
  const r = row.json, c = coding(r.code);
  return { id: r.id, version: row.version, code: c.code || null, system: c.system || null, display: c.display || (r.code && r.code.text) || null,
    clinicalStatus: coding(r.clinicalStatus).code || null, verificationStatus: coding(r.verificationStatus).code || null,
    onset: r.onsetDateTime || null };
};

function patientRoutes(pool) {
  return (api) => {
    api.get('/patients', async (req, res) => {
      const q = req.query.q === undefined ? '' : req.query.q;
      if (typeof q !== 'string' || q.length > 100) throw new S.ValidationError('q must be text of at most 100 characters');
      await authorize(pool, req.user, 'read', 'Patient');
      // strpos, not LIKE: "%" and "_" in q are ordinary characters
      const r = await pool.query(
        `SELECT r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Patient' AND c.status = 'active' AND ($1 = ''
           OR strpos(lower(concat_ws(' ', r.json#>>'{name,0,given,0}', r.json#>>'{name,0,family}', r.json#>>'{name,0,given,0}')), lower($1)) > 0
           OR strpos(lower(r.id), lower($1)) > 0
           OR EXISTS (SELECT 1 FROM jsonb_array_elements(r.json->'identifier') i WHERE i->>'system' = $2 AND strpos(lower(i->>'value'), lower($1)) > 0))
         ORDER BY lower(r.json#>>'{name,0,family}') NULLS LAST, r.id LIMIT $3`, [q.trim(), MRN_SYSTEM, LIMIT + 1]);
      res.json({ patients: r.rows.slice(0, LIMIT).map((x) => summary(x.json)), more: r.rows.length > LIMIT });
    });

    api.get('/patients/:id/chart', async (req, res) => {
      // both permissions before the lookup, so a refused role cannot learn whether a patient exists
      await authorize(pool, req.user, 'read', 'Condition', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Condition' AND c.patient_id = $1 AND c.status = 'active'
         ORDER BY r.json->>'onsetDateTime' DESC NULLS LAST, r.id`, [patient.id]);
      res.json({ patient: summary(patient.json), problems: r.rows.map(problem) });
    });

    api.post('/patients', async (req, res) => {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const client = await pool.connect();            // the store runs a transaction, so it needs one connection
      try {
        await authorize(client, req.user, 'create', 'Patient');   // refused before the body is judged
        const row = await S.create(client, req.user, toResource(body));
        res.status(201).json({ patient: summary(row.json) });
      } finally { client.release(); }
    });
  };
}

module.exports = { patientRoutes, MRN_SYSTEM, LIMIT };
