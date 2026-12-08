#!/usr/bin/env node
'use strict';
// npm run feed:rebuild   (S3.04c) Empties the analytics feed tables and projects every current resource again. PROTOTYPE. Synthetic data only.
// Environment: EMR_DATABASE_URL (required), EMR_FEED_KEY (required, 16 characters or more), EMR_FEED_READERS (optional, roles to grant SELECT to).
const { Client } = require('pg');
const { rebuildFeed } = require('../src/feed/rebuild');

(async () => {
  if (!process.env.EMR_DATABASE_URL) { console.error('EMR_DATABASE_URL is not set'); process.exit(2); }
  const c = new Client({ connectionString: process.env.EMR_DATABASE_URL });
  await c.connect();
  try {
    const r = await rebuildFeed(c);
    console.log(JSON.stringify(r));
    process.exitCode = r.projected.failed ? 1 : 0;
  } finally { await c.end(); }
})().catch((e) => { console.error(e.code ? `${e.code}: ${e.message}` : e.message); process.exit(2); });
