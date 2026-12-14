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
//   version of the same QuestionnaireResponse (never an overwrite) and each save adds one Provenance. No Observation for a status alone: a step status is not a
//   measurement. S14.09c: body may carry `values` { <step id>: { elementId, value, effective? } }; each is recorded through the S14.04 writer
//   (prepareElement) in the same transaction as the response, so all is saved or nothing; the step is then completed. 422 BAD_VALUE otherwise. The same Questionnaire and response builders as S12.10 are used, unchanged.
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
const { prepareElement } = require('../context/writer');
const { pathwayQuestionnaire, pathwayResponse, PathwayError } = require('../pathways/questionnaire');
const { pick } = require('../context/engine');
const { savedResponses, answersOf, saveBody } = require('./pathway-forms');
const S = require('../store/resources');

const PATHWAY_ID = /^[A-Za-z0-9.-]{1,64}$/;
const DEFAULT_DIR = path.join(__dirname, '..', '..', 'content', 'installed');
const VALUE_KEYS = ['elementId', 'value', 'effective'];
// S25.03: optional publisher, only to tell apart two publishers' items of the same id
const publisherOf = (v) => {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9-]{1,31}$|^unknown$/.test(v)) throw new S.ValidationError('publisher must be a plain publisher id');
  return v;
};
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

  // S14.09c: `values` = { <step id>: { elementId, value, effective? } }. Checks the shape only; the steps are checked against the pathway later.
  function valuesOf(v) {
    if (v === undefined) return {};
    const bad = (m) => { throw new S.ValidationError(m); };
    if (!v || typeof v !== 'object' || Array.isArray(v)) bad('values must be an object of step id to { elementId, value, effective? }');
    for (const x of Object.values(v)) {
      if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).some((k) => !VALUE_KEYS.includes(k)) || typeof x.elementId !== 'string' || !PATHWAY_ID.test(x.elementId)) bad('each value must be { elementId, value, effective? }');
    }
    return v;
  }

  // Asks the engine which pathways it suggests for this patient. Sends the reply itself and returns null when there is no form to use.
  async function formFor(req, res, patientId, pathwayId, publisher) {
    const bundle = await buildPatientBundle(pool, req.user, patientId);
    let out, content;
    try { content = loadInstalled(dir); out = evaluate(buildContext(bundle, { patientId, asOf: clinicDate() }), content, { demo }); } catch (e) {
      logger.error('context unavailable: ' + e.message);       // the detail can name server paths, so it stays in the log
      res.json({ status: 'unavailable', reason: 'the content or the engine is not available' }); return null;
    }
    if (out.status !== 'ok') { res.json({ status: out.status, reason: out.reason || 'the engine could not judge from this record' }); return null; }
    const found = pick(out.pathways, pathwayId, publisher);
    if (found.ambiguous) { fail(res, 409, 'AMBIGUOUS', `this pathway is offered by more than one publisher (${found.publishers.join(', ')}); say which with publisher`); return null; }
    const entry = found.item;
    if (!entry) { fail(res, 404, 'NOT_FOUND', 'this pathway is not suggested for this encounter now'); return null; }
    try {
      return { patientId, content, pathway: entry, questionnaire: pathwayQuestionnaire(enginePathwayInput(entry)) };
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
      const f = await formFor(req, res, patientId, pathwayId, publisherOf(req.query.publisher));
      if (!f) return;
      res.json({ status: 'ok', encounterId: req.params.id, pathwayId, pathwayVersion: f.pathway.version, questionnaire: f.questionnaire,
        saved: await savedResponses(pool, f.patientId, f.questionnaire.id, req.params.id) });
    });

    api.post('/encounters/:id/pathway-form/save', async (req, res) => {
      const patientId = await openEncounter(req);
      const { values: rawValues, publisher: rawPublisher, ...rest } = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : { _: 1 };
      const { pathwayId, pathwayVersion, answers: given, replaces } = saveBody(rest);
      const values = valuesOf(rawValues);
      const f = await formFor(req, res, patientId, pathwayId, publisherOf(rawPublisher));
      if (!f) return;
      const encounterId = req.params.id;
      if (f.pathway.version !== pathwayVersion) throw new S.ConflictError(`the pathway is now version ${f.pathway.version}; open the form again`);
      // S14.09c: a step that records an element is completed by that value. Every check is done here, before anything is written.
      const answers = { ...given }, prepared = [];
      const client = await pool.connect();
      try {
        for (const [stepId, v] of Object.entries(values)) {
          const step = (f.pathway.steps || []).find((st) => st.id === stepId);
          if (!step) return fail(res, 422, 'BAD_VALUE', `"${stepId}" is not a step of this pathway`);
          if (!step.elements.some((e) => e.id === v.elementId)) return fail(res, 422, 'BAD_VALUE', `step ${stepId} does not record ${v.elementId}`);
          if (answers[stepId] !== undefined && answers[stepId] !== 'completed') return fail(res, 422, 'BAD_VALUE', `step ${stepId} records a value, so it is completed, not ${answers[stepId]}`);
          const item = f.content.find((c) => c.type === 'encyclopedia-element' && c.id === v.elementId && (c.publisher || undefined) === (f.pathway.publisher || undefined));
          if (!item) return fail(res, 422, 'BAD_VALUE', `${v.elementId} is not installed`);
          answers[stepId] = 'completed';
          try {
            prepared.push(await prepareElement(client, req.user, { patientId, encounterId: req.params.id, element: item.json, value: v.value, effective: v.effective }));
          } catch (e) { if (e instanceof S.ValidationError) return fail(res, 422, 'BAD_VALUE', e.message); throw e; }
        }
      } finally { client.release(); }
      const extra = prepared.flatMap((x) => x.resources);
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
        if (!prepared.length && answersOf(old.item) === answersOf(response.item)) return res.json({ status: 'unchanged', responseId: old.responseId, version: old.version });
      }
      const qr = { ...response, id: old ? old.responseId : crypto.randomUUID(), status: old ? 'amended' : 'completed', encounter: { reference: 'Encounter/' + encounterId } };
      const provenance = { resourceType: 'Provenance', id: crypto.randomUUID(), recorded: qr.authored,
        target: [{ reference: 'Patient/' + patientId }, { reference: 'QuestionnaireResponse/' + qr.id }, { reference: 'Encounter/' + encounterId }],
        agent: [{ who: { display: req.user.username } }] };
      const db = await pool.connect();                              // one connection: the write is one transaction
      try {
        if (old) await S.amendAndCreate(db, req.user, qr, [provenance, ...extra], { expectedVersion: old.version });
        else await S.createAll(db, req.user, [qr, provenance, ...extra]);
      } finally { db.release(); }
      res.status(201).json({ status: 'saved', responseId: qr.id, version: old ? old.version + 1 : 1, provenanceId: provenance.id, observations: prepared.map((x) => x.id) });
    });
  };
}

module.exports = { encounterPathwayFormRoutes };
