'use strict';
// S27.03b (W158): the source adapter against our EMR itself, on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { loadSources } = require('../src/interop/registry');
const { readPatient } = require('../src/interop/adapter');
const { FHIR_TYPES } = require('../src/fhir/capability');

const skip = skipReason() || false;
const config = loadSources(path.join(__dirname, '..', 'registry')).sources.get('vibe-emr');
const fixtures = path.join(__dirname, '..', 'contracts', 'fixtures');
let db, pool, srv, origin;

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { fhirRoutes } = require('../src/server/fhir');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => fhirRoutes(pool)(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  origin = `http://127.0.0.1:${srv.address().port}`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

// The connector's part: sign in, then a fetch that carries the session.
async function sourceAs(role) {
  const l = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
  const cookie = l.headers.get('set-cookie').split(';')[0];
  return { base: `${origin}/api/fhir`, fetch: (url, o) => fetch(url, { ...o, headers: { ...o.headers, cookie } }) };
}
// Compared without the server's own version stamps, which the adapter keeps in provenance.
const clinical = (r) => { const c = structuredClone(r); if (c.meta) { delete c.meta.versionId; delete c.meta.lastUpdated; delete c.meta.source; if (!Object.keys(c.meta).length) delete c.meta; } return c; };
const byKey = (list) => Object.fromEntries(list.map((r) => [`${r.resourceType}/${r.id}`, clinical(r)]));

test('every fixture patient reads back complete, with the same clinical content', { skip }, async () => {
  const source = await sourceAs('doctor');
  const files = fs.readdirSync(fixtures).filter((f) => /^pt-.*\.json$/.test(f));
  assert.strictEqual(files.length, 4);
  for (const f of files) {
    const all = JSON.parse(fs.readFileSync(path.join(fixtures, f), 'utf8')).entry.map((e) => e.resource);
    const pid = all.find((r) => r.resourceType === 'Patient').id;
    const out = await readPatient(config, pid, source);
    assert.deepStrictEqual(out.problems, [], pid);
    assert.strictEqual(out.complete, true, pid);
    assert.deepStrictEqual(byKey(out.records.map((x) => x.resource)), byKey(all.filter((r) => FHIR_TYPES.includes(r.resourceType))), pid);
    assert.ok(out.records.every((x) => x.provenance.source_id === 'vibe-emr'));
  }
});

test('a role that may not read every type gets an incomplete read, said in words', { skip }, async () => {
  const out = await readPatient(config, 'pt-fever-d', await sourceAs('lab'));
  assert.strictEqual(out.complete, false);
  assert.match(out.problems.join('; '), /Condition was not read: the server answered 403/);
  assert.ok(!out.records.some((x) => x.resource.resourceType === 'Condition'));
});
