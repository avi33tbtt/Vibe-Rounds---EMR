'use strict';
// S5.06b: the VCF client against a fake VCF HTTP server that answers with the contract's own examples. No database.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createVcfClient, VcfConfigError, VcfRequestError, VcfBodyTooLargeError, MAX_BODY_BYTES } = require('../src/vcf/client');
const { clinicDate } = require('../src/server/clock');

const doc = fs.readFileSync(path.join(__dirname, '..', 'contracts', 'integration.md'), 'utf8');
const ex = Object.fromEntries([...doc.matchAll(/<!-- example: ([\w-]+) -->\n```json\n([\s\S]*?)\n```/g)].map((m) => [m[1], JSON.parse(m[2])]));
const bundle = ex['suggest-request'];

// A fake VCF. `behave` decides the answer; every request is kept.
async function fakeVcf(behave) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const body = Buffer.concat(chunks).toString('utf8');
      seen.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), type: req.headers['content-type'], body });
      behave(req, res, u);
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { seen, url: 'http://127.0.0.1:' + srv.address().port, close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}
const json = (code, obj) => (req, res) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj)); };

test('suggest: POST /suggest with asOf and patientId, JSON body, and the answer comes back unchanged', async () => {
  const f = await fakeVcf(json(200, ex['suggest-response']));
  try {
    const c = createVcfClient({ baseUrl: f.url });
    const a = await c.suggest(bundle, { patientId: 'pt-dm2-a', asOf: '2026-12-08' });
    assert.deepStrictEqual(a, ex['suggest-response']);
    assert.strictEqual(f.seen.length, 1);
    const r = f.seen[0];
    assert.strictEqual(r.method, 'POST'); assert.strictEqual(r.path, '/suggest');
    assert.deepStrictEqual(r.query, { asOf: '2026-12-08', patientId: 'pt-dm2-a' });
    assert.match(r.type, /^application\/json/);
    assert.deepStrictEqual(JSON.parse(r.body), bundle);
  } finally { await f.close(); }
});

test('prefill: POST /prefill with formId, version, asOf and patientId; the answer comes back unchanged', async () => {
  const f = await fakeVcf(json(200, ex['prefill-response']));
  try {
    const c = createVcfClient({ baseUrl: f.url });
    const a = await c.prefill(bundle, { patientId: 'pt-dm2-a', formId: 'hba1c', version: 1, asOf: '2026-12-08' });
    assert.deepStrictEqual(a, ex['prefill-response']);
    assert.strictEqual(f.seen[0].path, '/prefill');
    assert.deepStrictEqual(f.seen[0].query, { formId: 'hba1c', version: '1', asOf: '2026-12-08', patientId: 'pt-dm2-a' });
  } finally { await f.close(); }
});

test('asOf is always sent: the clinic date when the caller gives none (Nepal is ahead of UTC)', async () => {
  const f = await fakeVcf(json(200, ex['suggest-response']));
  try {
    // 20:00 UTC on 8 December is 01:45 on 9 December at +05:45.
    const c = createVcfClient({ baseUrl: f.url, now: () => new Date('2026-12-08T20:00:00Z'), env: {} });
    await c.suggest(bundle, { patientId: 'pt-dm2-a' });
    assert.strictEqual(f.seen[0].query.asOf, '2026-12-09');
    const z = createVcfClient({ baseUrl: f.url, now: () => new Date('2026-12-08T20:00:00Z'), env: { EMR_UTC_OFFSET: '-05:00' } });
    await z.prefill(bundle, { patientId: 'pt-dm2-a', formId: 'hba1c', version: 1 });
    assert.strictEqual(f.seen[1].query.asOf, '2026-12-08');
  } finally { await f.close(); }
  assert.strictEqual(clinicDate(new Date('2026-12-08T18:14:59Z'), {}), '2026-12-08');
  assert.strictEqual(clinicDate(new Date('2026-12-08T18:15:00Z'), {}), '2026-12-09');
  assert.strictEqual(clinicDate(new Date('2026-12-08T23:59:59Z'), { EMR_UTC_OFFSET: 'Z' }), '2026-12-08');
});

test('insufficient-context is passed through unchanged, never turned into unavailable or empty', async () => {
  const answer = { status: 'insufficient-context', reason: 'no valid date in the Bundle', asOf: '2026-12-08', demo: true };
  const f = await fakeVcf(json(200, answer));
  try {
    const c = createVcfClient({ baseUrl: f.url });
    assert.deepStrictEqual(await c.suggest(bundle, { patientId: 'pt-fever-d', asOf: '2026-12-08' }), answer);
  } finally { await f.close(); }
});

test('a body over 1,000,000 bytes is refused with a clear error and nothing is sent; exactly 1,000,000 is sent whole', async () => {
  const f = await fakeVcf(json(200, ex['suggest-response']));
  try {
    const c = createVcfClient({ baseUrl: f.url });
    const make = (pad) => ({ resourceType: 'Bundle', type: 'collection', entry: [], pad });
    const base = Buffer.byteLength(JSON.stringify(make('')));
    const exact = make('x'.repeat(MAX_BODY_BYTES - base));
    assert.strictEqual(Buffer.byteLength(JSON.stringify(exact)), MAX_BODY_BYTES);
    const ok = await c.suggest(exact, { patientId: 'p1', asOf: '2026-12-08' });
    assert.strictEqual(ok.status, 'ok');
    assert.strictEqual(f.seen[0].body.length, MAX_BODY_BYTES);                  // sent whole, not cut
    const big = make('x'.repeat(MAX_BODY_BYTES - base + 1));
    assert.throws(() => c.suggest(big, { patientId: 'p1', asOf: '2026-12-08' }), (e) => e instanceof VcfBodyTooLargeError && e.bytes === MAX_BODY_BYTES + 1 && /nothing was cut/i.test(e.message));
    assert.throws(() => c.prefill(big, { patientId: 'p1', formId: 'hba1c', version: 1, asOf: '2026-12-08' }), VcfBodyTooLargeError);
    // multi-byte text counts in bytes, not characters
    const wide = make('é'.repeat(Math.floor((MAX_BODY_BYTES - base) / 2) + 1));
    assert.throws(() => c.suggest(wide, { patientId: 'p1', asOf: '2026-12-08' }), VcfBodyTooLargeError);
    assert.strictEqual(f.seen.length, 1);                                       // the refused ones never reached VCF
  } finally { await f.close(); }
});

test('only a loopback address over plain http is accepted', () => {
  for (const ok of ['http://127.0.0.1:8080', 'http://localhost:8080', 'http://[::1]:8080', 'http://127.1.2.3']) assert.doesNotThrow(() => createVcfClient({ baseUrl: ok }), ok);
  for (const bad of ['http://192.168.1.5:8080', 'http://10.0.0.1', 'http://example.com', 'http://0.0.0.0:8080', 'http://127.0.0.1.evil.com', 'http://localhost.evil.com',
    'http://user:pw@127.0.0.1', 'https://127.0.0.1:8080', 'ftp://127.0.0.1', 'not a url', '127.0.0.1:8080']) {
    assert.throws(() => createVcfClient({ baseUrl: bad }), VcfConfigError, bad);
  }
  assert.throws(() => createVcfClient({ baseUrl: 'http://127.0.0.1', timeoutMs: 0 }), VcfConfigError);
});

test('a VCF failure is "unavailable" with a reason, never an empty result', async () => {
  const cases = [
    ['HTTP 500', json(500, { error: 'boom' }), /HTTP 500/],
    ['HTTP 404', json(404, { error: 'nope' }), /HTTP 404/],
    ['HTTP 422 with a status field', json(422, { status: 'ok', suggestions: [] }), /HTTP 422/],
    ['not JSON', json(200, '<html>oops</html>'), /not valid JSON/],
    ['an array', json(200, '[]'), /no status/],
    ['null', json(200, 'null'), /no status/],
    ['an object with no status', json(200, { suggestions: [] }), /no status/],
    ['a numeric status', json(200, { status: 1, suggestions: [] }), /no status/],
    ['a redirect', (req, res) => { res.writeHead(302, { Location: 'http://example.com/' }); res.end(); }, /HTTP 302/],
    ['a dropped connection', (req, res) => req.socket.destroy(), /cannot be reached|broke/],
  ];
  for (const [name, behave, why] of cases) {
    const f = await fakeVcf(behave);
    try {
      const c = createVcfClient({ baseUrl: f.url, timeoutMs: 2000 });
      for (const a of [await c.suggest(bundle, { patientId: 'p1', asOf: '2026-12-08' }), await c.prefill(bundle, { patientId: 'p1', formId: 'hba1c', version: 1, asOf: '2026-12-08' })]) {
        assert.deepStrictEqual(Object.keys(a).sort(), ['reason', 'status'], name);
        assert.strictEqual(a.status, 'unavailable', name);
        assert.match(a.reason, why, name);
      }
    } finally { await f.close(); }
  }
});

test('a timeout and a closed port are "unavailable"', async () => {
  const f = await fakeVcf(() => { /* never answers */ });
  try {
    const c = createVcfClient({ baseUrl: f.url, timeoutMs: 150 });
    const t0 = Date.now();
    const a = await c.suggest(bundle, { patientId: 'p1', asOf: '2026-12-08' });
    assert.deepStrictEqual(a, { status: 'unavailable', reason: 'VCF did not answer within 150 ms' });
    assert.ok(Date.now() - t0 < 2000);
  } finally { await f.close(); }
  const dead = http.createServer(); await new Promise((r) => dead.listen(0, '127.0.0.1', r));
  const port = dead.address().port; await new Promise((r) => dead.close(r));
  const a = await createVcfClient({ baseUrl: 'http://127.0.0.1:' + port, timeoutMs: 2000 }).prefill(bundle, { patientId: 'p1', formId: 'hba1c', version: 1, asOf: '2026-12-08' });
  assert.strictEqual(a.status, 'unavailable'); assert.match(a.reason, /cannot be reached \(ECONNREFUSED\)/);
});

test('an answer over 5,000,000 bytes is "unavailable"', async () => {
  const f = await fakeVcf((req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"status":"ok","pad":"' + 'x'.repeat(5100000) + '"}'); });
  try {
    const a = await createVcfClient({ baseUrl: f.url, timeoutMs: 3000 }).suggest(bundle, { patientId: 'p1', asOf: '2026-12-08' });
    assert.deepStrictEqual(a, { status: 'unavailable', reason: 'VCF answer is too large' });
  } finally { await f.close(); }
});

test('bad input is refused before anything is sent', async () => {
  const f = await fakeVcf(json(200, ex['suggest-response']));
  try {
    const c = createVcfClient({ baseUrl: f.url });
    const ok = { patientId: 'p1', asOf: '2026-12-08' };
    for (const b of [null, undefined, [], 'x', {}, { resourceType: 'Patient' }, { resourceType: 'Bundle' }, { resourceType: 'Bundle', entry: {} }]) assert.throws(() => c.suggest(b, ok), VcfRequestError);
    for (const o of [undefined, {}, { patientId: '' }, { patientId: 'a/b' }, { patientId: 'a&asOf=1' }, { patientId: 'x'.repeat(65) }, { patientId: 5 }]) assert.throws(() => c.suggest(bundle, { asOf: '2026-12-08', ...o }), VcfRequestError);
    for (const d of ['2026-02-30', '2026-12-8', '20261208', 'today', '2026-12-08T00:00', 7, null]) assert.throws(() => c.suggest(bundle, { patientId: 'p1', asOf: d }), VcfRequestError, String(d));
    for (const o of [{}, { formId: '' }, { formId: 'a/b', version: 1 }, { formId: 'a&b', version: 1 }, { formId: 'hba1c' }, { formId: 'hba1c', version: 0 }, { formId: 'hba1c', version: 1.5 }, { formId: 'hba1c', version: '1' }, { formId: 'hba1c', version: -1 }]) {
      assert.throws(() => c.prefill(bundle, { ...ok, ...o }), VcfRequestError, JSON.stringify(o));
    }
    assert.strictEqual(f.seen.length, 0);
  } finally { await f.close(); }
});

test('suggest: pathways come back unchanged, and an older VCF answer without them is not changed or made up (S5.14a)', async () => {
  assert.ok(Array.isArray(ex['suggest-response'].pathways) && ex['suggest-response'].pathways.length === 1, 'the contract example shows one pathway');
  const { pathways, ...older } = ex['suggest-response'];
  for (const answer of [ex['suggest-response'], older]) {
    const f = await fakeVcf(json(200, answer));
    try {
      const a = await createVcfClient({ baseUrl: f.url }).suggest(bundle, { patientId: 'pt-dm2-a', asOf: '2026-12-08' });
      assert.deepStrictEqual(a, answer);
      assert.strictEqual('pathways' in a, 'pathways' in answer);
    } finally { await f.close(); }
  }
});
