'use strict';
// S8.12c2 (E7.1): holds a checked FHIR Bundle as staged items (emr.import_batch and emr.import_item, migration 0009). PROTOTYPE. Synthetic data only. Not for clinical use.
//   stage(client, { bundle, stagedBy }) -> { batchId, entryCount, checksum, sourcePatientId, unmapped }
//     runs checkBundle first (src/import/check-bundle.js); a bad Bundle throws ValidationError with every reason (problems) and stores nothing.
//     Batch and items go in one transaction. No record is created: emr.resource, emr.current and the outbox are never touched.
//   items(client, batchId) -> [{ entry, type, id, state, resource, decidedBy, decidedAt }] by entry; null when there is no such batch
// No permission check here (the route will use a guard, S8.12c3). Call on a connection that is not already inside a transaction.
const crypto = require('node:crypto');
const { checkBundle } = require('../import/check-bundle');
const { ValidationError } = require('./resources');

async function stage(client, { bundle, stagedBy } = {}) {
  if (typeof stagedBy !== 'string' || !stagedBy.trim()) throw new ValidationError('stagedBy must be the name of the person staging');
  const r = checkBundle(bundle);
  if (!r.ok) {
    const msgs = r.problems.map((p) => (p.resource ? `${p.resource}: ` : '') + p.message);
    throw new ValidationError(`the Bundle was refused: ${msgs.length} problem(s)`, msgs);
  }
  const checksum = crypto.createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
  const source = bundle.entry.find((e) => e.resource.resourceType === 'Patient').resource.id;
  try {
    await client.query('BEGIN');
    const b = await client.query(
      'INSERT INTO emr.import_batch (source_patient_id, entry_count, checksum, staged_by) VALUES ($1, $2, $3, $4) RETURNING id',
      [source, bundle.entry.length, checksum, stagedBy]);
    const batchId = String(b.rows[0].id);
    for (const x of r.resources) {
      await client.query(
        'INSERT INTO emr.import_item (batch_id, entry, resource_type, resource_id, resource) VALUES ($1, $2, $3, $4, $5)',
        [batchId, x.entry, x.type, x.id, JSON.stringify(bundle.entry[x.entry].resource)]);
    }
    await client.query('COMMIT');
    return { batchId, entryCount: bundle.entry.length, checksum, sourcePatientId: source, unmapped: r.unmapped };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

async function items(client, batchId) {
  const b = await client.query('SELECT 1 FROM emr.import_batch WHERE id = $1', [batchId]);
  if (!b.rows.length) return null;
  const r = await client.query('SELECT entry, resource_type, resource_id, state, resource, decided_by, decided_at FROM emr.import_item WHERE batch_id = $1 ORDER BY entry', [batchId]);
  return r.rows.map((x) => ({ entry: x.entry, type: x.resource_type, id: x.resource_id, state: x.state, resource: x.resource, decidedBy: x.decided_by, decidedAt: x.decided_at }));
}

module.exports = { stage, items };
