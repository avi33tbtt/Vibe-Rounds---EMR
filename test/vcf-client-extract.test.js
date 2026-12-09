'use strict';
// S5.07a: the VCF client's extract call against a fake VCF HTTP server that answers with the contract's own examples. No database.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createVcfClient, VcfRequestError, VcfBodyTooLargeError, MAX_BODY_BYTES } = require('../src/vcf/client');

const doc = fs.readFileSync(path.join(__dirname, '..', 'contracts', 'integration.md'), 'utf8');
const ex = Object.fromEntries([...doc.matchAll(/<!-- example: ([\w-]+) -->\n```json\n([\s\S]*?)\n```/g)].map((m) => [m[1], JSON.parse(m[2])]));
const qr = ex['extract-request'];
const O = { patientId: 'pt-dm2-a', formId: 'hba1c', version: 1 };

async function fakeVcf(code, obj) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      seen.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), body: Buffer.concat(chunks).toString('utf8') });
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(typeof obj === 'string' ? obj : JSON.stringify(obj));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { seen, url: 'http://127.0.0.1:' + srv.address().port, close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}

test('extract: POST /extract with formId, version and subject; the body is the response; the answer comes back unchanged', async () => {
  const f = await fakeVcf(200, ex['extract-response']);
  try {
    const a = await createVcfClient({ baseUrl: f.url }).extract(qr, O);
    assert.deepStrictEqual(a, ex['extract-response']);
    assert.strictEqual(f.seen.length, 1);
    assert.strictEqual(f.seen[0].method, 'POST'); assert.strictEqual(f.seen[0].path, '/extract');
    assert.deepStrictEqual(f.seen[0].query, { formId: 'hba1c', version: '1', subject: 'Patient/pt-dm2-a' });
    assert.deepStrictEqual(JSON.parse(f.seen[0].body), qr);
  } finally { await f.close(); }
});

test('extract: a refusal VCF means (422 not-final) is a refusal with VCF\'s own error, not an outage', async () => {
  const f = await fakeVcf(422, ex['extract-refused']);
  try {
    const a = await createVcfClient({ baseUrl: f.url }).extract({ ...qr, status: 'in-progress' }, O);
    assert.deepStrictEqual(a, { status: 'refused', httpStatus: 422, error: ex['extract-refused'].error });
  } finally { await f.close(); }
});

test('extract: 400, 404, 413 and 415 with an error body are refusals too', async () => {
  for (const code of [400, 404, 413, 415]) {
    const f = await fakeVcf(code, { error: { code: 'c' + code, message: 'm' + code } });
    try {
      const a = await createVcfClient({ baseUrl: f.url }).extract(qr, O);
      assert.deepStrictEqual(a, { status: 'refused', httpStatus: code, error: { code: 'c' + code, message: 'm' + code } });
    } finally { await f.close(); }
  }
});

test('extract: any other failure is unavailable, never a refusal or an empty result', async () => {
  const cases = [[500, { error: { code: 'x', message: 'y' } }], [502, 'bad gateway'], [422, 'not json'], [422, { nope: 1 }], [422, { error: 'text' }], [422, { error: { code: 'x' } }], [200, 'not json'], [200, { no: 'status' }]];
  for (const [code, body] of cases) {
    const f = await fakeVcf(code, body);
    try {
      const a = await createVcfClient({ baseUrl: f.url }).extract(qr, O);
      assert.strictEqual(a.status, 'unavailable', `HTTP ${code} ${JSON.stringify(body)}`);
      assert.deepStrictEqual(Object.keys(a).sort(), ['reason', 'status']);
    } finally { await f.close(); }
  }
  const down = await createVcfClient({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 500 }).extract(qr, O);
  assert.strictEqual(down.status, 'unavailable');
});

test('suggest and prefill still treat a 422 as unavailable (only extract passes refusals)', async () => {
  const f = await fakeVcf(422, ex['extract-refused']);
  try {
    const c = createVcfClient({ baseUrl: f.url });
    assert.strictEqual((await c.suggest(ex['suggest-request'], { patientId: 'pt-dm2-a', asOf: '2026-12-08' })).status, 'unavailable');
    assert.strictEqual((await c.prefill(ex['suggest-request'], { ...O, asOf: '2026-12-08' })).status, 'unavailable');
  } finally { await f.close(); }
});

test('extract: a bad request is refused before anything is sent', async () => {
  const f = await fakeVcf(200, ex['extract-response']);
  try {
    const c = createVcfClient({ baseUrl: f.url });
    const bad = [
      [{ ...qr, resourceType: 'Bundle' }, O], [null, O], [[], O], ['text', O],
      [{ ...qr, subject: { reference: 'Patient/pt-htn-b' } }, O],     // answers about another patient
      [{ ...qr, subject: undefined }, O],
      [qr, { ...O, patientId: 'a b' }], [qr, { ...O, patientId: undefined }],
      [qr, { ...O, formId: '../x' }], [qr, { ...O, formId: 5 }],
      [qr, { ...O, version: 0 }], [qr, { ...O, version: '1' }], [qr, { ...O, version: 1.5 }], [qr, undefined],
    ];
    for (const [r, o] of bad) assert.throws(() => c.extract(r, o), VcfRequestError, JSON.stringify([r && r.subject, o]));
    assert.strictEqual(f.seen.length, 0);
  } finally { await f.close(); }
});

test('extract: a body over 1,000,000 bytes is refused with the size error and nothing is sent', async () => {
  const f = await fakeVcf(200, ex['extract-response']);
  try {
    const big = { ...qr, item: [{ linkId: 'x', answer: [{ valueString: 'a'.repeat(MAX_BODY_BYTES) }] }] };
    assert.throws(() => createVcfClient({ baseUrl: f.url }).extract(big, O), VcfBodyTooLargeError);
    assert.strictEqual(f.seen.length, 0);
  } finally { await f.close(); }
});
