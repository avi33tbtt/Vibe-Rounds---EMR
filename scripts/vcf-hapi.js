'use strict';
// S19.06b (W12): does VCF give a HAPI fever patient the same suggestion as our EMR? PROTOTYPE. Synthetic data only. Not for clinical use.
//   node scripts/vcf-hapi.js <VCF folder>        needs HAPI_BASE (HAPI already loaded, scripts/hapi.js)
// Two CDS Hooks calls to one VCF (started here on a free loopback port, demo mode, VCF_FHIR_SERVERS = HAPI_BASE):
//   our EMR's way: the patient's data sent as prefetch (our EMR does not serve QuestionnaireResponse, so it cannot be the fhirServer yet);
//   HAPI's way: no prefetch, fhirServer = HAPI_BASE, VCF reads Patient, Condition, Observation and QuestionnaireResponse from HAPI (S19.06a).
// The two answers must have the same cards, and at least one card (an empty pair would prove nothing).
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const { spawn } = require('node:child_process');

const FIX = path.join(__dirname, '..', 'contracts', 'fixtures', 'pt-fever-d.json');
const PATIENT = 'pt-fever-nt';   // the fever fixture without its temperature reading: VCF's rule is "fever and no temperature in 7 days", so the answer does not change with the date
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

const post = (port, body) => new Promise((resolve, reject) => {
  const data = JSON.stringify(body);
  const req = http.request({ host: '127.0.0.1', port, path: '/cds-services/vcf-form-suggestions', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, (res) => {
    let text = ''; res.on('data', (d) => { text += d; });
    res.on('end', () => { try { resolve({ status: res.statusCode, json: JSON.parse(text) }); } catch { reject(new Error(`VCF answer is not JSON (${res.statusCode})`)); } });
  });
  req.on('error', reject); req.end(data);
});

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
    return { problems, cards: ((withPrefetch.json || {}).cards || []).length };
  } finally { vcf.stop(); }
}

async function main(args) {
  const hapiBase = process.env.HAPI_BASE;
  if (!args[0] || !hapiBase) throw new Error('usage: HAPI_BASE=http://localhost:8090/fhir node scripts/vcf-hapi.js <VCF folder>');
  const { problems, cards } = await run(path.resolve(args[0]), hapiBase);
  console.log(`VCF, fever patient ${PATIENT}: ${cards} card(s) with prefetch; read from HAPI: ${problems.length ? 'PROBLEMS' : 'same cards'}`);
  for (const p of problems) console.error('PROBLEM', p);
  process.exit(problems.length ? 1 : 0);
}

module.exports = { feverNoTemperature, prefetchFrom, compareCards, request, run };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
