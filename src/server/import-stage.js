'use strict';
// S8.12c3 (E7.1): POST /api/import/stage. PROTOTYPE. Synthetic data only. Not for clinical use.
//   body: a FHIR `collection` Bundle (the JSON body limit of the API, 1 MB, applies)   doctor only (`chart.import`, one audit row per call, refusals too)
//   201 { batch: { id, entryCount, checksum, sourcePatientId }, unmapped: [{ entry, resource, path }] }   the Bundle is held as staged items
//   400 { code: 'INVALID', error, problems: [text] }   the Bundle failed a check; every reason is listed (at most 200) and nothing is stored
// Staging creates NO record: nothing reaches the chart, the outbox or the feed. Accepting an item is S8.12d.
const { authorizeChartImport } = require('../auth/guard');
const { stage } = require('../store/import-staging');

const importStageRoutes = (pool) => (api) => {
  api.post('/import/stage', async (req, res, next) => {
    const client = await pool.connect();                  // one connection: staging runs in a transaction
    try {
      await authorizeChartImport(client, req.user);     // role first, so a refused role learns nothing about the file
      const r = await stage(client, { bundle: req.body, stagedBy: req.user.username });
      res.set('Cache-Control', 'no-store');
      res.status(201).json({ batch: { id: r.batchId, entryCount: r.entryCount, checksum: r.checksum, sourcePatientId: r.sourcePatientId }, unmapped: r.unmapped });
    } catch (e) {
      if (e && e.name === 'ValidationError') return res.status(400).json({ code: 'INVALID', error: e.message, problems: (e.problems || []).slice(0, 200) });
      next(e);
    } finally { client.release(); }
  });
};

module.exports = { importStageRoutes };
