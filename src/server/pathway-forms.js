'use strict';
// S12.10b: fill a suggested pathway as a form and save the answers. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/patients/:id/pathway-form?pathwayId=core.fever-chart
//        200 { status: 'ok', pathwayId, pathwayVersion, questionnaire, saved: [{ responseId, version, authored, item }] }
//   POST /api/patients/:id/pathway-form/save   body { pathwayId, pathwayVersion, answers, replaces?: { responseId, version } }
//        201 { status: 'saved', responseId, version, provenanceId } or 200 { status: 'unchanged', ... } when the answers are the saved ones.
// Doctor and nurse only (pathway.fill, audited). The steps come from VCF's /suggest answer for this patient, asked by the server, never from the
// browser: a pathway VCF does not suggest now is 404, another version is 409. A bad answer is 422. If VCF cannot answer, or cannot judge, the
// reply is 200 with that status and a reason, and nothing is stored. A change is a new version of the same QuestionnaireResponse (never an
// overwrite) and each save adds one Provenance. No Observation and no VCF extract: a step status is not a measurement.
const crypto = require('node:crypto');
const { authorizePathwayFill } = require('../auth/guard');
const { buildPatientBundle } = require('../vcf/bundle');
const { createVcfClient, VcfBodyTooLargeError } = require('../vcf/client');
const { pathwayQuestionnaire, pathwayResponse, PathwayError } = require('../pathways/questionnaire');
const S = require('../store/resources');
const { DEFAULT_URL } = require('./vcf');

const PATHWAY_ID = /^[A-Za-z0-9.-]{1,64}$/;
const BODY_KEYS = ['pathwayId', 'pathwayVersion', 'answers', 'replaces'];
const fail = (res, status, code, error) => res.status(status).json({ code, error });

function saveBody(b) {
  const bad = (m) => { throw new S.ValidationError(m); };
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => !BODY_KEYS.includes(k))) bad('the body must be { pathwayId, pathwayVersion, answers, replaces? }');
  if (typeof b.pathwayId !== 'string' || !PATHWAY_ID.test(b.pathwayId)) bad('pathwayId must be 1 to 64 letters, digits, "." or "-"');
  if (typeof b.pathwayVersion !== 'string' || !b.pathwayVersion) bad('pathwayVersion is required');
  const r = b.replaces;
  if (r !== undefined && !(r && typeof r.responseId === 'string' && PATHWAY_ID.test(r.responseId) && Number.isInteger(r.version) && r.version >= 1)) bad('replaces must be { responseId, version }');
  return b;
}

// S14.09b: `encounterId` (optional) keeps only the answers saved in that encounter; without it every answer of the patient counts, as before.
async function savedResponses(pool, patientId, questionnaireId, encounterId = null) {
  const r = await pool.query(
    `SELECT r.id, r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
      WHERE r.patient_id = $1 AND r.type = 'QuestionnaireResponse' AND r.status <> 'entered-in-error' AND r.json->>'questionnaire' = $2
        AND ($3::text IS NULL OR r.json->'encounter'->>'reference' = $3)
      ORDER BY r.json->>'authored', r.id`, [patientId, 'Questionnaire/' + questionnaireId, encounterId ? 'Encounter/' + encounterId : null]);
  return r.rows.map((x) => ({ responseId: x.id, version: x.version, authored: x.json.authored, item: x.json.item }));
}

const answersOf = (item) => JSON.stringify((item || []).map((i) => [i.linkId, i.answer[0].valueCoding.code]));

function pathwayFormRoutes(pool, opts = {}) {
  const client = opts.client || createVcfClient({ baseUrl: opts.baseUrl || process.env.EMR_VCF_URL || DEFAULT_URL, timeoutMs: opts.timeoutMs });

  // Asks VCF which pathways it suggests for this patient. Sends the reply itself and returns null when there is no form to use.
  async function formFor(req, res, pathwayId) {
    const patientId = req.params.id;
    const bundle = await buildPatientBundle(pool, req.user, patientId);
    let out;
    try {
      out = await client.suggest(bundle, { patientId });
    } catch (e) {
      if (!(e instanceof VcfBodyTooLargeError)) throw e;
      fail(res, 413, 'VCF_BODY_TOO_LARGE', e.message); return null;
    }
    if (out.status !== 'ok') { res.json({ status: out.status, reason: out.reason || 'the forms service could not judge from this record' }); return null; }
    if (!Array.isArray(out.pathways)) { res.json({ status: 'unavailable', reason: 'the forms service does not report pathways' }); return null; }
    const pathway = out.pathways.find((p) => p && p.pathwayId === pathwayId);
    if (!pathway) { fail(res, 404, 'NOT_FOUND', 'this pathway is not suggested for this patient now'); return null; }
    try {
      return { pathway, questionnaire: pathwayQuestionnaire(pathway) };
    } catch (e) {
      if (!(e instanceof PathwayError)) throw e;
      fail(res, 422, 'PATHWAY_UNUSABLE', e.message); return null;
    }
  }

  return (api) => {
    api.get('/patients/:id/pathway-form', async (req, res) => {
      await authorizePathwayFill(pool, req.user, req.params.id);
      const { pathwayId } = req.query;
      if (typeof pathwayId !== 'string' || !PATHWAY_ID.test(pathwayId)) throw new S.ValidationError('pathwayId must be 1 to 64 letters, digits, "." or "-"');
      const f = await formFor(req, res, pathwayId);
      if (!f) return;
      res.json({ status: 'ok', pathwayId, pathwayVersion: f.pathway.pathwayVersion, questionnaire: f.questionnaire,
        saved: await savedResponses(pool, req.params.id, f.questionnaire.id) });
    });

    api.post('/patients/:id/pathway-form/save', async (req, res) => {
      const patientId = req.params.id;
      await authorizePathwayFill(pool, req.user, patientId);
      const { pathwayId, pathwayVersion, answers, replaces } = saveBody(req.body);
      const f = await formFor(req, res, pathwayId);
      if (!f) return;
      if (f.pathway.pathwayVersion !== pathwayVersion) throw new S.ConflictError(`the pathway is now version ${f.pathway.pathwayVersion}; open the form again`);
      let response;
      try {
        response = pathwayResponse(f.questionnaire, answers, { patientId, authored: new Date().toISOString() });
      } catch (e) {
        if (e instanceof PathwayError) return fail(res, 422, 'BAD_ANSWER', e.message);
        throw e;
      }
      let old;
      if (replaces) {
        old = (await savedResponses(pool, patientId, f.questionnaire.id)).find((x) => x.responseId === replaces.responseId);
        if (!old) return fail(res, 404, 'NOT_FOUND', 'this patient has no saved answers of this pathway with that id');
        if (old.version !== replaces.version) throw new S.ConflictError(`the saved answers are at version ${old.version}; open the form again`);
        if (answersOf(old.item) === answersOf(response.item)) return res.json({ status: 'unchanged', responseId: old.responseId, version: old.version });
      }
      const qr = { ...response, id: old ? old.responseId : crypto.randomUUID(), status: old ? 'amended' : 'completed' };
      const provenance = { resourceType: 'Provenance', id: crypto.randomUUID(), recorded: qr.authored,
        target: [{ reference: 'Patient/' + patientId }, { reference: 'QuestionnaireResponse/' + qr.id }],
        agent: [{ who: { display: req.user.username } }] };
      const db = await pool.connect();                              // one connection: the write is one transaction
      try {
        if (old) await S.amendAndCreate(db, req.user, qr, [provenance], { expectedVersion: old.version });
        else await S.createAll(db, req.user, [qr, provenance]);
      } finally { db.release(); }
      res.status(201).json({ status: 'saved', responseId: qr.id, version: old ? old.version + 1 : 1, provenanceId: provenance.id });
    });
  };
}

module.exports = { pathwayFormRoutes, savedResponses, answersOf, saveBody };
