'use strict';
// S19.08d1 (W14): the tier 3 check against a mock FHIR server: one that meets tier 3 and ones that each miss one thing. No VCF, no database (the tier 2 part is a stub here; the real run is S19.08d2). PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { checkTier3 } = require('../src/interop/tier3');
const { parse } = require('../scripts/tier-check');

const BASE = 'http://h/fhir', PID = 'pt-fever-d';
const t2ok = async () => ({ passed: true, checks: [{ name: 'read back', ok: true, detail: '' }] });
const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
const okTx = (b) => reply(200, { resourceType: 'Bundle', type: 'transaction-response', entry: b.entry.map(() => ({ response: { status: '201 Created' } })) });

// A mock server. `fault` changes one thing.
function server(fault = {}) {
  const store = new Map(), posts = [];
  const f = async (url, init = {}) => {
    const u = new URL(url), p = u.pathname.replace(/^\/fhir\/?/, '');
    if (init.method === 'POST' && p === '') {
      const b = JSON.parse(init.body); posts.push(b);
      const broken = b.entry.some((e) => typeof e.resource.valueQuantity.value !== 'number');
      if (fault.noWrite) return reply(403, { resourceType: 'OperationOutcome' });
      if (broken && !fault.acceptBroken && !fault.partial) return reply(400, { resourceType: 'OperationOutcome' });
      if (broken && fault.acceptBroken) { b.entry.forEach((e) => store.set(e.resource.id, e.resource)); return okTx(b); }
      if (broken && fault.partial) { b.entry.filter((e) => typeof e.resource.valueQuantity.value === 'number').forEach((e) => store.set(e.resource.id, e.resource)); return reply(400, { resourceType: 'OperationOutcome' }); }
      b.entry.forEach((e) => { const had = store.has(e.resource.id); store.set(e.resource.id, fault.changeOnResend && had ? { ...e.resource, valueQuantity: { ...e.resource.valueQuantity, value: 99 } } : e.resource); if (fault.duplicate && had) store.set(e.resource.id + 'x', e.resource); });
      return okTx(b);
    }
    if (p === 'metadata') return reply(200, { resourceType: 'CapabilityStatement', rest: [{ mode: 'server', interaction: fault.noCapability ? [] : [{ code: 'transaction' }] }] });
    if (p.startsWith('Observation/')) { const r = store.get(decodeURIComponent(p.slice(12))); return r && !fault.lost ? reply(200, r) : reply(404, {}); }
    if (p === 'Observation') return reply(200, { resourceType: 'Bundle', type: 'searchset', entry: [...store.values()].map((resource) => ({ resource })) });
    return reply(404, {});
  };
  return { f, store, posts };
}
const run = (s, over = {}) => checkTier3({ base: BASE, vcf: 'http://v', patientId: PID, fetch: s.f, tier2: t2ok, runId: 'r1', now: () => new Date('2026-12-15T10:00:00Z'), ...over });
const failed = (r) => r.checks.filter((c) => !c.ok).map((c) => c.name);

test('a server that meets tier 3 passes, writes under the check\'s own ids and keeps one copy', async () => {
  const s = server(); const r = await run(s);
  assert.deepStrictEqual(failed(r), []); assert.strictEqual(r.passed, true);
  assert.deepStrictEqual(r.checks.map((c) => c.name), ['tier 2: read back', 'capability: transaction', 'write', 'read back', 'resend', 'all or none']);
  assert.deepStrictEqual([...s.store.keys()], ['tier3-r1']);
  assert.strictEqual(s.posts[0].entry[0].request.url, 'Observation/tier3-r1'); assert.strictEqual(s.posts[0].entry[0].resource.subject.reference, 'Patient/' + PID);
});

test('tier 2 not met: nothing is written', async () => {
  const s = server(); const r = await run(s, { tier2: async () => ({ passed: false, checks: [{ name: '$populate', ok: false, detail: 'x' }] }) });
  assert.strictEqual(r.passed, false); assert.deepStrictEqual(failed(r), ['tier 2: $populate', 'tier 2']); assert.strictEqual(s.posts.length, 0);
});

for (const [name, fault, want] of [
  ['no transaction in the CapabilityStatement', { noCapability: true }, ['capability: transaction']],
  ['a refused write stops the checks at write', { noWrite: true }, ['write']],
  ['an Observation that cannot be read back', { lost: true }, ['read back', 'resend']],
  ['a resend that changes the Observation', { changeOnResend: true }, ['resend']],
  ['a resend that makes a second copy', { duplicate: true }, ['resend']],
  ['a broken entry accepted', { acceptBroken: true }, ['all or none']],
  ['a broken entry refused but the good one stored (not all or none)', { partial: true }, ['all or none']],
]) {
  test(`each miss is named: ${name}`, async () => {
    const r = await run(server(fault));
    assert.strictEqual(r.passed, false);
    assert.ok(want.every((x) => failed(r).includes(x)), `${name}: failed ${JSON.stringify(failed(r))}, expected ${JSON.stringify(want)}`);
  });
}

test('the check sends the server sign-in (fetch) for every call and never to VCF', async () => {
  const seen = []; const s = server(); const f = async (u, i = {}) => { seen.push(u); return s.f(u, i); };
  await run(s, { fetch: f }); assert.ok(seen.length >= 6 && seen.every((u) => u.startsWith(BASE)));
});

test('tier-check --tier 3 needs --vcf like tier 2', () => {
  assert.throws(() => parse(['--tier', '3', '--base', 'http://h/fhir']), /need --vcf/);
  assert.strictEqual(parse(['--tier', '3', '--base', 'http://h/fhir/', '--vcf', 'http://v']).tier, '3');
});

test('the resend search asks for a fresh answer (Cache-Control: no-cache), because a server may cache a repeated search', async () => {
  const s = server(); const seen = [];
  const f = async (u, i = {}) => { if (/\/Observation\?/.test(u)) seen.push((i.headers || {})['cache-control']); return s.f(u, i); };
  const r = await run(s, { fetch: f });
  assert.strictEqual(r.passed, true); assert.deepStrictEqual(seen, ['no-cache']);
});
