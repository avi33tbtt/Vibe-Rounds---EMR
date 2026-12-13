'use strict';
// S14.09b: fill a pathway the engine suggests, inside an open encounter, and save the answers. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/encounters/:id/pathway-form?pathwayId=core.fever-trajectory
//        200 { status: 'ok', encounterId, pathwayId, pathwayVersion, questionnaire, saved: [{ responseId, version, authored, item }] }
//   POST /api/encounters/:id/pathway-form/save   body { pathwayId, pathwayVersion, answers, replaces? }
//        201 { status: 'saved', responseId, version, provenanceId } or 200 { status: 'unchanged', ... } when the answers are the saved ones.
// Same rules as the VCF route of S12.10b (src/server/pathway-forms.js), with the steps from the engine (S14.09a) instead of VCF:
//   doctor and nurse only (pathway.fill, audited); the steps come from the installed content and this patient's record, worked out by the server,
//   never from the browser. A pathway the engine does not suggest now is 404, another version is 409, a bad answer or an unusable pathway is 422.
//   Content or engine down, or not able to judge: 200 with that status and a reason, nothing stored. An unknown, entered-in-error or closed
//   encounter is 404. The saved response carries the Encounter; only answers saved in this encounter are listed or replaced. A change is a new
//   version of the same QuestionnaireResponse (never an overwrite) and each save adds one Provenance. No Observation: a step status is not a
//   measurement (recording an element in a step is S14.09c). The same Questionnaire and response builders as S12.10 are used, unchanged.
//   env EMR_CONTENT_DIR, EMR_CONTEXT_DEMO=1 as in context.js.
const crypto = require('node:crypto');
const path = require('node:path');
const { authorizePathwayFill } = require('../auth/guard');
const { buildPatientBundle } = require('../vcf/bundle');
const { clinicDate } = require('./clock');
const { loadInstalled } = require('../context/content');
const { buildContext } = require('../context/builder');
const { evaluate } = require('../context/engine');
const { enginePathwayInput } = require('../pathways/engine-steps');
const { pathwayQuestionnaire, pathwayResponse, PathwayError } = require('../pathways/questionnaire');
const { savedResponses, answersOf, saveBody } = require('./pathway-forms');
const S = require('../store/resources');

const PATHWAY_ID = /^[A-Za-z0-9.-]{1,64}$/;
const DEFAULT_DIR = path.join(__dirname, '..', '..', 'content', 'installed');
const fail = (res, status, code, error) => res.status(status).json({ code, error });

function encounterPathwayFormRoutes(pool, opts = {}) {
  const dir = opts.contentDir || process.env.EMR_CONTENT_DIR || DEFAULT_DIR;
  const demo = opts.demo !== undefined ? opts.demo : process.env.EMR_CONTEXT_DEMO === '1';
  const logger = opts.logger || console;

  // Permission first (so a role that may not fill learns nothing about which encounters exist), then the encounter.
  async function openEncounter(req) {
    const found = await pool.query("SELECT patient_id, status FROM emr.current WHERE type = 'Encounter' AND id = $1", [req.params.id]);
    const encounter = found.rows[0];
    await authorizePathwayFill(pool, req.user, encounter && encounter.patient_id);
    if (!encounter || encounter.status !== 'active') throw new S.NotFoundError('no such encounter');
    return encounter.patient_id;
  }

  // Asks the engine which pathways it suggests for this patient. Sends the reply itself and returns null when there is no form to use.
  async function formFor(req, res, patientId, pathwayId) {
    const bundle = await buildPatientBundle(pool, req.user, patientId);
    let out;
    try { out = evaluate(buildContext(bundle, { patientId, asOf: clinicDate() }), loadInstalled(dir), { demo }); } catch (e) {
      logger.error('context unavailable: ' + e.message);       // the detail can name server paths, so it stays in the log
      res.json({ status: 'unavailable', reason: 'the content or the engine is not available' }); return null;
    }
    if (out.status !== 'ok') { res.json({ status: out.status, reason: out.reason || 'the engine could not judge from this record' }); return null; }
    const entry = out.pathways.find((p) => p.id === pathwayId);
    if (!entry) { fail(res, 404, 'NOT_FOUND', 'this pathway is not suggested for this encounter now'); return null; }
    try {
      return { patientId, pathway: entry, questionnaire: pathwayQuestionnaire(enginePathwayInput(entry)) };
    } catch (e) {
      if (!(e instanceof PathwayError)) throw e;
      fail(res, 422, 'PATHWAY_UNUSABLE', e.message); return null;
    }
  }

  return (api) => {
    api.get('/encounters/:id/pathway-form', async (req, res) => {
      const patientId = await openEncounter(req);
      const { pathwayId } = req.query;
      if (typeof pathwayId !== 'string' || !PATHWAY_ID.test(pathwayId)) throw new S.ValidationError('pathwayId must be 1 to 64 letters, digits, "." or "-"');
      const f = await formFor(req, res, patientId, pathwayId);
      if (!f) return;
      res.json({ status: 'ok', encounterId: req.params.id, pathwayId, pathwayVersion: f.pathway.version, questionnaire: f.questionnaire,
        saved: await savedResponses(pool, f.patientId, f.questionnaire.id, req.params.id) });
    });

    api.post('/encounters/:id/pathway-form/save', async (req, res) => {
      const patientId = await openEncounter(req);
      const { pathwayId, pathwayVersion, answers, replaces } = saveBody(req.body);
      const f = await formFor(req, res, patientId, pathwayId);
      if (!f) return;
      const encounterId = req.params.id;
      if (f.pathway.version !== pathwayVersion) throw new S.ConflictError(`the pathway is now version ${f.pathway.version}; open the form again`);
      let response;
      try {
        response = pathwayResponse(f.questionnaire, answers, { patientId, authored: new Date().toISOString() });
      } catch (e) {
        if (e instanceof PathwayError) return fail(res, 422, 'BAD_ANSWER', e.message);
        throw e;
      }
      let old;
      if (replaces) {
        old = (await savedResponses(pool, patientId, f.questionnaire.id, encounterId)).find((x) => x.responseId === replaces.responseId);
        if (!old) return fail(res, 404, 'NOT_FOUND', 'this encounter has no saved answers of this pathway with that id');
        if (old.version !== replaces.version) throw new S.ConflictError(`the saved answers are at version ${old.version}; open the form again`);
        if (answersOf(old.item) === answersOf(response.item)) return res.json({ status: 'unchanged', responseId: old.responseId, version: old.version });
      }
      const qr = { ...response, id: old ? old.responseId : crypto.randomUUID(), status: old ? 'amended' : 'completed', encounter: { reference: 'Encounter/' + encounterId } };
      const provenance = { resourceType: 'Provenance', id: crypto.randomUUID(), recorded: qr.authored,
        target: [{ reference: 'Patient/' + patientId }, { reference: 'QuestionnaireResponse/' + qr.id }, { reference: 'Encounter/' + encounterId }],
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

module.exports = { encounterPathwayFormRoutes };
