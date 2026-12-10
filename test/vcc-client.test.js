'use strict';
// S6.12a: the VCC client, against a stand-in server; and against the real VCC server when EMR_VCC_DIR names a clone.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const path = require('node:path');
const { createVccClient, VccConfigError, VccRequestError, VccBodyTooLargeError } = require('../src/vcc/client');

const bundle = { resourceType: 'Bundle', type: 'collection', entry: [{ resource: { resourceType: 'Patient', id: 'p1', birthDate: '1968-01-01' } }] };
const good = { format: 'vcc-fhir/signals-response/1', asOf: '2026-12-10', demo: false, signals: [], explanations: {}, insufficient: [], readOnly: true };

async function withServer(handler, fn) {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try { await fn(`http://127.0.0.1:${srv.address().port}`); } finally { srv.closeAllConnections(); srv.close(); }
}

test('only a loopback http address is accepted', () => {
  for (const bad of ['http://example.org', 'https://127.0.0.1:3100', 'http://u:p@127.0.0.1', 'nonsense']) {
    assert.throws(() => createVccClient({ baseUrl: bad }), VccConfigError, bad);
  }
});

test('sends the Bundle with asOf and passes a good answer through unchanged', async () => {
  let seen;
  await withServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => { seen = { method: req.method, url: req.url, body: JSON.parse(body) }; res.end(JSON.stringify(good)); });
  }, async (baseUrl) => {
    const out = await createVccClient({ baseUrl }).signals(bundle, { asOf: '2026-12-10' });
    assert.deepStrictEqual(out, { status: 'ok', answer: good });
  });
  assert.deepStrictEqual(seen, { method: 'POST', url: '/signals?asOf=2026-12-10', body: bundle });
});

test('a failure is unavailable, never an empty signal list', async () => {
  const cases = [[500, '{"error":"setup-damaged"}'], [200, 'no'], [200, '{}'], [200, JSON.stringify({ ...good, signals: undefined })], [200, JSON.stringify({ ...good, readOnly: false })]];
  for (const [status, body] of cases) {
    await withServer((req, res) => { req.resume(); res.writeHead(status); res.end(body); }, async (baseUrl) => {
      const out = await createVccClient({ baseUrl }).signals(bundle);
      assert.strictEqual(out.status, 'unavailable', body);
      assert.ok(out.reason && !('answer' in out));
    });
  }
  await withServer((req) => req.resume(), async (baseUrl) => {
    assert.match((await createVccClient({ baseUrl, timeoutMs: 50 }).signals(bundle)).reason, /within 50 ms/);
  });
  assert.match((await createVccClient({ baseUrl: 'http://127.0.0.1:1' }).signals(bundle)).reason, /cannot be reached/);
});

test('a bad or oversize body is refused before anything is sent', () => {
  const c = createVccClient({ baseUrl: 'http://127.0.0.1:1' });
  assert.throws(() => c.signals({ resourceType: 'Patient' }), VccRequestError);
  assert.throws(() => c.signals(bundle, { asOf: '2026-02-30' }), VccRequestError);
  assert.throws(() => c.signals({ ...bundle, pad: 'x'.repeat(2000001) }), VccBodyTooLargeError);
});

test('real VCC server: no setup gives ok with no signals', { skip: !process.env.EMR_VCC_DIR && 'set EMR_VCC_DIR' }, async () => {
  const dir = path.resolve(process.env.EMR_VCC_DIR);
  const { createServer } = require(path.join(dir, 'src', 'server', 'app.js'));
  const srv = createServer({ connectome: { nodes: [], edges: [] }, demo: true, setupFile: path.join(dir, 'no-such-setup.json') });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const out = await createVccClient({ baseUrl: `http://127.0.0.1:${srv.address().port}` }).signals(require(path.join(dir, 'fixtures', 'pt-dm2-missing-a1c.json')));
    assert.strictEqual(out.status, 'ok');
    assert.deepStrictEqual([out.answer.signals, out.answer.setup.rulesOn], [[], []]);
  } finally { srv.close(); }
});
