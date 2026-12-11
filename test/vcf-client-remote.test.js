'use strict';
// S12.14a: the VCF client on a remote https address and with a sign-in token. Fake loopback server only; no live network call succeeds. No database.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { createVcfClient, VcfConfigError } = require('../src/vcf/client');

const TOKEN = 'abcd1234abcd1234abcd';
const refused = (opts, re) => assert.throws(() => createVcfClient(opts), (e) => e instanceof VcfConfigError && re.test(e.message) && !e.message.includes(TOKEN));

test('a remote address needs https and a host named in the allow-list; nothing is allowed by default', () => {
  const env = {};
  refused({ baseUrl: 'http://vcf.example.com', env }, /must be a loopback address/);
  refused({ baseUrl: 'https://vcf.example.com', env }, /not in EMR_VCF_ALLOWED_HOSTS/);
  refused({ baseUrl: 'https://vcf.example.com', allowedHosts: 'other.example.com', env }, /vcf.example.com is not in EMR_VCF_ALLOWED_HOSTS/);
  refused({ baseUrl: 'https://u:p@vcf.example.com', allowedHosts: 'vcf.example.com', env }, /user name or password/);
  refused({ baseUrl: 'ftp://vcf.example.com', env }, /loopback/);
  assert.ok(createVcfClient({ baseUrl: 'https://VCF.example.com', allowedHosts: 'a.example.com, vcf.example.com', env }));
  assert.ok(createVcfClient({ baseUrl: 'https://vcf.example.com', env: { EMR_VCF_ALLOWED_HOSTS: 'vcf.example.com' } }), 'the allow-list is read from the environment');
  assert.ok(createVcfClient({ baseUrl: 'http://127.0.0.1:8080', env }), 'loopback needs no list');
});

test('a token must be 16 to 200 printable characters without spaces, and is never in the error', () => {
  for (const bad of ['short', 'has a space in it 1234', 'x'.repeat(201), 'tab\there1234567890123']) assert.throws(() => createVcfClient({ token: bad, env: {} }), (e) => e instanceof VcfConfigError && !e.message.includes(bad));
  assert.ok(createVcfClient({ token: TOKEN, env: {} }));
  assert.ok(createVcfClient({ env: { EMR_VCF_TOKEN: TOKEN } }));
  assert.ok(createVcfClient({ env: { EMR_VCF_TOKEN: '' } }), 'an empty token means none');
});

test('the token goes out as a bearer header on every call; with none set there is no Authorization header', async () => {
  const seen = [];
  const srv = http.createServer((req, res) => { seen.push(req.headers.authorization); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"resourceType":"Questionnaire"}'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port;
  try {
    assert.strictEqual((await createVcfClient({ baseUrl: url, token: TOKEN, env: {} }).questionnaire({ formId: 'f', version: 1 })).status, 'ok');
    await createVcfClient({ baseUrl: url, env: {} }).questionnaire({ formId: 'f', version: 1 });
    assert.deepStrictEqual(seen, ['Bearer ' + TOKEN, undefined]);
  } finally { srv.closeAllConnections(); await new Promise((r) => srv.close(r)); }
});

test('an allowed https host that cannot be reached gives unavailable, never a normal-looking answer', async () => {
  const c = createVcfClient({ baseUrl: 'https://vcf.invalid', allowedHosts: 'vcf.invalid', token: TOKEN, timeoutMs: 3000, env: {} });
  const a = await c.questionnaire({ formId: 'f', version: 1 });
  assert.strictEqual(a.status, 'unavailable');
  assert.ok(!JSON.stringify(a).includes(TOKEN));
});
