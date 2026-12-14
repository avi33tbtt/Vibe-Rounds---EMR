'use strict';
// S20.04d4b (W19): scripts/vcf-hapi.js end to end, with a real VCF (EMR_VCF_DIR) and a small in-memory FHIR server standing in for HAPI (the real HAPI runs in CI job `hapi`).
// Needs EMR_VCF_DIR (a VCF checkout); otherwise skipped. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { run, tier2Problems } = require('../scripts/vcf-hapi');
const { FHIR_TYPES } = require('../src/interop/adapter');

const skip = process.env.EMR_VCF_DIR ? false : 'EMR_VCF_DIR is not set: no VCF to run against';
const TYPES = [...FHIR_TYPES, 'QuestionnaireResponse'];

// A tiny FHIR server: transaction POST at the base (PUT entries), read, search by patient, metadata. `refuseWrite` makes the transaction a 422.
function fakeHapi({ refuseWrite = false } = {}) {
  const store = new Map(), posts = [];
  const send = (res, status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/fhir+json'); res.end(JSON.stringify(body)); };
  const srv = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://x'), p = u.pathname.replace(/^\/fhir\/?/, '');
      if (req.method === 'POST' && p === '') {
        const b = JSON.parse(raw); posts.push(b);
        if (refuseWrite && b.entry.some((e) => e.resource.resourceType === 'Observation' && e.resource.id.startsWith('vcf-'))) return send(res, 422, { resourceType: 'OperationOutcome', issue: [] });
        return send(res, 200, { resourceType: 'Bundle', type: 'transaction-response', entry: b.entry.map((e) => { const k = e.request.url, had = store.has(k); store.set(k, e.resource); return { response: { status: had ? '200 OK' : '201 Created' } }; }) });
      }
      if (p === 'metadata') return send(res, 200, { resourceType: 'CapabilityStatement', fhirVersion: '4.0.1', rest: [{ mode: 'server', resource: FHIR_TYPES.map((type) => ({ type, interaction: [{ code: 'read' }, { code: 'search-type' }] })) }] });
      if (TYPES.includes(p)) { const pid = u.searchParams.get('patient'); const hits = [...store.entries()].filter(([k, r]) => k.startsWith(p + '/') && (!pid || JSON.stringify(r).includes(`Patient/${pid.replace(/^Patient\//, '')}"`))).map(([, r]) => ({ resource: r })); return send(res, 200, { resourceType: 'Bundle', type: 'searchset', entry: hits }); }
      const hit = store.get(p); return send(res, hit ? 200 : 404, hit || { resourceType: 'OperationOutcome', issue: [] });
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ base: `http://127.0.0.1:${srv.address().port}/fhir`, store, posts, close: () => new Promise((c) => srv.close(c)) })));
}

test('tier2Problems: failed checks are named; no checks, or passed false with none failed, is a problem too', () => {
  assert.deepStrictEqual(tier2Problems({ passed: true, checks: [{ name: 'a', ok: true }] }), []);
  assert.deepStrictEqual(tier2Problems({ passed: false, checks: [{ name: 'read back', ok: false, detail: 'gone' }, { name: 'x', ok: true }] }), ['tier 2, read back: gone']);
  assert.strictEqual(tier2Problems({ passed: true, checks: [] }).length, 1); assert.strictEqual(tier2Problems(null).length, 1);
  assert.strictEqual(tier2Problems({ passed: false, checks: [{ name: 'a', ok: true }] }).length, 1);
});

test('with a real VCF: the whole script passes and the extract is stored under VCF\'s own id, once (the resend changed nothing)', { skip }, async () => {
  const h = await fakeHapi();
  try {
    const r = await run(process.env.EMR_VCF_DIR, h.base);
    assert.deepStrictEqual(r.problems, []); assert.strictEqual(r.tier2, true);
    const ids = [...h.store.keys()].filter((k) => k.startsWith('Observation/vcf-'));
    assert.strictEqual(ids.length, 1, 'one Observation, although $extract ran twice (write and resend)');
    const o = h.store.get(ids[0]);
    assert.strictEqual(o.code.coding[0].code, '8310-5'); assert.strictEqual(o.valueQuantity.value, 38.6); assert.strictEqual(o.subject.reference, 'Patient/pt-fever-d');
    assert.strictEqual(h.posts.filter((b) => b.entry.some((e) => e.resource.resourceType === 'Observation' && e.resource.id.startsWith('vcf-'))).length, 2, 'VCF posted the transaction twice');
  } finally { await h.close(); }
});

test('with a real VCF: a server that refuses the write fails tier 2 in words', { skip }, async () => {
  const h = await fakeHapi({ refuseWrite: true });
  try {
    const r = await run(process.env.EMR_VCF_DIR, h.base);
    assert.strictEqual(r.tier2, false); assert.ok(r.problems.some((p) => /^tier 2, \$extract writes: VCF answered 412/.test(p)), 'VCF reports the refused write (412), not a refusal of its own: ' + JSON.stringify(r.problems));
  } finally { await h.close(); }
});
