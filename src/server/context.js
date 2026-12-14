'use strict';
// S14.07: GET /api/encounters/:id/context -> what to capture and which pathway to suggest. Writes nothing. PROTOTYPE. Synthetic data only.
//   Doctor and nurse, one audit row per call (context.read) besides the record reads. 404 for an unknown or entered-in-error encounter.
//   Content or engine down: 200 { status: 'unavailable', reason }, never an empty "nothing to do".
//   S14.08a: POST /api/encounters/:id/elements  body { elementId, value, effective? } -> 201 { id, provenanceId, context }.
//   Doctor and nurse (the writer checks create on Observation, and on Condition for a symptom). Only an element the checklist asks for now can be
//   saved (409 otherwise, so a draft element stays hidden outside demo mode, D-14d). Bad value 422, nothing stored. The reply carries the fresh
//   context, so the screen refreshes from one call. Content or engine down: 503, nothing stored.
//   env EMR_CONTENT_DIR (installed content, default content/installed); EMR_CONTEXT_DEMO=1 shows draft content (D-14d, off by default).
const path = require('node:path');
const { authorizeContext } = require('../auth/guard');
const S = require('../store/resources');
const { buildPatientBundle } = require('../vcf/bundle');
const { clinicDate } = require('./clock');
const { loadInstalled } = require('../context/content');
const { buildContext } = require('../context/builder');
const { evaluate, pick } = require('../context/engine');
const { writeElement } = require('../context/writer');
const { authorize } = require('../auth/guard');

const BODY_KEYS = ['elementId', 'value', 'effective', 'publisher'];   // S25.03: publisher is optional; it is needed only when two publishers offer the same element id
const PUBLISHER = /^[a-z0-9][a-z0-9-]{1,31}$|^unknown$/;
const ELEMENT_ID = /^[A-Za-z0-9.-]{1,64}$/;
const bodyOf = (b) => {
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => !BODY_KEYS.includes(k)) || typeof b.elementId !== 'string' || !ELEMENT_ID.test(b.elementId)) {
    throw new S.ValidationError('the body must be { elementId, value, effective?, publisher? }');
  }
  if (b.publisher !== undefined && (typeof b.publisher !== 'string' || !PUBLISHER.test(b.publisher))) throw new S.ValidationError('publisher must be a plain publisher id');
  return b;
};

const DEFAULT_DIR = path.join(__dirname, '..', '..', 'content', 'installed');

function contextRoutes(pool, opts = {}) {
  const dir = opts.contentDir || process.env.EMR_CONTENT_DIR || DEFAULT_DIR;
  const demo = opts.demo !== undefined ? opts.demo : process.env.EMR_CONTEXT_DEMO === '1';
  const logger = opts.logger || console;
  return (api) => {
    api.get('/encounters/:id/context', async (req, res) => {
      const found = await pool.query("SELECT patient_id, status FROM emr.current WHERE type = 'Encounter' AND id = $1", [req.params.id]);
      const encounter = found.rows[0];
      // Permission first, so a role that may not ask learns nothing about which encounters exist.
      await authorizeContext(pool, req.user, encounter && encounter.patient_id);
      if (!encounter || encounter.status !== 'active') throw new S.NotFoundError('no such encounter');
      const patientId = encounter.patient_id;
      const bundle = await buildPatientBundle(pool, req.user, patientId);
      const ids = { encounterId: req.params.id, patientId };
      try {
        const result = evaluate(buildContext(bundle, { patientId, asOf: clinicDate() }), loadInstalled(dir), { demo });
        res.json({ ...ids, ...result });
      } catch (e) {
        logger.error('context unavailable: ' + e.message);       // the detail can name server paths, so it stays in the log
        res.json({ ...ids, status: 'unavailable', reason: 'the content or the engine is not available' });
      }
    });

    api.post('/encounters/:id/elements', async (req, res) => {
      const found = await pool.query("SELECT patient_id, status FROM emr.current WHERE type = 'Encounter' AND id = $1", [req.params.id]);
      const encounter = found.rows[0];
      await authorize(pool, req.user, 'create', 'Observation', { patientId: encounter && encounter.patient_id });
      if (!encounter || encounter.status !== 'active') throw new S.NotFoundError('no such encounter');
      const body = bodyOf(req.body), patientId = encounter.patient_id;
      const bundle = await buildPatientBundle(pool, req.user, patientId);
      let content, asked;
      const ask = () => evaluate(buildContext(bundle, { patientId, asOf: clinicDate() }), content, { demo });
      try { content = loadInstalled(dir); asked = ask(); } catch (e) {
        logger.error('context unavailable: ' + e.message);
        return res.status(503).json({ error: { code: 'CONTEXT_UNAVAILABLE', message: 'the content or the engine is not available' } });
      }
      if (asked.status !== 'ok') return res.status(503).json({ error: { code: 'CONTEXT_UNAVAILABLE', message: asked.reason || 'the engine could not judge from this record' } });
      const found1 = pick(asked.elements, body.elementId, body.publisher);
      if (found1.ambiguous) return res.status(409).json({ error: { code: 'AMBIGUOUS', message: `this element is offered by more than one publisher (${found1.publishers.join(', ')}); say which with publisher` } });
      const wanted = found1.item;
      if (!wanted) return res.status(409).json({ error: { code: 'NOT_ASKED', message: 'this element is not asked for in this encounter now' } });
      const item = content.find((c) => c.type === 'encyclopedia-element' && c.id === wanted.id && c.version === wanted.version && (c.publisher || undefined) === (wanted.publisher || undefined));
      const client = await pool.connect();
      let saved;
      try { saved = await writeElement(client, req.user, { patientId, encounterId: req.params.id, element: item.json, value: body.value, effective: body.effective }); }
      catch (e) { if (e instanceof S.ValidationError) return res.status(422).json({ error: { code: 'BAD_VALUE', message: e.message } }); throw e; }   // a bad value is 422, as the header says
      finally { client.release(); }
      // The record changed, so the checklist is worked out again from the saved data.
      const fresh = await buildPatientBundle(pool, req.user, patientId);
      const context = evaluate(buildContext(fresh, { patientId, asOf: clinicDate() }), content, { demo });
      res.status(201).json({ ...saved, context: { encounterId: req.params.id, patientId, ...context } });
    });
  };
}

module.exports = { contextRoutes };
