'use strict';
// S27.03d (W158): the source adapter gives the same canonical output from a running HAPI and from our EMR. PROTOTYPE. Synthetic data only. Not for clinical use.
//   node scripts/compare-canonical.js      needs EMR_TEST_ADMIN_URL (a throwaway database is made and dropped) and HAPI_BASE (HAPI loaded, scripts/hapi.js)
// For each fixture patient of contracts/fixtures, src/interop/adapter.js `readPatient` runs against both sources with their registry configs (registry/*.json); our EMR with a SMART token.
// Same canonical output = both reads complete, the same records, each record equal (the server's own version and time are in `provenance`, not compared).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readPatient } = require('../src/interop/adapter');
const { startEmr, expected } = require('./compare-sources');
const { skipReason } = require('../test/helpers/fixture-store');
const { bearerFor } = require('../test/helpers/smart-client');

const isObj = (x) => x !== null && typeof x === 'object';
// Where two JSON values differ, as short paths (at most `max`).
function diffPaths(a, b, at = '', max = 5, out = []) {
  if (out.length >= max) return out;
  if (isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffPaths(a[k], b[k], `${at}/${k}`, max, out);
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${at || '/'}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`.slice(0, 160));
  return out;
}

// Two adapter results for one patient -> list of problems (empty = same canonical output).
function compareReads(nameA, a, nameB, b) {
  const problems = [];
  for (const [n, r] of [[nameA, a], [nameB, b]]) if (!r.complete) problems.push(`${n} read is not complete: ${r.problems.join('; ')}`);
  const mapOf = (r) => new Map(r.records.map((x) => [`${x.resource.resourceType}/${x.resource.id}`, x.resource]));
  const ma = mapOf(a), mb = mapOf(b);
  const only = (m, o) => [...m.keys()].filter((k) => !o.has(k));
  if (only(ma, mb).length) problems.push(`only in ${nameA}: ${only(ma, mb).join(', ')}`);
  if (only(mb, ma).length) problems.push(`only in ${nameB}: ${only(mb, ma).join(', ')}`);
  for (const [k, ra] of ma) if (mb.has(k)) { const d = diffPaths(ra, mb.get(k)); if (d.length) problems.push(`${k} differs (${nameA} vs ${nameB}): ${d.join(' | ')}`); }
  return problems;
}

async function main() {
  const why = skipReason(); if (why) throw new Error(String(why));
  const hapiBase = process.env.HAPI_BASE; if (!hapiBase) throw new Error('HAPI_BASE is needed');
  const cfg = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'registry', f), 'utf8'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-'));
  const emr = await startEmr(dir), problems = [];
  try {
    const token = await bearerFor(emr.connection.auth, `${emr.connection.baseUrl}/auth/token`);
    const withToken = (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } });
    for (const id of expected().ids) {
      const a = await readPatient(cfg('vibe-emr.json'), id, { base: emr.connection.baseUrl, fetch: withToken });
      const b = await readPatient(cfg('hapi.json'), id, { base: hapiBase });
      const bad = compareReads('our EMR', a, 'HAPI', b);
      console.log(`${id}: our EMR ${a.records.length} records, HAPI ${b.records.length} records${bad.length ? ' (PROBLEMS)' : ', same'}`);
      problems.push(...bad.map((p) => `${id}: ${p}`));
    }
  } finally { await emr.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  for (const p of problems) console.error('PROBLEM', p);
  process.exit(problems.length ? 1 : 0);
}

module.exports = { diffPaths, compareReads };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
