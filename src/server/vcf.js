'use strict';
// S5.06c (E5.1): ask VCF for form suggestions and prefilled forms for one patient. PROTOTYPE. Synthetic data only. Not for clinical use.
//   POST /api/patients/:id/suggest        (S20.05e3b: asked through CDS Hooks patient-view; same answer shape)
//   POST /api/patients/:id/prefill?formId=hba1c&version=1
//   POST /api/patients/:id/extract?formId=hba1c&version=1   (S5.07b; body: a completed QuestionnaireResponse about that patient)
// The browser never calls VCF. The server builds the patient's Bundle (src/vcf/bundle.js: permission checked for all four types first,
// so lab and admin get 403 and nothing is sent), sends it with src/vcf/client.js (loopback only, always asOf and patientId) and hands
// VCF's answer back unchanged: `demo`, `reviewState`, `insufficient-context` and so on reach the screen as VCF wrote them.
// If VCF cannot answer the reply is still 200 with { status: 'unavailable', reason } (never an empty result). Nothing is written to the record.
// extract (S5.07b): the query is judged, then permission and patient (same roles and audit as suggest), then the body; VCF's `ok` and
// `nothing-to-extract` come back as 200 exactly as VCF wrote them, a refusal VCF means (400, 404, 413, 415, 422) comes back with the same
// HTTP status and VCF's { error: { code, message } } body, and an outage is 200 { status: 'unavailable', reason }. Nothing is stored here.
// A Bundle over 1,000,000 bytes gives 413 VCF_BODY_TOO_LARGE; nothing is sent and nothing is cut.
// save (S5.07d2): doctor only. Body { formId, version, response, reviewed: [extracted observation ids kept] }. The server runs extract again on
// the response, so values and codes come from VCF and never from the browser; VCF's ids are a hash of the response, so a response changed
// after review matches no reviewed id and is refused. QuestionnaireResponse, kept Observations (new EMR ids), one Provenance and the
// form_capture row are written all or none. At least one observation must be kept. 201 { status: 'saved', ... }; unavailable and
// nothing-to-extract are 200 as above with nothing stored.
// export (S5.08a): GET /api/patients/:id/export, doctor and nurse (`case.export`, one audit row). The body is the very Bundle that /suggest sends, as a
// file (application/fhir+json, attachment case-<id>.json), for uploading by hand in VCF's fill page. Nothing is sent to VCF and nothing is stored.
// questionnaire (S5.07e2a): GET /api/patients/:id/questionnaire?formId=&version= with the same roles and patient check; nothing about the
// patient is sent to VCF. 200 { status: 'ok', formStatus, questionnaire } or unavailable; VCF's refusals keep their status.
// VCF address: env EMR_VCF_URL, default http://127.0.0.1:8080 (loopback only). S12.14a: an https address is allowed only for a host named in env EMR_VCF_ALLOWED_HOSTS,
// and env EMR_VCF_TOKEN is sent as a bearer token; anything else stops start-up (see src/vcf/client.js).
const crypto = require('node:crypto');
const { authorizeFormSave, authorizeCaseExport } = require('../auth/guard');
const F = require('../store/form-capture');
const { buildPatientBundle, assertPatientAccess } = require('../vcf/bundle');
const { createVcfClient, VcfBodyTooLargeError, VcfRequestError } = require('../vcf/client');
const S = require('../store/resources');

const DEFAULT_URL = 'http://127.0.0.1:8080';
const FORM_ID = /^[A-Za-z0-9._-]{1,64}$/;
const VERSION = /^[1-9]\d{0,5}$/;
const SAVE_KEYS = ['formId', 'version', 'response', 'reviewed'];

function saveBody(b) {
  const bad = (m) => { throw new S.ValidationError(m); };
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => !SAVE_KEYS.includes(k))) bad('the body must be { formId, version, response, reviewed }');
  if (typeof b.formId !== 'string' || !FORM_ID.test(b.formId)) bad('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
  if (!Number.isInteger(b.version) || b.version < 1 || b.version > 999999) bad('version must be a whole number from 1');
  if (!Array.isArray(b.reviewed) || !b.reviewed.length || b.reviewed.some((x) => typeof x !== 'string') || new Set(b.reviewed).size !== b.reviewed.length) {
    bad('reviewed must list the observations kept (at least one, each once)');
  }
  return b;
}

// The records to write: the response, the kept observations under EMR ids, and one Provenance naming them (patient first, as the store reads it).
function records(patientId, user, response, extracted, reviewed) {
  const subject = 'Patient/' + patientId;
  const found = new Map(((extracted.bundle && extracted.bundle.entry) || []).map((e) => [e.resource.id, e.resource]));
  const kept = reviewed.map((id) => {
    const o = found.get(id);
    if (!o) throw new S.ConflictError('a reviewed observation is not in this form\'s extract; review the form again');
    if (o.resourceType !== 'Observation' || !o.subject || o.subject.reference !== subject) throw new S.ValidationError('the extract holds something other than an observation of this patient');
    return o;
  });
  const qr = { ...response, id: crypto.randomUUID() };
  const source = 'QuestionnaireResponse/' + qr.id;
  const observations = kept.map((o) => ({ ...o, id: crypto.randomUUID(), derivedFrom: [{ reference: source }] }));
  const provenance = { resourceType: 'Provenance', id: crypto.randomUUID(), recorded: new Date().toISOString(),
    target: [{ reference: subject }, ...observations.map((o) => ({ reference: 'Observation/' + o.id }))],
    agent: [{ who: { display: user.username } }], entity: [{ role: 'source', what: { reference: source } }] };
  return { qr, observations, provenance };
}

function vcfRoutes(pool, opts = {}) {
  const client = opts.client || createVcfClient({ baseUrl: opts.baseUrl || process.env.EMR_VCF_URL || DEFAULT_URL, timeoutMs: opts.timeoutMs });
  return (api) => {
    const run = (make) => async (req, res) => {
      const patientId = req.params.id;
      const args = make(req);                                     // judge the query first, before any record is read
      const bundle = await buildPatientBundle(pool, req.user, patientId);
      try {
        res.json(await args(bundle, patientId));
      } catch (e) {
        if (e instanceof VcfBodyTooLargeError) return res.status(413).json({ code: 'VCF_BODY_TOO_LARGE', error: e.message });
        if (e instanceof VcfRequestError) throw new S.ValidationError(e.message);
        throw e;
      }
    };
    api.post('/patients/:id/suggest', run(() => (bundle, patientId) => client.suggestByHook(bundle, { patientId })));
    api.post('/patients/:id/extract', async (req, res) => {
      const { formId, version } = req.query;
      if (typeof formId !== 'string' || !FORM_ID.test(formId)) throw new S.ValidationError('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
      if (typeof version !== 'string' || !VERSION.test(version)) throw new S.ValidationError('version must be a whole number from 1');
      const patientId = req.params.id;
      await assertPatientAccess(pool, req.user, patientId);       // permission and patient first, the body is judged after
      try {
        const out = await client.extract(req.body, { patientId, formId, version: Number(version) });
        if (out && out.status === 'refused') return res.status(out.httpStatus).json({ error: out.error });
        res.json(out);
      } catch (e) {
        if (e instanceof VcfBodyTooLargeError) return res.status(413).json({ code: 'VCF_BODY_TOO_LARGE', error: e.message });
        if (e instanceof VcfRequestError) throw new S.ValidationError(e.message);
        throw e;
      }
    });
    api.post('/patients/:id/forms/save', async (req, res) => {
      const patientId = req.params.id;
      await assertPatientAccess(pool, req.user, patientId);
      await authorizeFormSave(pool, req.user, patientId);
      const { formId, version, response, reviewed } = saveBody(req.body);
      let out;
      try {
        out = await client.extract(response, { patientId, formId, version });
      } catch (e) {
        if (e instanceof VcfBodyTooLargeError) return res.status(413).json({ code: 'VCF_BODY_TOO_LARGE', error: e.message });
        if (e instanceof VcfRequestError) throw new S.ValidationError(e.message);
        throw e;
      }
      if (out && out.status === 'refused') return res.status(out.httpStatus).json({ error: out.error });
      if (!out || out.status !== 'ok') return res.json(out);        // unavailable or nothing-to-extract: nothing is stored
      const { qr, observations, provenance } = records(patientId, req.user, response, out, reviewed);
      const db = await pool.connect();                              // one connection: the write is one transaction
      try {
        await S.createAll(db, req.user, [qr, ...observations, provenance], {
          also: (tx) => F.record(tx, { patientId, responseId: qr.id, formId, formVersion: version, savedBy: req.user.username }),
        });
      } finally { db.release(); }
      res.status(201).json({ status: 'saved', responseId: qr.id, observationIds: observations.map((o) => o.id), provenanceId: provenance.id });
    });
    api.get('/patients/:id/export', async (req, res) => {
      const patientId = req.params.id;
      await authorizeCaseExport(pool, req.user, patientId);       // role first, so a refused role gets nothing and learns nothing
      const bundle = await buildPatientBundle(pool, req.user, patientId);
      res.set('Content-Type', 'application/fhir+json; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="case-${patientId}.json"`);
      res.set('Cache-Control', 'no-store');
      res.send(JSON.stringify(bundle, null, 2));
    });
    api.get('/patients/:id/questionnaire', async (req, res) => {
      const { formId, version } = req.query;
      if (typeof formId !== 'string' || !FORM_ID.test(formId)) throw new S.ValidationError('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
      if (typeof version !== 'string' || !VERSION.test(version)) throw new S.ValidationError('version must be a whole number from 1');
      await assertPatientAccess(pool, req.user, req.params.id);
      const out = await client.questionnaire({ formId, version: Number(version) });
      if (out.status === 'refused') return res.status(out.httpStatus).json({ error: out.error });
      res.json(out);
    });
    api.post('/patients/:id/prefill', run((req) => {
      const { formId, version } = req.query;
      if (typeof formId !== 'string' || !FORM_ID.test(formId)) throw new S.ValidationError('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
      if (typeof version !== 'string' || !VERSION.test(version)) throw new S.ValidationError('version must be a whole number from 1');
      return (bundle, patientId) => client.prefill(bundle, { patientId, formId, version: Number(version) });
    }));
  };
}

module.exports = { vcfRoutes, DEFAULT_URL };
