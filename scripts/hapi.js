'use strict';
// S19.04 (W10): a stock HAPI FHIR test server, started with one command and loaded with synthetic patients. PROTOTYPE. Synthetic data only. Not for clinical use.
//   npm run hapi        start the server (Docker), load the patients, read them back          (node scripts/hapi.js up | load | verify | down | all)
//   npm run hapi:down   stop and remove it
// Environment: HAPI_BASE (default http://localhost:8090/fhir), HAPI_IMAGE (default hapiproject/hapi:v9.0.0-1, the stock image, not changed), HAPI_PORT (default 8090).
// Loaded: the four fixtures of contracts/fixtures (collection Bundles; each entry is PUT under its own id, so references and ids stay as written) and the real Synthea transaction Bundle of
// test/fixtures/import-outside (sent as it is; the server assigns ids). Read back: each fixture patient by id with its observations, and the Synthea patient by name.
// The loader and the checks are plain functions that take a base URL: they are tested against a mock server (test/hapi-loader.test.js) and run for real in CI (.github/workflows/ci.yml, job hapi).
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const FIX = path.join(root, 'contracts', 'fixtures');
const SYNTHEA = path.join(root, 'test', 'fixtures', 'import-outside', 'synthea-transaction-armand155-mcglynn426.json');
const SYNTHEA_FAMILY = 'McGlynn426';
const JSON_FHIR = 'application/fhir+json';

// A collection Bundle becomes a transaction that PUTs each resource under its own id. A transaction is returned unchanged.
function toTransaction(bundle) {
  if (!bundle || bundle.resourceType !== 'Bundle') throw new Error('not a Bundle');
  if (bundle.type === 'transaction') return bundle;
  if (bundle.type !== 'collection') throw new Error(`a ${bundle.type} Bundle cannot be loaded`);
  return { resourceType: 'Bundle', type: 'transaction', entry: (bundle.entry || []).map((e, i) => {
    const r = e.resource;
    if (!r || typeof r.resourceType !== 'string' || typeof r.id !== 'string') throw new Error(`entry ${i} has no resource with a type and an id`);
    return { resource: r, request: { method: 'PUT', url: `${r.resourceType}/${r.id}` } };
  }) };
}

function fixtureFiles({ withSynthea = true } = {}) {
  const files = fs.readdirSync(FIX).filter((f) => /^pt-.*\.json$/.test(f)).sort().map((f) => path.join(FIX, f));
  return withSynthea ? [...files, SYNTHEA] : files;
}

async function send(base, tx, fetchImpl = fetch) {
  const r = await fetchImpl(base, { method: 'POST', headers: { 'content-type': JSON_FHIR, accept: JSON_FHIR }, body: JSON.stringify(tx) });
  const text = await r.text();
  if (!r.ok) throw new Error(`the server refused the transaction (${r.status}): ${text.slice(0, 300)}`);
  let b; try { b = JSON.parse(text); } catch { throw new Error('the server answer is not JSON'); }
  const entries = b.entry || [];
  const bad = entries.filter((e) => !/^2\d\d/.test(String(e.response && e.response.status)));
  if (b.resourceType !== 'Bundle' || entries.length !== tx.entry.length || bad.length) throw new Error(`the transaction was not fully applied (${entries.length} of ${tx.entry.length} answered, ${bad.length} not 2xx)`);
  return entries.length;
}

// The Synthea patient Bundle points at practitioners, organizations and locations by identifier (Synthea ships them in separate files we do not hold).
// A server refuses the whole transaction when one is missing, so a placeholder for each is created first (ifNoneExist: loading again adds nothing).
const CONDITIONAL = /^(Practitioner|Organization|Location)\?identifier=([^|&]+)\|([^|&]+)$/;
function placeholders(bundle) {
  const found = new Map();
  (function walk(o) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    const m = typeof o.reference === 'string' && CONDITIONAL.exec(o.reference);
    if (m) found.set(o.reference, m);
    Object.values(o).forEach(walk);
  })(bundle);
  if (!found.size) return null;
  return { resourceType: 'Bundle', type: 'transaction', entry: [...found.values()].map(([, type, system, value]) => {
    const name = 'Synthetic placeholder ' + value;
    return { resource: { resourceType: type, identifier: [{ system, value }], name: type === 'Practitioner' ? [{ text: name }] : name },
      request: { method: 'POST', url: type, ifNoneExist: `identifier=${system}|${value}` } };
  }) };
}

async function load(base, opts = {}) {
  const out = [];
  for (const f of fixtureFiles(opts)) {
    const tx = toTransaction(JSON.parse(fs.readFileSync(f, 'utf8'))), first = placeholders(tx);
    if (first) await send(base, first, opts.fetch);
    out.push({ file: path.basename(f), entries: await send(base, tx, opts.fetch) });
  }
  return out;
}

const getJson = async (url, fetchImpl = fetch) => { const r = await fetchImpl(url, { headers: { accept: JSON_FHIR } }); return { status: r.status, body: await r.json().catch(() => ({})) }; };

// Reads the loaded patients back. Resolves a list of problems in words (empty: all read back).
async function verify(base, { withSynthea = true, fetch: f = fetch } = {}) {
  const problems = [];
  for (const file of fixtureFiles({ withSynthea: false })) {
    const bundle = JSON.parse(fs.readFileSync(file, 'utf8'));
    const patient = bundle.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
    const obs = bundle.entry.filter((e) => e.resource.resourceType === 'Observation').length;
    const p = await getJson(`${base}/Patient/${patient.id}`, f);
    if (p.status !== 200 || p.body.id !== patient.id) { problems.push(`Patient/${patient.id} was not read back (${p.status})`); continue; }
    const s = await getJson(`${base}/Observation?patient=${encodeURIComponent(patient.id)}&_total=accurate&_summary=count`, f);
    if (s.status !== 200 || s.body.total !== obs) problems.push(`Observation?patient=${patient.id}: expected ${obs}, the server counts ${s.body.total} (${s.status})`);
  }
  if (withSynthea) {
    const s = await getJson(`${base}/Patient?family=${SYNTHEA_FAMILY}&_total=accurate&_summary=count`, f);
    if (s.status !== 200 || s.body.total < 1) problems.push(`the Synthea patient ${SYNTHEA_FAMILY} was not found (${s.status}, total ${s.body.total})`);
  }
  return problems;
}

async function waitReady(base, seconds = 240) {
  for (let t = 0; t < seconds; t += 3) {
    try { const r = await fetch(`${base}/metadata`, { headers: { accept: JSON_FHIR } }); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`the server did not answer at ${base}/metadata within ${seconds} seconds`);
}

const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8' });
const NAME = 'vibe-hapi';
function up({ image, port }) {
  if (docker('version').status !== 0) throw new Error('Docker is not available here. Run this on a machine with Docker, or in CI (job hapi).');
  if (docker('ps', '-q', '-f', `name=^${NAME}$`).stdout.trim()) return 'already running';
  docker('rm', '-f', NAME);
  const r = docker('run', '-d', '--name', NAME, '-p', `${port}:8080`, image);
  if (r.status !== 0) throw new Error('docker run failed: ' + (r.stderr || '').slice(0, 300));
  return 'started';
}

async function main(cmd) {
  const port = process.env.HAPI_PORT || '8090', base = (process.env.HAPI_BASE || `http://localhost:${port}/fhir`).replace(/\/$/, '');
  const image = process.env.HAPI_IMAGE || 'hapiproject/hapi:v9.0.0-1';
  const small = process.argv.includes('--small'), opts = { withSynthea: !small };
  if (cmd === 'down') { docker('rm', '-f', NAME); return console.log('stopped'); }
  if (cmd === 'up' || cmd === 'all') { console.log('server', up({ image, port }), image); await waitReady(base); console.log('server answers at', base); }
  if (cmd === 'load' || cmd === 'all') for (const x of await load(base, opts)) console.log(`loaded ${x.file}: ${x.entries} entries`);
  if (cmd === 'verify' || cmd === 'all') {
    const problems = await verify(base, opts);
    if (problems.length) { for (const p of problems) console.error('PROBLEM', p); process.exit(1); }
    console.log('read back: every loaded patient is on the server');
  }
  if (!['up', 'load', 'verify', 'down', 'all'].includes(cmd)) { console.error('usage: node scripts/hapi.js up | load | verify | down | all [--small]'); process.exit(2); }
}

module.exports = { placeholders, toTransaction, fixtureFiles, load, verify, send, SYNTHEA_FAMILY };
if (require.main === module) main(process.argv[2] || 'all').catch((e) => { console.error(e.message); process.exit(1); });
