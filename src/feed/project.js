'use strict';
// S3.02c (E3.1): the projector. Reads the waiting rows of emr.outbox, takes the LATEST stored version of each resource, maps it with the
// VENDORED case-app mapResource and upserts it into its public.fhir_*_emr table (ingestion_batch_id 'emr'), then marks the outbox row processed.
// PROTOTYPE. Synthetic data only. Not for clinical use.
//   projectPending(client, { limit = 1000, maxAttempts = 5 }) -> { processed, failed, deleted }
// One transaction per outbox row: the feed write and the processed mark happen together. A row that fails is rolled back, its attempts and
// last_error are recorded, and the others carry on; it is tried again on the next call, up to maxAttempts.
// NOT DONE HERE, by design, so DO NOT USE WITH REAL DATA: the record goes into the feed as it is, with the real patient id and the whole resource
// as json_content. De-identification is S3.03 and must be done before any real use. Blood pressure component rows, grants and rebuild are S3.04.
// An entered-in-error latest version is never written to the feed: the feed row with that resource id, if an earlier version made one, is deleted
// (PLAN 4.2). S3.04 adds the derived component rows of that case. Call on a connection that is not inside a transaction.
const { mapResource, DEFS, upsertSet, safeJson } = require('../../vendor/case-map');
const { FEED_SUFFIX, feedTable } = require('./schema');

const BATCH_ID = FEED_SUFFIX;                                    // 'emr' (integration.md section 4)

function upsertSql(key) {
  const d = DEFS[key];
  return `INSERT INTO ${feedTable(d.tbl)} (${d.cols.join(', ')}) VALUES (${d.cols.map((_, i) => '$' + (i + 1)).join(', ')})
    ON CONFLICT (fhir_resource_id) DO UPDATE SET ${upsertSet(d)}`;
}

// The feed row for one stored version: { key, sql, values } to write, or { key, del } to delete.
function plan(row) {
  const r = row.json;
  const m = mapResource(r, r.id, safeJson(r), BATCH_ID);
  if (!m) throw new Error(`${r.resourceType} has no feed table`);
  const [key, values] = m;
  if (row.status === 'entered-in-error') return { key, del: `DELETE FROM ${feedTable(DEFS[key].tbl)} WHERE fhir_resource_id = $1`, values: [r.id] };
  return { key, sql: upsertSql(key), values };
}

async function projectPending(client, { limit = 1000, maxAttempts = 5 } = {}) {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('limit must be a whole number, 1 or more');
  const waiting = (await client.query(
    `SELECT o.seq, r.json, r.status FROM emr.outbox o
       JOIN emr.current c ON c.type = o.type AND c.id = o.id
       JOIN emr.resource r ON r.type = c.type AND r.id = c.id AND r.version = c.version
      WHERE o.processed_at IS NULL AND o.attempts < $2 ORDER BY o.seq LIMIT $1`, [limit, maxAttempts])).rows;
  const out = { processed: 0, failed: 0, deleted: 0 };
  for (const row of waiting) {
    try {
      const p = plan(row);
      await client.query('BEGIN');
      const res = await client.query(p.sql || p.del, p.values);
      await client.query('UPDATE emr.outbox SET processed_at = now(), attempts = attempts + 1, last_error = NULL WHERE seq = $1', [row.seq]);
      await client.query('COMMIT');
      out.processed++; if (p.del) out.deleted += res.rowCount;      // rows really removed, not statements run
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      await client.query('UPDATE emr.outbox SET attempts = attempts + 1, last_error = $2 WHERE seq = $1', [row.seq, String(e.message).slice(0, 500)]);
      out.failed++;
    }
  }
  return out;
}

module.exports = { projectPending, BATCH_ID };
