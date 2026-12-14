'use strict';
// S19.08a (W14): the tier 1 check against mock servers: one that meets tier 1 and ones that each miss one thing. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { checkTier1 } = require('../src/interop/tier1');
const { parse } = require('../scripts/tier-check');
const { FHIR_TYPES } = require('../src/interop/adapter');

const meta = (over = {}) => ({ resourceType: 'CapabilityStatement', fhirVersion: '4.0.1', rest: [{ mode: 'server', resource: FHIR_TYPES.map((type) => ({ type, interaction: [{ code: 'read' }, { code: 'search-type' }] })) }], ...over });
// A mock FHIR server as a fetch function. `fault` changes one thing.
function server(fault = {}) {
  return async (url) => {
    const u = new URL(url), p = u.pathname.replace(/^\/fhir\//, '');
    const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
    if (p === 'metadata') return reply(200, fault.meta || meta());
    if (p === 'Patient/pt-dm2-a') return fault.noPatient ? reply(404, {}) : reply(200, { resourceType: 'Patient', id: 'pt-dm2-a' });
    if (p.startsWith('Patient/')) return reply(fault.unknown || 404, {});
    const type = p;
    if (!FHIR_TYPES.includes(type)) return reply(404, {});
    if (fault.searchType === type) return reply(200, { resourceType: 'Bundle', type: 'searchset', entry: [{ resource: { resourceType: 'Patient', id: 'x' } }] });
    return reply(200, { resourceType: 'Bundle', type: 'searchset', entry: [{ resource: { resourceType: type, id: 'a' } }] });
  };
}
const run = (fault) => checkTier1({ base: 'http://h/fhir', fetch: server(fault) });
const failed = (r) => r.checks.filter((c) => !c.ok).map((c) => c.name);

test('a server that meets tier 1 passes every check', async () => {
  const r = await run();
  assert.strictEqual(r.passed, true);
  assert.strictEqual(r.checks.length, 1 + 1 + (FHIR_TYPES.length - 1) + 1);
});

test('each missing thing fails its own check and no other', async () => {
  assert.deepStrictEqual(failed(await run({ meta: meta({ fhirVersion: '3.0.2' }) })), ['capability statement']);
  const noSearch = meta(); noSearch.rest[0].resource[2].interaction = [{ code: 'read' }];
  const r = await run({ meta: noSearch });
  assert.deepStrictEqual(failed(r), ['capability statement']);
  assert.match(r.checks[0].detail, /Condition/);
  assert.deepStrictEqual(failed(await run({ noPatient: true })), ['read patient']);
  assert.deepStrictEqual(failed(await run({ searchType: 'Observation' })), ['search Observation']);
  assert.deepStrictEqual(failed(await run({ unknown: 200 })), ['unknown id']);
});

test('a server that cannot be reached fails with words, not a crash', async () => {
  const r = await checkTier1({ base: 'http://h/fhir', fetch: async () => { throw new Error('refused'); } });
  assert.strictEqual(r.passed, false);
  assert.ok(r.checks.every((c) => !c.ok && /refused/.test(c.detail)));
});

test('the command line accepts tier 1 with an http base and nothing else', () => {
  assert.deepStrictEqual(parse(['--tier', '1', '--base', 'http://h/fhir/']), { tier: '1', base: 'http://h/fhir' });
  assert.throws(() => parse(['--tier', '4', '--base', 'http://h']), /only --tier 1, --tier 2 and --tier 3/);   // S19.08d1: tier 3 exists
  assert.throws(() => parse(['--tier', '1', '--base', 'ftp://h']), /http/);
  assert.throws(() => parse(['--tier', '1', '--frob', 'x']), /usage/);
});
