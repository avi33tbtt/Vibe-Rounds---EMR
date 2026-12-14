'use strict';
// S19.08a (W14): run a tier check against any FHIR server. PROTOTYPE. Synthetic data only. Not for clinical use.
//   node scripts/tier-check.js --tier 1 --base http://localhost:8090/fhir [--patient pt-dm2-a] [--token <bearer>]
//   node scripts/tier-check.js --tier 2 --base <FHIR base> --vcf http://127.0.0.1:3000 [--patient pt-fever-d] [--token <bearer>] [--vcf-token <VCF_API_TOKEN>]   (S20.04d4a)
//   node scripts/tier-check.js --tier 3 (same options as tier 2)   (S19.08d1)
// Tier 1 reads only. Tiers 2 and 3 also WRITE Observations for the patient (VCF $extract); use a synthetic server. Exit 0 when every check passes.
const { checkTier1 } = require('../src/interop/tier1');
const { checkTier2 } = require('../src/interop/tier2');
const { checkTier3 } = require('../src/interop/tier3');

function parse(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    if (!['--tier', '--base', '--patient', '--token', '--vcf', '--vcf-token'].includes(k) || argv[i + 1] === undefined) throw new Error(`usage: node scripts/tier-check.js --tier 1|2|3 --base <FHIR base> [--vcf <VCF address>, tier 2] [--patient <id>] [--token <bearer>] [--vcf-token <token>]  (bad: ${k})`);
    o[k.slice(2)] = argv[i + 1];
  }
  if (!['1', '2', '3'].includes(o.tier)) throw new Error('only --tier 1, --tier 2 and --tier 3 exist');
  if (o.tier !== '1' && !/^https?:\/\//.test(o.vcf || '')) throw new Error('--tier 2 and --tier 3 need --vcf, the address of a VCF service (http or https)');
  if (!/^https?:\/\//.test(o.base || '')) throw new Error('--base must be an http(s) FHIR base URL');
  o.base = o.base.replace(/\/+$/, '');
  return o;
}

async function main(argv) {
  const o = parse(argv);
  const f = o.token ? (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${o.token}` } }) : fetch;
  const { passed, checks } = o.tier === '3'
    ? await checkTier3({ base: o.base, vcf: o.vcf, patientId: o.patient, token: o.token, vcfToken: o['vcf-token'], fetch: f, vcfFetch: fetch })
    : o.tier === '2'
    ? await checkTier2({ base: o.base, vcf: o.vcf, patientId: o.patient, token: o.token, vcfToken: o['vcf-token'], fetch: f, vcfFetch: fetch })
    : await checkTier1({ base: o.base, patientId: o.patient, fetch: f });
  for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? ': ' + c.detail : ''}`);
  console.log(passed ? `tier ${o.tier}: PASSED (${o.base})` : `tier ${o.tier}: NOT PASSED (${o.base})`);
  process.exit(passed ? 0 : 1);
}

module.exports = { parse };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
