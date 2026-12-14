'use strict';
// S19.08a (W14): run a tier check against any FHIR server. PROTOTYPE. Synthetic data only. Not for clinical use.
//   node scripts/tier-check.js --tier 1 --base http://localhost:8090/fhir [--patient pt-dm2-a] [--token <bearer>]
// Only tier 1 exists so far (docs/FHIR_TIERS.md). Reads only. Exit 0 when every check passes.
const { checkTier1 } = require('../src/interop/tier1');

function parse(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    if (!['--tier', '--base', '--patient', '--token'].includes(k) || argv[i + 1] === undefined) throw new Error(`usage: node scripts/tier-check.js --tier 1 --base <FHIR base> [--patient <id>] [--token <bearer>]  (bad: ${k})`);
    o[k.slice(2)] = argv[i + 1];
  }
  if (o.tier !== '1') throw new Error('only --tier 1 exists so far');
  if (!/^https?:\/\//.test(o.base || '')) throw new Error('--base must be an http(s) FHIR base URL');
  o.base = o.base.replace(/\/+$/, '');
  return o;
}

async function main(argv) {
  const o = parse(argv);
  const f = o.token ? (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${o.token}` } }) : fetch;
  const { passed, checks } = await checkTier1({ base: o.base, patientId: o.patient, fetch: f });
  for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? ': ' + c.detail : ''}`);
  console.log(passed ? `tier 1: PASSED (${o.base})` : `tier 1: NOT PASSED (${o.base})`);
  process.exit(passed ? 0 : 1);
}

module.exports = { parse };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
