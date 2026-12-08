'use strict';
// S3.04c (E3.3, part c): rebuild the analytics feed from the private record. PROTOTYPE. Synthetic data only. Not for clinical use.
//   rebuildFeed(client, { key, roles, limit }) -> { cleared, projected: { processed, failed, deleted }, granted }
// The feed is disposable (PLAN 4.2): a batch delete in an analytics app, a changed feed key or a bug fix is cured by emptying the nine feed tables and
// projecting the latest version of every resource again, from emr.resource (never from the feed). Order, fail closed:
//   1. the feed key is checked first; with no valid key NOTHING is touched;
//   2. ensureFeed (makes a missing table), then in ONE transaction: TRUNCATE the nine tables and mark the outbox row of each current version as waiting
//      again, so a crash after this point leaves the work queued and an ordinary projectPending finishes it;
//   3. projectPending in batches until nothing is waiting (rows that fail stay recorded in emr.outbox, `failed` counts them);
//   4. grantFeed, only when `roles` is given or EMR_FEED_READERS is set (TRUNCATE keeps existing grants; a table made new in step 2 has none).
// Call on a connection that is not inside a transaction.
const { ensureFeed, FEED_TABLES } = require('./schema');
const { projectPending } = require('./project');
const { grantFeed } = require('./grants');
const { pseudonym } = require('./deidentify');

async function rebuildFeed(client, { key = process.env.EMR_FEED_KEY, roles, limit = 1000 } = {}) {
  pseudonym(key, 'Patient', 'check');                                   // throws feed-key-missing before anything is changed
  await ensureFeed(client);
  let cleared = 0;
  try {
    await client.query('BEGIN');
    for (const t of FEED_TABLES) cleared += +(await client.query(`SELECT count(*) n FROM ${t}`)).rows[0].n;
    await client.query(`TRUNCATE ${FEED_TABLES.join(', ')}`);
    await client.query(`UPDATE emr.outbox o SET processed_at = NULL, attempts = 0, last_error = NULL
        FROM emr.current c WHERE c.type = o.type AND c.id = o.id AND c.version = o.version`);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
  const projected = { processed: 0, failed: 0, deleted: 0 };
  for (;;) {
    const r = await projectPending(client, { key, limit });
    projected.processed += r.processed; projected.failed += r.failed; projected.deleted += r.deleted;
    if (r.processed === 0) break;                                       // nothing more, or only rows that keep failing
  }
  const want = roles || ((process.env.EMR_FEED_READERS || '').trim() ? undefined : null);
  const granted = want === null ? [] : await grantFeed(client, want === undefined ? {} : { roles: want });
  return { cleared, projected, granted };
}

module.exports = { rebuildFeed };
