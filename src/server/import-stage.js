'use strict';
// S8.12c3 (E7.1): POST /api/import/stage. PROTOTYPE. Synthetic data only. Not for clinical use.
//   body: a FHIR `collection` Bundle (S12.16: this route takes up to 10 MB, see src/import/limits.js; every other route keeps 1 MB)   doctor only (`chart.import`, one audit row per call, refusals too)
//   S12.17b: the file is converted first (src/import/convert-bundle.js: transaction, batch, searchset or collection; references and ids made usable). Optional `?patient=ID` picks one Patient of a file that holds several.
//   S12.18: what is left out is reported, never dropped silently (src/import/left-out.js): types this import does not take (Practitioner, Organization, Claim, ...) and resources with an ICD coding (E-06).
//   201 { batch: { id, entryCount, checksum, sourcePatientId }, unmapped: [{ entry, resource, path }], changes: [{ entry, message }], leftOut: { total, byType, items: [{ resource, reason }] } }   the converted Bundle, without what was left out, is held as staged items; `changes` lists what the converter changed (at most 200; entry numbers are those of the file); `unmapped` are text-only codes (entry numbers are those of the staged Bundle)
//   409 { code: 'CHOOSE_PATIENT', error, choose: [{ id, name }], changes }   the file holds several Patients and none was chosen (or the chosen one is not in it); nothing is stored
//   400 { code: 'INVALID', error, problems: [text], changes, leftOut? }   the Bundle could not be converted or failed a check; every reason is listed (at most 200) and nothing is stored
//   400 { code: 'NOTHING_TO_IMPORT', error, problems: [], changes, leftOut }   every item of the file was left out; nothing is stored
//   GET  /api/import/batches                              200 { batches: [...] } newest first, with how many items are staged, accepted, rejected
//   GET  /api/import/batches/:id/items                    200 { batch: id, items: [{ entry, type, id, state, resource, decidedBy, decidedAt }] }; 404 no such batch
//   POST /api/import/batches/:id/items/:entry/accept      200 { type, id, provenanceId }  the record is written under a NEW EMR id (S8.12d1)
//   POST /api/import/batches/:id/items/:entry/reject      200 { type, id }                nothing is written
//   POST /api/import/batches/:id/accept-all              200 { accepted, failed: [{ entry, type, id, error }], remaining }   S21.05a: accepts every staged item (Patient first); a failed item stays staged with its reason
//   All of these: doctor only (`chart.import`, one audit row per call, refusals too, role checked first). An item already decided, or one that needs another
//   item to be accepted first, gives 409 with the reason; no such item gives 404.
// Staging creates NO record: nothing reaches the chart, the outbox or the feed. Accepting an item is S8.12d.
const { authorizeChartImport } = require('../auth/guard');
const { stage, items, batches, accept, acceptAll, reject } = require('../store/import-staging');
const { ValidationError, NotFoundError } = require('../store/resources');
const { convertBundle } = require('../import/convert-bundle');
const { splitLeftOut } = require('../import/left-out');

const BATCH = /^[1-9][0-9]{0,17}$/, ENTRY = /^(0|[1-9][0-9]{0,5})$/;
const ids = (req) => {
  if (!BATCH.test(req.params.id)) throw new ValidationError('the batch id must be a number');
  if (req.params.entry !== undefined && !ENTRY.test(req.params.entry)) throw new ValidationError('the item number must be a number');
  return { batchId: req.params.id, entry: req.params.entry === undefined ? undefined : Number(req.params.entry) };
};

const importStageRoutes = (pool) => (api) => {
  // one connection per call (staging and accepting run in transactions); the role is checked and audited first
  const run = (work) => async (req, res, next) => {
    const client = await pool.connect();
    try { await authorizeChartImport(client, req.user); res.set('Cache-Control', 'no-store'); res.json(await work(client, req)); } catch (e) { next(e); } finally { client.release(); }
  };
  api.get('/import/batches', run(async (client) => ({ batches: await batches(client) })));
  api.get('/import/batches/:id/items', run(async (client, req) => {
    const { batchId } = ids(req), it = await items(client, batchId);
    if (!it) throw new NotFoundError(`no staged batch ${batchId}`);
    return { batch: batchId, items: it };
  }));
  api.post('/import/batches/:id/accept-all', run(async (client, req) => {
    const { batchId } = ids(req);
    if (!(await items(client, batchId))) throw new NotFoundError(`no staged batch ${batchId}`);
    return acceptAll(client, req.user, { batchId });
  }));
  api.post('/import/batches/:id/items/:entry/accept', run((client, req) => accept(client, req.user, ids(req))));
  api.post('/import/batches/:id/items/:entry/reject', run((client, req) => reject(client, req.user, ids(req))));
  api.post('/import/stage', async (req, res, next) => {
    const client = await pool.connect();                  // one connection: staging runs in a transaction
    let changes = [], leftOut;
    try {
      await authorizeChartImport(client, req.user);     // role first, so a refused role learns nothing about the file
      const patient = typeof req.query.patient === 'string' && req.query.patient ? req.query.patient.slice(0, 200) : undefined;
      const conv = convertBundle(req.body, { patient });
      changes = conv.changes.slice(0, 200);
      res.set('Cache-Control', 'no-store');
      if (conv.choose) return res.status(409).json({ code: 'CHOOSE_PATIENT', error: conv.problems[0].message, choose: conv.choose, changes });
      if (!conv.ok) return res.status(400).json({ code: 'INVALID', error: 'the file cannot be imported', problems: conv.problems.map((x) => x.message), changes });
      const split = splitLeftOut(conv.bundle);
      leftOut = split.leftOut;
      if (!split.bundle.entry.length) return res.status(400).json({ code: 'NOTHING_TO_IMPORT', error: 'nothing in the file can be imported: every item was left out', problems: [], changes, leftOut });
      const r = await stage(client, { bundle: split.bundle, stagedBy: req.user.username });
      res.status(201).json({ batch: { id: r.batchId, entryCount: r.entryCount, checksum: r.checksum, sourcePatientId: r.sourcePatientId }, unmapped: r.unmapped, changes, leftOut });
    } catch (e) {
      if (e && e.name === 'ValidationError') return res.status(400).json({ code: 'INVALID', error: e.message, problems: (e.problems || []).slice(0, 200), changes, leftOut });
      next(e);
    } finally { client.release(); }
  });
};

module.exports = { importStageRoutes };
