'use strict';
// S3.02c (E3.1): the projector. Reads the waiting rows of emr.outbox, takes the LATEST stored version of each resource, maps it with the
// VENDORED case-app mapResource and upserts it into its public.fhir_*_emr table (ingestion_batch_id 'emr'), then marks the outbox row processed.
// PROTOTYPE. Synthetic data only. Not for clinical use.
//   projectPending(client, { limit = 1000, maxAttempts = 5, key = process.env.EMR_FEED_KEY }) -> { processed, failed, deleted }
// One transaction per outbox row: the feed write and the processed mark happen together. A row that fails is rolled back, its attempts and
// last_error are recorded, and the others carry on; it is tried again on the next call, up to maxAttempts.
// S3.03b: every record is de-identified (src/feed/deidentify.js) BEFORE it is mapped, so the feed holds pseudonymous ids, the allow-listed elements and
// nothing else. The key comes from options `key` or the environment variable EMR_FEED_KEY; without a valid key nothing is read or written (fail closed).
// Not certified de-identification (PLAN section 5): real data needs ethics, legal and security review first. Blood pressure component rows are S3.04a (below); grants
// and rebuild are S3.04b and c.
// An entered-in-error latest version is never written to the feed: the feed row with that resource id, if an earlier version made one, is deleted
// (PLAN 4.2); for an Observation its derived component rows go too (S3.04a). Call on a connection that is not inside a transaction.
const { mapResource, DEFS, upsertSet, safeJson } = require('../../vendor/case-map');
const { FEED_SUFFIX, feedTable } = require('./schema');
const { deidentify, pseudonym, FEED_KEY_MIN } = require('./deidentify');

const BATCH_ID = FEED_SUFFIX;                                    // 'emr' (integration.md section 4)

function upsertSql(key) {
  const d = DEFS[key];
  return `INSERT INTO ${feedTable(d.tbl)} (${d.cols.join(', ')}) VALUES (${d.cols.map((_, i) => '$' + (i + 1)).join(', ')})
    ON CONFLICT (fhir_resource_id) DO UPDATE SET ${upsertSet(d)}`;
}

// Blood pressure trap (PLAN 4.2): mapResource reads only the top-level value, so a panel with components has no value. Each component that has a
// number also becomes its own Observation row, id `<parent id>-<component code>`, built from the already de-identified parent (S3.04a).
function derivedComponents(d) {
  const out = new Map();
  for (const c of Array.isArray(d.component) ? d.component : []) {
    const code = c && c.code && c.code.coding && c.code.coding[0] && c.code.coding[0].code;
    if (!code || (c.valueQuantity === undefined && c.valueInteger === undefined)) continue;
    const r = { resourceType: 'Observation', id: `${d.id}-${code}` };
    for (const k of ['meta', 'status', 'category', 'subject', 'effectiveDateTime', 'issued']) if (d[k] !== undefined) r[k] = d[k];
    r.code = c.code; if (c.valueQuantity !== undefined) r.valueQuantity = c.valueQuantity; if (c.valueInteger !== undefined) r.valueInteger = c.valueInteger;
    out.set(code, r);                                           // two components with one code: the last one wins
  }
  return [...out.values()];
}

// What to run for one stored version: a list of { sql, values, counted }. `counted` statements are entered-in-error deletes, whose removed rows are
// reported as `deleted`. An Observation also keeps its derived component rows in step: stale ones are removed, current ones written, and an
// entered-in-error one removes all of them.
function plan(row, feedKey) {
  const r = deidentify(row.json, { key: feedKey });             // the feed never sees the stored record, only this
  const m = mapResource(r, r.id, safeJson(r), BATCH_ID);
  if (!m) throw new Error(`${r.resourceType} has no feed table`);
  const [key, values] = m;
  const tbl = feedTable(DEFS[key].tbl), isObs = r.resourceType === 'Observation';
  const prefix = r.id + '-%';                                   // ids are `obs-<24 hex>`, so this cannot match another resource
  if (row.status === 'entered-in-error') {                      // r.id is the pseudonymous id
    const st = [{ sql: `DELETE FROM ${tbl} WHERE fhir_resource_id = $1`, values: [r.id], counted: true }];
    if (isObs) st.push({ sql: `DELETE FROM ${tbl} WHERE fhir_resource_id LIKE $1`, values: [prefix], counted: true });
    return st;
  }
  const st = [{ sql: upsertSql(key), values }];
  if (isObs) {
    const kids = derivedComponents(r);
    st.push({ sql: `DELETE FROM ${tbl} WHERE fhir_resource_id LIKE $1 AND NOT (fhir_resource_id = ANY($2::text[]))`, values: [prefix, kids.map((k) => k.id)] });
    for (const k of kids) st.push({ sql: upsertSql('observation'), values: mapResource(k, k.id, safeJson(k), BATCH_ID)[1] });
  }
  return st;
}

async function projectPending(client, { limit = 1000, maxAttempts = 5, key = process.env.EMR_FEED_KEY } = {}) {
  pseudonym(key, 'Patient', 'check');                            // refuses a missing or short key before anything is read (error code feed-key-missing)
  if (!Number.isInteger(limit) || limit < 1) throw new Error('limit must be a whole number, 1 or more');
  const waiting = (await client.query(
    `SELECT o.seq, r.json, r.status FROM emr.outbox o
       JOIN emr.current c ON c.type = o.type AND c.id = o.id
       JOIN emr.resource r ON r.type = c.type AND r.id = c.id AND r.version = c.version
      WHERE o.processed_at IS NULL AND o.attempts < $2 ORDER BY o.seq LIMIT $1`, [limit, maxAttempts])).rows;
  const out = { processed: 0, failed: 0, deleted: 0 };
  for (const row of waiting) {
    try {
      const p = plan(row, key);
      await client.query('BEGIN');
      let removed = 0;
      for (const st of p) { const res = await client.query(st.sql, st.values); if (st.counted) removed += res.rowCount; }
      await client.query('UPDATE emr.outbox SET processed_at = now(), attempts = attempts + 1, last_error = NULL WHERE seq = $1', [row.seq]);
      await client.query('COMMIT');
      out.processed++; out.deleted += removed;                       // rows really removed, not statements run
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      await client.query('UPDATE emr.outbox SET attempts = attempts + 1, last_error = $2 WHERE seq = $1', [row.seq, String(e.message).slice(0, 500)]);
      out.failed++;
    }
  }
  return out;
}

module.exports = { projectPending, BATCH_ID, FEED_KEY_MIN };
