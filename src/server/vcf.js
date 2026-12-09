'use strict';
// S5.06c (E5.1): ask VCF for form suggestions and prefilled forms for one patient. PROTOTYPE. Synthetic data only. Not for clinical use.
//   POST /api/patients/:id/suggest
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
// VCF address: env EMR_VCF_URL, default http://127.0.0.1:8080 (loopback only; anything else stops start-up).
const { buildPatientBundle, assertPatientAccess } = require('../vcf/bundle');
const { createVcfClient, VcfBodyTooLargeError, VcfRequestError } = require('../vcf/client');
const S = require('../store/resources');

const DEFAULT_URL = 'http://127.0.0.1:8080';
const FORM_ID = /^[A-Za-z0-9._-]{1,64}$/;
const VERSION = /^[1-9]\d{0,5}$/;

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
    api.post('/patients/:id/suggest', run(() => (bundle, patientId) => client.suggest(bundle, { patientId })));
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
    api.post('/patients/:id/prefill', run((req) => {
      const { formId, version } = req.query;
      if (typeof formId !== 'string' || !FORM_ID.test(formId)) throw new S.ValidationError('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
      if (typeof version !== 'string' || !VERSION.test(version)) throw new S.ValidationError('version must be a whole number from 1');
      return (bundle, patientId) => client.prefill(bundle, { patientId, formId, version: Number(version) });
    }));
  };
}

module.exports = { vcfRoutes, DEFAULT_URL };
