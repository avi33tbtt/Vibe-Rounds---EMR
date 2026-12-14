'use strict';
// S19.06b (W12): does VCF give a HAPI fever patient the same suggestion as our EMR? PROTOTYPE. Synthetic data only. Not for clinical use.
//   node scripts/vcf-hapi.js <VCF folder>        needs HAPI_BASE (HAPI already loaded, scripts/hapi.js)
// Two CDS Hooks calls to one VCF (started here on a free loopback port, demo mode, VCF_FHIR_SERVERS = HAPI_BASE):
//   our EMR's way: the patient's data sent as prefetch (our EMR does not serve QuestionnaireResponse, so it cannot be the fhirServer yet);
//   HAPI's way: no prefetch, fhirServer = HAPI_BASE, VCF reads Patient, Condition, Observation and QuestionnaireResponse from HAPI (S19.06a).
// The two answers must have the same cards, and at least one card (an empty pair would prove nothing).
// S20.04b (W19): then SDC `Questionnaire/body-temperature/$populate` for the fixture patient WITH a temperature (pt-fever-d), twice:
//   the patient's Bundle sent as `bundle`; and no bundle, `fhirServer` = HAPI_BASE + `subject` (VCF reads the patient from HAPI).
// The two filled forms must have the same items and at least one value (asOf is fixed, so the answer does not change with the date).
// S19.08d3 (W14): the check run is now tier 3 (src/interop/tier3.js), which runs tier 2 first and then writes its own Observations directly: transaction stated, write, read back, resend, all or none.
// S20.04d4b (W19): the tier 2 part: the tier 2 check (src/interop/tier2.js) against HAPI: tier 1, $populate read from HAPI, $extract WRITTEN to HAPI (PUT, own id), the Observation read back, and a resend.
// It writes one Observation (vcf-<hash>-<n>) for pt-fever-d into HAPI; sending the same response again changes nothing. (The id comes from the response, whose time is part of it, so a new run makes a new Observation.)
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const { checkTier3 } = require('../src/interop/tier3');
const { spawn } = require('node:child_process');

const FIX = path.join(__dirname, '..', 'contracts', 'fixtures', 'pt-fever-d.json');
const PATIENT = 'pt-fever-nt';   // the fever fixture without its temperature reading: VCF's rule is "fever and no temperature in 7 days", so the answer does not change with the date
const POP_PATIENT = 'pt-fever-d', POP_ASOF = '2026-12-08', POP_FORM = 'body-temperature';
const bundle = (entry) => ({ resourceType: 'Bundle', type: 'searchset', entry: entry.map((resource) => ({ resource })) });

// The fixture's fever patient, kept as Patient and Condition only, under a new id (the same record is loaded into HAPI and sent as prefetch).
function feverNoTemperature(fixture) {
  const all = fixture.entry.map((e) => e.resource);
  const patient = all.find((r) => r.resourceType === 'Patient'), cond = all.find((r) => r.resourceType === 'Condition');
  if (!patient || !cond) throw new Error('the fixture has no Patient or Condition');
  return { resourceType: 'Bundle', type: 'collection', entry: [
    { resource: { ...patient, id: PATIENT } },
    { resource: { ...cond, id: 'cond-fever-nt', subject: { ...cond.subject, reference: `Patient/${PATIENT}` } } } ] };
}

// What our EMR would send as prefetch for one patient, from a fixture Bundle (the same record HAPI was loaded with).
function prefetchFrom(fixture, patientId = PATIENT) {
  const all = fixture.entry.map((e) => e.resource);
  const of = (type) => all.filter((r) => r.resourceType === type);
  const patient = of('Patient').find((r) => r.id === patientId);
  if (!patient) throw new Error(`no Patient ${patientId} in the fixture`);
  return { patient, conditions: bundle(of('Condition')), observations: bundle(of('Observation')), responses: bundle(of('QuestionnaireResponse')) };
}

const request = (extra) => ({ hook: 'patient-view', hookInstance: 'd8a2c8c0-5b0e-4a4b-9a3f-0a0a0a0a0a0a', context: { userId: 'Practitioner/ci', patientId: PATIENT }, ...extra });

// The cards, in a form that can be compared; empty or missing cards are a problem of their own.
function compareCards(viaPrefetch, viaServer) {
  const problems = [];
  const a = viaPrefetch && viaPrefetch.cards, b = viaServer && viaServer.cards;
  if (!Array.isArray(a) || !Array.isArray(b)) return ['an answer has no cards list'];
  if (!a.length) problems.push('the answer with prefetch has no card (the fever patient should get one)');
  if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(`the cards differ: ${a.length} with prefetch, ${b.length} read from HAPI`);
  return problems;
}

const post = (port, body, route = '/cds-services/vcf-form-suggestions') => new Promise((resolve, reject) => {
  const data = JSON.stringify(body);
  const req = http.request({ host: '127.0.0.1', port, path: route, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, (res) => {
    let text = ''; res.on('data', (d) => { text += d; });
    res.on('end', () => { try { resolve({ status: res.statusCode, json: JSON.parse(text) }); } catch { reject(new Error(`VCF answer is not JSON (${res.statusCode})`)); } });
  });
  req.on('error', reject); req.end(data);
});

// $populate Parameters for the fever patient with a temperature: `extra` is the bundle, or the HAPI address.
const populateBody = (extra) => ({ resourceType: 'Parameters', parameter: [{ name: 'subject', valueReference: { reference: `Patient/${POP_PATIENT}` } }, { name: 'asOf', valueDate: POP_ASOF }, ...extra] });
const populateVia = (port, extra) => post(port, populateBody(extra), `/Questionnaire/${POP_FORM}/$populate`);

// The filled forms, in a form that can be compared (authored is the call time, so it is left out); nothing filled is a problem of its own.
function comparePopulate(viaBundle, viaServer) {
  const pick = (o) => { const r = o && Array.isArray(o.parameter) && o.parameter.find((x) => x && x.name === 'response'); return r && r.resource; };
  const a = pick(viaBundle), b = pick(viaServer);
  if (!a || !b) return ['an answer has no response parameter'];
  const problems = [];
  const filled = (r) => (r.item || []).filter((i) => Array.isArray(i.answer) && i.answer.length).length;
  if (!filled(a)) problems.push('the form populated from the bundle has no value (the fever patient has a temperature)');
  if (JSON.stringify([a.item, a.subject]) !== JSON.stringify([b.item, b.subject])) problems.push(`the forms differ: ${filled(a)} filled item(s) from the bundle, ${filled(b)} read from HAPI`);
  return problems;
}

// The failed checks of a tier 2 result, as problems in words; a result with no checks proves nothing.
function tier2Problems(result) {
  if (!result || !Array.isArray(result.checks) || !result.checks.length) return ['the tier 2 check returned no checks'];
  const failed = result.checks.filter((c) => !c.ok).map((c) => `tier 2, ${c.name}: ${c.detail}`);
  return result.passed && !failed.length ? [] : failed.length ? failed : ['tier 2 did not pass'];
}

// S19.08d3: the same for a tier 3 result (whose tier 2 checks are named 'tier 2: ...'): failed checks as problems in words.
function tier3Problems(result) {
  if (!result || !Array.isArray(result.checks) || !result.checks.length) return ['the tier 3 check returned no checks'];
  const failed = result.checks.filter((c) => !c.ok).map((c) => /^tier 2: /.test(c.name) ? `tier 2, ${c.name.slice(8)}: ${c.detail}` : `tier 3, ${c.name}: ${c.detail}`);
  return result.passed && !failed.length ? [] : failed.length ? failed : ['tier 3 did not pass'];
}

async function freePort() {
  const s = http.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const { port } = s.address(); await new Promise((r) => s.close(r)); return port;
}

// The one demo relation, activated, in a folder of its own (as VCF's own tests install it): VCF's default folder lists it as installed but not activated, so it suggests nothing.
function slicesFolder(vcfDir) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcf-slices-'));
  fs.copyFileSync(path.join(vcfDir, 'fixtures', 'slices', 'fever-dm2.slice.json'), path.join(dir, 'fever-dm2.slice.json'));
  fs.writeFileSync(path.join(dir, 'installed.json'), JSON.stringify({ format: 'vcf/installed-slices/1', slices: ['when.fever-dm2.slice'], activated: ['fever-signals-body-temperature'] }));
  return dir;
}

async function startVcf(vcfDir, hapiBase) {
  const port = await freePort(), slices = slicesFolder(vcfDir);
  const child = spawn(process.execPath, ['src/server/app.js', '--port', String(port), '--host', '127.0.0.1', '--demo', '--slices', slices], { cwd: vcfDir, env: { ...process.env, VCF_FHIR_SERVERS: hapiBase }, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; child.stderr.on('data', (d) => { err += d; });
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/health`); if (r.ok) return { port, stop: () => { child.kill(); fs.rmSync(slices, { recursive: true, force: true }); } }; } catch { /* not up yet */ }
    if (child.exitCode !== null) throw new Error(`VCF stopped at start: ${err.slice(0, 300)}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill(); fs.rmSync(slices, { recursive: true, force: true }); throw new Error('VCF did not start in 30 seconds');
}

async function loadIntoHapi(base, fixture) {
  const { toTransaction } = require('./hapi');
  const r = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/fhir+json' }, body: JSON.stringify(toTransaction(fixture)) });
  if (!r.ok) throw new Error(`HAPI refused the fever patient (${r.status}): ${(await r.text()).slice(0, 200)}`);
}

async function run(vcfDir, hapiBase) {
  const fixture = feverNoTemperature(JSON.parse(fs.readFileSync(FIX, 'utf8')));
  await loadIntoHapi(hapiBase, fixture);
  const vcf = await startVcf(vcfDir, hapiBase);
  try {
    const withPrefetch = await post(vcf.port, request({ prefetch: prefetchFrom(fixture) }));
    const fromHapi = await post(vcf.port, request({ fhirServer: hapiBase }));
    const problems = [];
    if (withPrefetch.status !== 200) problems.push(`with prefetch VCF answered ${withPrefetch.status}`);
    if (fromHapi.status !== 200) problems.push(`reading from HAPI VCF answered ${fromHapi.status}: ${JSON.stringify(fromHapi.json).slice(0, 200)}`);
    if (!problems.length) problems.push(...compareCards(withPrefetch.json, fromHapi.json));
    // S20.04b: $populate, bundle in the request against read from HAPI
    const full = JSON.parse(fs.readFileSync(FIX, 'utf8'));
    await loadIntoHapi(hapiBase, full);
    const popBundle = await populateVia(vcf.port, [{ name: 'bundle', resource: full }]);
    const popHapi = await populateVia(vcf.port, [{ name: 'fhirServer', valueUri: hapiBase }]);
    if (popBundle.status !== 200) problems.push(`$populate with a bundle answered ${popBundle.status}: ${JSON.stringify(popBundle.json).slice(0, 200)}`);
    if (popHapi.status !== 200) problems.push(`$populate reading from HAPI answered ${popHapi.status}: ${JSON.stringify(popHapi.json).slice(0, 200)}`);
    if (popBundle.status === 200 && popHapi.status === 200) problems.push(...comparePopulate(popBundle.json, popHapi.json));
    const populatedOk = popBundle.status === 200 && !problems.length;
    // S19.08d3: tier 3 against HAPI: tier 2 first (S20.04d4b: $populate from HAPI, $extract written, read back, resend), then a direct transaction write (writes Observations; a resend changes nothing)
    const t3 = await checkTier3({ base: hapiBase, vcf: `http://127.0.0.1:${vcf.port}`, patientId: POP_PATIENT, formId: POP_FORM, asOf: POP_ASOF });
    problems.push(...tier3Problems(t3));
    const tier2 = !t3.checks.some((c) => !c.ok && /^tier 2/.test(c.name));
    return { problems, cards: ((withPrefetch.json || {}).cards || []).length, populated: populatedOk, tier2, tier3: t3.passed };
  } finally { vcf.stop(); }
}

async function main(args) {
  const hapiBase = process.env.HAPI_BASE;
  if (!args[0] || !hapiBase) throw new Error('usage: HAPI_BASE=http://localhost:8090/fhir node scripts/vcf-hapi.js <VCF folder>');
  const { problems, cards, populated, tier2, tier3 } = await run(path.resolve(args[0]), hapiBase);
  console.log(`VCF, fever patient ${PATIENT}: ${cards} card(s) with prefetch; read from HAPI: ${problems.length ? 'PROBLEMS' : 'same cards'}; $populate ${POP_FORM} for ${POP_PATIENT}: ${populated ? 'same filled form from a bundle and from HAPI' : 'see problems'}; tier 2 against HAPI: ${tier2 ? 'PASSED (extract written, read back, resend unchanged)' : 'NOT PASSED'}; tier 3 against HAPI: ${tier3 ? 'PASSED (direct transaction written, read back, resend unchanged, broken entry refused whole)' : 'NOT PASSED'}`);
  for (const p of problems) {
    console.error('PROBLEM', p);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=vcf-hapi::${String(p).replace(/[\r\n%]+/g, ' ').slice(0, 600)}`);   // an annotation, readable without the job log
  }
  process.exit(problems.length ? 1 : 0);
}

module.exports = { feverNoTemperature, prefetchFrom, compareCards, request, populateBody, comparePopulate, tier2Problems, tier3Problems, run, startVcf };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
