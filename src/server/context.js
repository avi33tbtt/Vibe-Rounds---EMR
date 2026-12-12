'use strict';
// S14.07: GET /api/encounters/:id/context -> what to capture and which pathway to suggest. Writes nothing. PROTOTYPE. Synthetic data only.
//   Doctor and nurse, one audit row per call (context.read) besides the record reads. 404 for an unknown or entered-in-error encounter.
//   Content or engine down: 200 { status: 'unavailable', reason }, never an empty "nothing to do".
//   env EMR_CONTENT_DIR (installed content, default content/installed); EMR_CONTEXT_DEMO=1 shows draft content (D-14d, off by default).
const path = require('node:path');
const { authorizeContext } = require('../auth/guard');
const S = require('../store/resources');
const { buildPatientBundle } = require('../vcf/bundle');
const { clinicDate } = require('./clock');
const { loadInstalled } = require('../context/content');
const { buildContext } = require('../context/builder');
const { evaluate } = require('../context/engine');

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
  };
}

module.exports = { contextRoutes };
