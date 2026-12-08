'use strict';
// Applies the numbered .sql files in migrations/ in order, each in one transaction, and records each file's sha256
// in emr.schema_migrations. A file that was applied and has since changed is refused: a change is a new file.
// Takes a connected `pg` client, so this module needs no dependency. PROTOTYPE. Synthetic data only.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DEFAULT_DIR = path.join(__dirname, '..', '..', 'migrations');
const NAME = /^\d{4}_[a-z0-9_]+\.sql$/;

async function migrate(client, dir = DEFAULT_DIR) {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const f of files) if (!NAME.test(f)) throw new Error('migration name must look like 0001_name.sql: ' + f);
  await client.query('CREATE SCHEMA IF NOT EXISTS emr');
  await client.query(`CREATE TABLE IF NOT EXISTS emr.schema_migrations (
    name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
  await client.query('SELECT pg_advisory_lock(7203001)');
  const applied = [];
  try {
    const done = new Map((await client.query('SELECT name, sha256 FROM emr.schema_migrations')).rows.map(r => [r.name, r.sha256]));
    for (const f of files) {
      const sql = fs.readFileSync(path.join(dir, f), 'utf8');
      const sha = crypto.createHash('sha256').update(sql).digest('hex');
      if (done.has(f)) {
        if (done.get(f) !== sha) throw new Error('migration ' + f + ' was applied and has changed; add a new file instead');
        continue;
      }
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO emr.schema_migrations (name, sha256) VALUES ($1, $2)', [f, sha]);
        await client.query('COMMIT');
      } catch (e) { await client.query('ROLLBACK'); throw e; }
      applied.push(f);
    }
  } finally { await client.query('SELECT pg_advisory_unlock(7203001)'); }
  return applied;
}

module.exports = { migrate, DEFAULT_DIR };
