'use strict';
// S3.02b (E3.1): create the analytics feed tables public.fhir_{patient,encounter,observation,diagnosis,procedure,immunization,
// medication,allergy,organization}_emr from the VENDORED case-app DDL (vendor/case-schema.js, batchDdl('emr')). PROTOTYPE. Synthetic data only.
// Nothing here writes the DDL by hand: a changed column in the case app shows up as a failed vendor test, not as a silent difference.
// CREATE ... IF NOT EXISTS, so running it again changes nothing. The feed is disposable (PLAN 4.2): it can be dropped and rebuilt (S3.04).
// Grants to vibe_readonly are in grants.js (S3.04b). Call on a connection that is not inside a transaction.
const { FHIR_TABLES, ORG_TABLE, batchDdl } = require('../../vendor/case-schema');

const FEED_SUFFIX = 'emr';                                   // the suffix reserved for the EMR (PLAN E-07, integration.md section 4)
const feedTable = (base) => `${base}_${FEED_SUFFIX}`;
const FEED_TABLES = Object.freeze([...FHIR_TABLES.map(t => feedTable(t.tbl)), feedTable(ORG_TABLE)]);

async function ensureFeed(client) {
  try {
    await client.query('BEGIN');
    for (const sql of batchDdl(FEED_SUFFIX)) await client.query(sql);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
  return FEED_TABLES.slice();
}

module.exports = { ensureFeed, FEED_SUFFIX, FEED_TABLES, feedTable };
