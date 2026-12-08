'use strict';
// S4.03a (E4.3): allergy list and writes, and the substance search. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/terminology/substances?q=                         RxNorm and SNOMED CT concepts; a loaded release of a system replaces its demo subset
//   GET  /api/patients/:id/allergies                            current allergies (not entered in error)
//   POST /api/patients/:id/allergies                            { system: 'rxnorm'|'snomed', code, category?, criticality?, onset?, verificationStatus? }
//   POST /api/patients/:id/allergies/:allergyId/status          { clinicalStatus, expectedVersion }
//   POST /api/patients/:id/allergies/:allergyId/entered-in-error  { expectedVersion }
// E-05: a drug allergy is an RxNorm ingredient (category medication, set by the server); food, environment and biologic allergies are SNOMED CT.
// The server writes the display from the terminology, never from the caller. expectedVersion is required on every change.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const demo = require('../terminology');
const store = require('../terminology/store');

const SYSTEMS = { rxnorm: 'http://www.nlm.nih.gov/research/umls/rxnorm', snomed: 'http://snomed.info/sct' };
const NAME = Object.fromEntries(Object.entries(SYSTEMS).map(([k, v]) => [v, k]));
const CS = 'http://terminology.hl7.org/CodeSystem/allergyintolerance-';
const CLINICAL = ['active', 'inactive', 'resolved'];
const VERIFICATION = ['confirmed', 'unconfirmed'];
const CRITICALITY = ['low', 'high', 'unable-to-assess'];
const NON_DRUG = ['food', 'environment', 'biologic'];
const status = (kind, code) => ({ coding: [{ system: CS + kind, code }] });
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const coding = (c) => (c && c.coding && c.coding[0]) || {};

// Per system: a loaded release if there is one, else the unverified demo subset.
async function catalog(db, uri) {
  return (await store.releases(db)).some((r) => r.system === uri)
    ? { search: (q, o) => store.search(db, q, { ...o, system: uri }), lookup: (c) => store.lookup(db, uri, c) }
    : { search: (q, o) => demo.search(q, { ...o, system: uri }), lookup: (c) => demo.lookup(uri, c) };
}

const allergy = (row) => {
  const r = row.json, c = coding(r.code);
  return { id: r.id, version: row.version, system: NAME[c.system] || null, code: c.code || null, display: c.display || (r.code && r.code.text) || null,
    category: (r.category || [])[0] || null, criticality: r.criticality || null,
    clinicalStatus: coding(r.clinicalStatus).code || null, verificationStatus: coding(r.verificationStatus).code || null, onset: r.onsetDateTime || null };
};

const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};

// Permission first, then the record, which must belong to the patient in the address.
async function allergyOf(client, user, action, req) {
  const { id, allergyId } = req.params;
  await authorize(client, user, action, 'AllergyIntolerance', { id: allergyId, patientId: id });
  const row = await S.get(client, user, 'AllergyIntolerance', allergyId);
  if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such allergy');
  return row;
}

function allergyRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/terminology/substances', async (req, res) => {
      const q = req.query.q;
      if (typeof q !== 'string' || !q.trim() || q.length > 100) throw new S.ValidationError('q must be 1 to 100 characters');
      await authorize(pool, req.user, 'read', 'AllergyIntolerance');
      const found = [];
      for (const [name, uri] of Object.entries(SYSTEMS)) {
        for (const c of await (await catalog(pool, uri)).search(q, { limit: 10 })) found.push({ system: name, code: c.code, display: c.display, status: c.status });
      }
      res.json({ concepts: found });
    });

    api.get('/patients/:id/allergies', async (req, res) => {
      await authorize(pool, req.user, 'read', 'AllergyIntolerance', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'AllergyIntolerance' AND c.patient_id = $1 AND c.status = 'active'
         ORDER BY lower(r.json#>>'{code,coding,0,display}') NULLS LAST, r.id`, [patient.id]);
      res.json({ allergies: r.rows.map(allergy) });
    });

    api.post('/patients/:id/allergies', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'AllergyIntolerance', { patientId: req.params.id });
      const { system, code, category, criticality, onset, verificationStatus = 'confirmed' } = bodyOf(req);
      if (!Object.hasOwn(SYSTEMS, system)) throw new S.ValidationError('system must be rxnorm or snomed');
      if (!VERIFICATION.includes(verificationStatus)) throw new S.ValidationError('verificationStatus must be one of: ' + VERIFICATION.join(', '));
      if (criticality !== undefined && !CRITICALITY.includes(criticality)) throw new S.ValidationError('criticality must be one of: ' + CRITICALITY.join(', '));
      if (system === 'rxnorm' && category !== undefined && category !== 'medication') throw new S.ValidationError('an RxNorm allergy is a medication allergy');
      if (system === 'snomed' && !NON_DRUG.includes(category)) throw new S.ValidationError('a SNOMED CT allergy needs a category: ' + NON_DRUG.join(', '));
      const concept = typeof code === 'string' && code.length <= 20 ? await (await catalog(client, SYSTEMS[system])).lookup(code) : null;
      if (!concept) throw new S.ValidationError('choose a substance from the search');
      const row = await S.create(client, req.user, { resourceType: 'AllergyIntolerance', id: crypto.randomUUID(),
        patient: { reference: 'Patient/' + req.params.id }, code: { coding: [{ system: SYSTEMS[system], code: concept.code, display: concept.display }] },
        category: [system === 'rxnorm' ? 'medication' : category], ...(criticality && { criticality }),
        clinicalStatus: status('clinical', 'active'), verificationStatus: status('verification', verificationStatus),
        recordedDate: new Date().toISOString(), ...(onset && { onsetDateTime: onset }) });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/allergies/:allergyId/status', withClient(async (client, req, res) => {
      const cur = await allergyOf(client, req.user, 'amend', req);
      const body = bodyOf(req), expectedVersion = versionOf(body);
      if (!CLINICAL.includes(body.clinicalStatus)) throw new S.ValidationError('clinicalStatus must be one of: ' + CLINICAL.join(', '));
      const row = await S.amend(client, req.user, { ...cur.json, clinicalStatus: status('clinical', body.clinicalStatus) }, { expectedVersion });
      res.json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/allergies/:allergyId/entered-in-error', withClient(async (client, req, res) => {
      await allergyOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'AllergyIntolerance', req.params.allergyId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { allergyRoutes, CLINICAL, SYSTEMS };
