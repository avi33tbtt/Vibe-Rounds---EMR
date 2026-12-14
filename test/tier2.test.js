'use strict';
// S20.04d4a (W14 / S19.08c): the tier 2 check against a mock FHIR server and a mock VCF: one pair that meets tier 2 and ones that each miss one thing. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { checkTier2 } = require('../src/interop/tier2');
const { parse } = require('../scripts/tier-check');
const { FHIR_TYPES } = require('../src/interop/adapter');

const PID = 'pt-fever-d', BASE = 'http://h/fhir', VCF = 'http://v';
const meta = () => ({ resourceType: 'CapabilityStatement', fhirVersion: '4.0.1', rest: [{ mode: 'server', resource: FHIR_TYPES.map((type) => ({ type, interaction: [{ code: 'read' }, { code: 'search-type' }] })) }] });
const obs = (value) => ({ resourceType: 'Observation', id: 'vcf-abc-1', status: 'final', code: { coding: [{ system: 'http://loinc.org', code: '8310-5' }] }, subject: { reference: 'Patient/' + PID }, valueQuantity: { value, unit: 'Cel', code: 'Cel' } });
const P = (...parameter) => ({ resourceType: 'Parameters', parameter });

// One fetch that is both the FHIR server and VCF. `fault` changes one thing; `log` records the calls.
function world(fault = {}, log = []) {
  const store = new Map();
  return async (url, init = {}) => {
    const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
    log.push([init.method || 'GET', url, init.headers && init.headers.authorization]);
    const u = new URL(url);
    if (u.origin === 'http://v') {
      if (u.pathname.endsWith('/$populate')) return fault.popStatus ? reply(fault.popStatus, { error: { message: 'x' } }) : reply(200, P({ name: 'response', resource: { resourceType: 'QuestionnaireResponse', item: [{ linkId: 't', answer: fault.empty ? [] : [{ valueQuantity: { value: 38.6 } }] }] } }));
      if (u.pathname.endsWith('/$extract')) {
        if (fault.vcfRefuse) return reply(412, { error: { code: 'fhir-server', message: 'the FHIR server refused the write' } });
        const o = obs(38.6), tx = { resourceType: 'Bundle', type: 'transaction', entry: [{ resource: o, request: { method: 'PUT', url: 'Observation/' + o.id } }] };
        if (!fault.noStore) store.set(o.id, fault.otherValue ? obs(39.9) : o);
        if (fault.gone2 && store.has('seen')) store.delete(o.id);
        store.set('seen', true);
        return reply(200, P({ name: 'return', resource: tx }, ...(fault.noWritten ? [] : [{ name: 'written', resource: { resourceType: 'Bundle', type: 'transaction-response', entry: [{ response: { status: fault.rejected ? '422 Unprocessable' : '201 Created' } }] } }])));
      }
    }
    const p = u.pathname.replace(/^\/fhir\//, '');
    if (p === 'metadata') return reply(200, meta());
    if (p === `Patient/${PID}`) return reply(200, { resourceType: 'Patient', id: PID });
    if (p.startsWith('Patient/')) return reply(404, {});
    if (p.startsWith('Observation/') && store.has(p.slice(12))) return reply(200, store.get(p.slice(12)));
    if (FHIR_TYPES.includes(p)) return reply(200, { resourceType: 'Bundle', type: 'searchset', entry: [{ resource: { resourceType: p, id: 'a' } }] });
    return reply(404, {});
  };
}
const run = (fault, log, extra) => checkTier2({ base: BASE, vcf: VCF, fetch: world(fault, log), ...extra });
const failed = (r) => r.checks.filter((c) => !c.ok).map((c) => c.name);

test('a server and a VCF that meet tier 2 pass every check, in order, and the token reaches VCF', async () => {
  const log = [], r = await run({}, log, { token: 'tok123' });
  assert.strictEqual(r.passed, true, JSON.stringify(failed(r)));
  assert.deepStrictEqual(r.checks.filter((c) => !c.name.startsWith('tier 1')).map((c) => c.name), ['$populate', '$extract writes', 'read back', 'resend']);
  assert.ok(r.checks.some((c) => c.name === 'tier 1: capability statement'));
  assert.strictEqual(log.filter(([m, u]) => m === 'POST' && u.endsWith('/$extract')).length, 2, 'extract twice: write and resend');
});

test('$extract gets the form completed, and $populate gets asOf only when given', async () => {
  const seen = [], w = world();
  const spy = async (url, init = {}) => { if (init.body) seen.push([url, JSON.parse(init.body)]); return w(url, init); };
  assert.strictEqual((await checkTier2({ base: BASE, vcf: VCF, fetch: spy, asOf: '2026-12-08' })).passed, true);
  const pops = seen.filter(([u]) => u.endsWith('/$populate')), exs = seen.filter(([u]) => u.endsWith('/$extract'));
  assert.deepStrictEqual(pops[0][1].parameter.find((p) => p.name === 'asOf'), { name: 'asOf', valueDate: '2026-12-08' });
  assert.ok(exs.every(([, b]) => b.parameter.find((p) => p.name === 'questionnaire-response').resource.status === 'completed'));
  assert.ok(exs.every(([, b]) => !b.parameter.some((p) => p.name === 'asOf')));
  const plain = []; await checkTier2({ base: BASE, vcf: VCF, fetch: async (u, i = {}) => { if (i.body) plain.push(JSON.parse(i.body)); return w(u, i); } });
  assert.ok(!plain.some((b) => b.parameter.some((p) => p.name === 'asOf')));
});

test('each missing thing fails its own check', async () => {
  assert.deepStrictEqual(failed(await run({ popStatus: 412 })), ['$populate']);
  assert.deepStrictEqual(failed(await run({ empty: true })), ['$populate']);
  assert.deepStrictEqual(failed(await run({ vcfRefuse: true })), ['$extract writes']);
  assert.deepStrictEqual(failed(await run({ noWritten: true })), ['$extract writes']);
  assert.deepStrictEqual(failed(await run({ rejected: true })), ['$extract writes']);
  assert.deepStrictEqual(failed(await run({ noStore: true })), ['read back', 'resend'], 'nothing stored: the resend finds nothing either');
  assert.match((await run({ otherValue: true })).checks.find((c) => c.name === 'read back').detail, /another value/);
  assert.deepStrictEqual(failed(await run({ gone2: true })), ['resend']);
});

test('a server that does not meet tier 1 stops there and VCF is never called', async () => {
  const log = [], f = async (url, init) => url.endsWith('/metadata') ? { status: 500, ok: false, json: async () => ({}) } : world({}, log)(url, init);
  const r = await checkTier2({ base: BASE, vcf: VCF, fetch: f });
  assert.strictEqual(r.passed, false); assert.ok(r.checks.some((c) => c.name === 'tier 1' && /not met/.test(c.detail)));
  assert.ok(!log.some(([, u]) => u.startsWith(VCF)));
});

test('a VCF that cannot be reached fails with words, not a crash', async () => {
  const w = world(); const r = await checkTier2({ base: BASE, vcf: VCF, fetch: w, vcfFetch: async () => { throw new Error('refused'); } });
  assert.deepStrictEqual(failed(r), ['$populate']); assert.match(r.checks.at(-1).detail, /refused/);
});

test('tier-check --tier 2 needs --vcf; tier 4 and unknown options are refused', () => {
  assert.strictEqual(parse(['--tier', '2', '--base', 'http://h/fhir', '--vcf', 'http://v/']).tier, '2');
  assert.throws(() => parse(['--tier', '2', '--base', 'http://h/fhir']), /--vcf/);
  assert.throws(() => parse(['--tier', '4', '--base', 'http://h/fhir']), /only --tier 1, --tier 2 and --tier 3/);
  assert.strictEqual(parse(['--tier', '1', '--base', 'http://h/fhir/']).base, 'http://h/fhir');
});
