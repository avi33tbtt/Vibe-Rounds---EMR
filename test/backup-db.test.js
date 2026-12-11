'use strict';
// S8.14a: back up a database holding the four fixtures, restore it into a new one, and compare. Needs EMR_TEST_ADMIN_URL, pg_dump, pg_restore.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Client } = require('pg');
const { backup, restore, target } = require('../scripts/backup');
const { migrate } = require('../src/db/migrate');
const { makeFixtureStore } = require('./helpers/fixture-store');

const admin = process.env.EMR_TEST_ADMIN_URL;
const skip = admin ? false : 'EMR_TEST_ADMIN_URL is not set';
const urlOf = (name) => { const u = new URL(admin); u.pathname = `/${name}`; return u.toString(); };
async function withClient(url, work) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try { return await work(client); } finally { await client.end(); }
}
// Every table of every schema of ours, with a digest of all its rows.
const contents = (url) => withClient(url, async (c) => {
  const tables = (await c.query("SELECT format('%I.%I', schemaname, tablename) AS t FROM pg_tables WHERE schemaname IN ('emr', 'terminology', 'public') ORDER BY 1")).rows;
  const out = {};
  for (const { t } of tables) out[t] = (await c.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, '\n' ORDER BY x::text), '')) AS digest FROM ${t} x`)).rows[0];
  return out;
});

test('the password never goes on the command line', () => {
  const t = target('postgres://u:s3cret%40x@127.0.0.1:5432/vr', 'X');
  assert.ok(!t.args.join(' ').includes('s3cret'));
  assert.strictEqual(t.env.PGPASSWORD, 's3cret@x');
  assert.throws(() => target(undefined, 'EMR_DATABASE_URL'), /EMR_DATABASE_URL/);
});

test('a restored database equals the original, keeps its rules, and nothing existing is overwritten', { skip, timeout: 60000 }, async () => {
  const copy = `vr_bk_${process.pid}`, bad = `${copy}_bad`;
  let store;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-backup-'));
  const file = path.join(dir, 'stack.dump');
  try {
    store = await makeFixtureStore(admin);
    const source = store.dbName;
    backup(urlOf(source), file);
    assert.strictEqual(fs.statSync(file).mode & 0o077, 0, 'only the owner can read the file');
    assert.throws(() => backup(urlOf(source), file), /EEXIST/);
    await restore(urlOf(copy), file);
    const before = await contents(urlOf(source));
    assert.ok(before['emr.resource'].n > 0 && before['emr.users'].n > 0 && before['emr.audit_log'].n > 0);
    assert.deepStrictEqual(await contents(urlOf(copy)), before);
    await assert.rejects(withClient(urlOf(copy), (c) => c.query('DELETE FROM emr.resource')), 'the append-only rule came back');
    await withClient(urlOf(copy), (c) => migrate(c));   // the restored database starts like the original: no migration is refused
    await assert.rejects(restore(urlOf(copy), file), /already exists/);
    fs.writeFileSync(path.join(dir, 'bad.dump'), 'not a dump');
    await assert.rejects(restore(urlOf(bad), path.join(dir, 'bad.dump')), /pg_restore failed/);
    assert.strictEqual((await withClient(admin, (c) => c.query('SELECT 1 FROM pg_database WHERE datname = $1', [bad]))).rowCount, 0);
  } finally {
    if (store) await store.close();
    for (const name of [copy, bad]) await withClient(admin, (c) => c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
