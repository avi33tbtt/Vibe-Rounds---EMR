'use strict';
// S8.14a (E7.3): back up and restore the stack's database with pg_dump and pg_restore. PROTOTYPE. Synthetic data only. Not for clinical use.
//   node scripts/backup.js backup <file>       dumps EMR_DATABASE_URL into a NEW file that only you can read
//   node scripts/backup.js restore <file>      restores into EMR_RESTORE_URL, a database that must NOT exist yet (it is created)
// The file holds the identified record and password hashes and is NOT encrypted: keep it as carefully as the database.
// Not in the file: PostgreSQL roles (create vibe_readonly on a new server first), EMR_FEED_KEY, .env files, and app folders
// (VCF slices and Marketplace installs). The password goes to the tools in PGPASSWORD, never on a command line.
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');

// A postgres:// address -> { name, args, env } for the PostgreSQL tools.
function target(url, setting) {
  let u;
  try { u = new URL(url); } catch { throw new Error(`${setting} is not set to a postgres:// address`); }
  const name = decodeURIComponent(u.pathname.slice(1));
  if (!/^postgres(ql)?:$/.test(u.protocol) || !/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`${setting} must be a postgres:// address ending in a database name`);
  const password = u.password ? { PGPASSWORD: decodeURIComponent(u.password) } : {};
  u.password = '';
  return { name, args: ['--dbname', u.toString()], env: { ...process.env, ...password } };
}

function run(tool, args, env) {
  const r = spawnSync(tool, args, { env, encoding: 'utf8' });
  if (r.error) throw new Error(`${tool} could not be run: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${tool} failed: ${r.stderr.trim().slice(0, 500)}`);
}

function backup(url, file) {
  const t = target(url, 'EMR_DATABASE_URL');
  fs.closeSync(fs.openSync(file, 'wx', 0o600));   // refuses an existing file; the mode is set before any data goes in
  try { run('pg_dump', [...t.args, '--format=custom', '--file', file], t.env); }
  catch (e) { fs.rmSync(file, { force: true }); throw e; }
}

async function restore(url, file) {
  const t = target(url, 'EMR_RESTORE_URL');
  if (!fs.existsSync(file)) throw new Error(`no such file: ${file}`);
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    if ((await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [t.name])).rowCount) throw new Error(`database ${t.name} already exists; restore only makes a new one`);
    await client.query(`CREATE DATABASE "${t.name}"`);
    try { run('pg_restore', [...t.args, '--exit-on-error', '--single-transaction', file], t.env); }
    catch (e) { await client.query(`DROP DATABASE "${t.name}"`); throw e; }
  } finally { await client.end(); }
}

async function main([command, file]) {
  if (!['backup', 'restore'].includes(command) || !file) throw new Error('use: node scripts/backup.js backup|restore <file>');
  if (command === 'backup') backup(process.env.EMR_DATABASE_URL, file);
  else await restore(process.env.EMR_RESTORE_URL, file);
  console.log(`${command} done: ${file}`);
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { backup, restore, target };
