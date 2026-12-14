'use strict';
// S19.04 (W10): the HAPI loader and read-back checks against a small mock FHIR server (no Docker, no database): transactions are applied as the loader sends them and read back the way HAPI answers.
// The same code runs against a real stock HAPI server in CI (job hapi). PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { placeholders, toTransaction, fixtureFiles, load, verify, send } = require('../scripts/hapi');

// store: type -> Map(id -> resource). `lose` names a resource type the mock silently drops (to prove that verify notices).
function mock({ lose } = {}) {
  const store = new Map(); let seq = 0; const posts = [];
  const put = (r) => { if (r.resourceType === lose) return; if (!store.has(r.resourceType)) store.set(r.resourceType, new Map()); store.get(r.resourceType).set(r.id || 'gen' + ++seq, r); };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const out = (s, o) => { res.writeHead(s, { 'content-type': 'application/fhir+json' }); res.end(JSON.stringify(o)); };
      if (req.method === 'POST' && u.pathname === '/fhir') {
        const tx = JSON.parse(body); posts.push(tx);
        // Like HAPI: a reference by identifier must match a resource already on the server, or the whole transaction is refused.
        const missing = [...body.matchAll(/"reference":"(\w+)\?identifier=([^|"]+)\|([^"]+)"/g)].find(([, type, system, value]) => ![...(store.get(type) || new Map()).values()].some((r) => (r.identifier || []).some((i) => i.system === system && i.value === value)));
        if (missing) return out(404, { resourceType: 'OperationOutcome', issue: [{ diagnostics: 'Invalid match URL' }] });
        return out(200, { resourceType: 'Bundle', type: 'transaction-response', entry: tx.entry.map((e) => { put({ ...e.resource, id: e.resource.id || (e.request.method === 'POST' ? undefined : e.resource.id) }); return { response: { status: '201 Created' } }; }) });
      }
      const m = /^\/fhir\/(\w+)(?:\/([\w.-]+))?$/.exec(u.pathname);
      if (!m) return out(404, {});
      const all = [...(store.get(m[1]) || new Map()).values()];
      if (m[2]) { const r = (store.get(m[1]) || new Map()).get(m[2]); return r ? out(200, r) : out(404, { resourceType: 'OperationOutcome' }); }
      let hits = all;
      if (u.searchParams.get('patient')) hits = all.filter((r) => r.subject && r.subject.reference === 'Patient/' + u.searchParams.get('patient'));
      if (u.searchParams.get('family')) hits = all.filter((r) => (r.name || []).some((n) => n.family === u.searchParams.get('family')));
      out(200, { resourceType: 'Bundle', type: 'searchset', total: hits.length });
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ base: `http://127.0.0.1:${srv.address().port}/fhir`, store, posts, close: () => srv.close() })));
}

test('a collection Bundle becomes a transaction of PUTs under the resources\' own ids; a transaction stays as it is; anything else is refused', () => {
  const tx = toTransaction({ resourceType: 'Bundle', type: 'collection', entry: [{ resource: { resourceType: 'Patient', id: 'p1' } }, { resource: { resourceType: 'Observation', id: 'o1' } }] });
  assert.strictEqual(tx.type, 'transaction'); assert.deepStrictEqual(tx.entry.map((e) => [e.request.method, e.request.url]), [['PUT', 'Patient/p1'], ['PUT', 'Observation/o1']]);
  const same = { resourceType: 'Bundle', type: 'transaction', entry: [] }; assert.strictEqual(toTransaction(same), same);
  assert.throws(() => toTransaction({ resourceType: 'Bundle', type: 'searchset', entry: [] }), /cannot be loaded/);
  assert.throws(() => toTransaction({ resourceType: 'Bundle', type: 'collection', entry: [{ resource: { resourceType: 'Patient' } }] }), /no resource with a type and an id/);
  assert.throws(() => toTransaction({ resourceType: 'Patient' }), /not a Bundle/);
});

test('the four fixtures and the Synthea transaction are what gets loaded', () => {
  const f = fixtureFiles().map((x) => require('node:path').basename(x));
  assert.deepStrictEqual(f, ['pt-dm2-a.json', 'pt-dm2htn-c.json', 'pt-fever-d.json', 'pt-htn-b.json', 'synthea-transaction-armand155-mcglynn426.json']);
  assert.strictEqual(fixtureFiles({ withSynthea: false }).length, 4);
});

test('load sends every file once, and verify reads every patient back with the right observation count', async () => {
  const m = await mock();
  try {
    const done = await load(m.base); assert.deepStrictEqual(done.map((d) => d.file), fixtureFiles().map((x) => require('node:path').basename(x)));
    assert.strictEqual(m.posts.length, 6); assert.strictEqual(m.posts[4].entry.length, 12, 'placeholders for the Synthea references go first'); assert.ok(m.posts[5].entry.length >= 500, 'the Synthea transaction goes as it is');
    assert.deepStrictEqual(await verify(m.base), []);
    assert.ok(m.store.get('Patient').has('pt-dm2-a') && m.store.get('Patient').has('pt-fever-d'));
  } finally { m.close(); }
});

test('verify says in words what is missing: nothing loaded, observations lost, Synthea missing', async () => {
  const empty = await mock();
  try { const p = await verify(empty.base); assert.strictEqual(p.length, 5); assert.match(p[0], /Patient\/pt-dm2-a was not read back \(404\)/); assert.match(p[4], /Synthea patient McGlynn426 was not found/); } finally { empty.close(); }
  const lossy = await mock({ lose: 'Observation' });
  try { await load(lossy.base, { withSynthea: false }); const p = await verify(lossy.base, { withSynthea: false }); assert.strictEqual(p.length, 4); assert.match(p[0], /Observation\?patient=pt-dm2-a: expected \d+, the server counts 0/); } finally { lossy.close(); }
  const half = await mock();
  try { await load(half.base, { withSynthea: false }); const p = await verify(half.base); assert.strictEqual(p.length, 1); assert.match(p[0], /Synthea/); } finally { half.close(); }
});

test('a server that refuses, answers short, or answers 2xx for only some entries is an error, not a silent success', async () => {
  const tx = { resourceType: 'Bundle', type: 'transaction', entry: [{ resource: { resourceType: 'Patient', id: 'a' }, request: { method: 'PUT', url: 'Patient/a' } }, { resource: { resourceType: 'Patient', id: 'b' }, request: { method: 'PUT', url: 'Patient/b' } }] };
  const fake = (status, body) => async () => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  await assert.rejects(send('x', tx, fake(422, { resourceType: 'OperationOutcome' })), /refused the transaction \(422\)/);
  await assert.rejects(send('x', tx, fake(200, { resourceType: 'Bundle', entry: [{ response: { status: '200 OK' } }] })), /not fully applied \(1 of 2/);
  await assert.rejects(send('x', tx, fake(200, { resourceType: 'Bundle', entry: [{ response: { status: '200 OK' } }, { response: { status: '400 Bad Request' } }] })), /1 not 2xx/);
  assert.strictEqual(await send('x', tx, fake(200, { resourceType: 'Bundle', entry: [{ response: { status: '200 OK' } }, { response: { status: '201 Created' } }] })), 2);
});

test('a placeholder is made once per identifier reference, and a Bundle without any needs none', () => {
  const ref = { reference: 'Practitioner?identifier=http://example.org|7' };
  const p = placeholders({ entry: [{ resource: { a: ref, b: [ref], c: { reference: 'Patient/p1' } } }] });
  assert.deepStrictEqual(p.entry.map((e) => e.request), [{ method: 'POST', url: 'Practitioner', ifNoneExist: 'identifier=http://example.org|7' }]);
  assert.strictEqual(placeholders({ entry: [] }), null);
});
