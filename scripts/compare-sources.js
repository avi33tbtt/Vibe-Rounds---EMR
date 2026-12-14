'use strict';
// S19.05 (W11): do the existing Case and Cohort FHIR connectors read the same records from our EMR and from HAPI? PROTOTYPE. Synthetic data only. Not for clinical use.
//   node scripts/compare-sources.js <Case or Cohort app folder> [...]
// Needs EMR_TEST_ADMIN_URL (a throwaway database is made and dropped). With HAPI_BASE set, HAPI (already loaded, scripts/hapi.js) is compared too.
// Each app's own connector runs unchanged, with its default searches: our EMR through SMART Backend Services, HAPI with no sign-in. What it would import is collected
// here instead, and the record ids (Type/id) are compared with the four fixtures of contracts/fixtures.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { makeFixtureStore, skipReason } = require('../test/helpers/fixture-store');
const { makeKey, clientFile } = require('../test/helpers/smart-client');

const TYPES = ['Encounter', 'Condition', 'Observation', 'MedicationRequest', 'AllergyIntolerance'];   // what our EMR serves, beside Patient
const FIX = path.join(__dirname, '..', 'contracts', 'fixtures');

function expected() {
  const ids = [], keys = [];
  for (const f of fs.readdirSync(FIX).filter((x) => /^pt-.*\.json$/.test(x)).sort()) {
    for (const { resource: r } of JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8')).entry) {
      if (r.resourceType === 'Patient') ids.push(r.id);
      if (r.resourceType === 'Patient' || TYPES.includes(r.resourceType)) keys.push(`${r.resourceType}/${r.id}`);
    }
  }
  return { ids, keys: keys.sort() };
}

const listen = (server, port = 0) => new Promise((r, j) => { server.once('error', j); server.listen(port, '127.0.0.1', () => r(server.address().port)); });

async function startEmr(dir, { scopes = ['Patient', ...TYPES].map((t) => `system/${t}.rs`), elements } = {}) {   // `scopes`: what the one client may do; `elements`: installed element files for the $extract write (default: EMR_CONTENT_DIR) (S20.04d4c)
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { fhirRoutes } = require('../src/server/fhir');
  const { createSmart } = require('../src/smart/token');
  const db = await makeFixtureStore();
  const key = makeKey('RS384');
  fs.writeFileSync(path.join(dir, 'compare.json'), JSON.stringify(clientFile(key, { client_id: 'compare', name: 'Source comparison', scopes })));
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  const pool = new Pool({ connectionString: u.toString() });
  const probe = http.createServer(), port = await listen(probe); await new Promise((r) => probe.close(r));
  const origin = `http://127.0.0.1:${port}`;
  const smart = createSmart({ pool, publicUrl: origin, clientsDir: dir });
  if (smart.problems.length) throw new Error(smart.problems.join('; '));
  const server = createApp({ pool, openRoutes: smart.openRoutes, bearerAuth: smart.bearerAuth, logger: { error() {} }, routes: (api) => fhirRoutes(pool, { smart: smart.info, ...(elements ? { elements: () => elements } : {}) })(api) }).listen(port, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const connection = { baseUrl: `${origin}/api/fhir`, auth: { type: 'private_key_jwt', clientId: 'compare', privateKey: key.privateKey.export({ type: 'pkcs8', format: 'pem' }), kid: key.kid, alg: key.alg, scope: scopes.join(' ') } };
  return { connection, pool, close: async () => { server.closeAllConnections(); server.close(); await pool.end(); await db.close(); } };
}

// Runs one app's connector against one source. Returns { keys, errors }.
async function fetchThrough(appDir, connection, patientIds) {
  const c = require(path.resolve(appDir, 'knowledge.js')).fhirConnect.pure;
  const keys = [];
  const sink = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => { for (const { resource: r } of JSON.parse(body).bundle.entry) keys.push(`${r.resourceType}/${r.id}`); res.end(JSON.stringify({ success: true })); });
  });
  const port = await listen(sink);
  try {
    const job = c.newJob('compare', { server: 'compare', sourceType: 'ids' });
    await c.runJob(job, { client: c.makeClient(connection), resources: TYPES, maxPatients: patientIds.length, source: c.normalizeSource({ type: 'ids', ids: patientIds.join(',') }), queries: c.buildQueries(), importUrl: `http://127.0.0.1:${port}/` });
    return { keys: keys.sort(), errors: [...job.errors, ...(job.status === 'done' ? [] : [`the job ended as ${job.status}: ${job.message}`])] };
  } finally { sink.close(); }
}

function differences(want, got) {
  const missing = want.filter((k) => !got.includes(k)), extra = got.filter((k) => !want.includes(k));
  return [...(missing.length ? [`missing ${missing.join(', ')}`] : []), ...(extra.length ? [`extra ${extra.join(', ')}`] : []), ...(got.length !== want.length ? [`${got.length} records, expected ${want.length}`] : [])];
}

async function compare(appDirs, { hapiBase = process.env.HAPI_BASE } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compare-'));
  const want = expected(), problems = [], lines = [];
  const emr = await startEmr(dir);
  try {
    const sources = [['our EMR', emr.connection], ...(hapiBase ? [['HAPI', { baseUrl: hapiBase, auth: { type: 'none' } }]] : [])];
    for (const app of appDirs) {
      for (const [name, connection] of sources) {
        const got = await fetchThrough(app, connection, want.ids);
        const label = `${path.basename(path.resolve(app))} from ${name}`;
        const bad = [...got.errors, ...differences(want.keys, got.keys)];
        problems.push(...bad.map((p) => `${label}: ${p}`));
        lines.push(`${label}: ${got.keys.length} of ${want.keys.length} records${bad.length ? ' (PROBLEMS)' : ''}`);
      }
    }
  } finally { await emr.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return { problems, lines };
}

async function main(apps) {
  if (!apps.length) throw new Error('usage: node scripts/compare-sources.js <Case or Cohort app folder> [...]');
  const why = skipReason(); if (why) throw new Error(String(why));
  const { problems, lines } = await compare(apps);
  for (const l of lines) console.log(l);
  for (const p of problems) console.error('PROBLEM', p);
  process.exit(problems.length ? 1 : 0);
}

module.exports = { compare, expected, differences, startEmr };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
