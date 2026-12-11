'use strict';
// Security findings 8 and 10 (S8.15g2): Host header check and Strict-Transport-Security. No database needed. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { createApp } = require('../src/server/app');
const { allowedHostList } = require('../src/server/host');

const get = (port, path, headers = {}) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path, headers }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: b })); }).on('error', reject);
});
const start = (opts) => new Promise((r) => { const s = createApp({ pool: {}, ...opts }).listen(0, '127.0.0.1', () => r(s)); });

test('allowedHostList: loopback by default; named hosts added; Render with no name checks nothing', () => {
  assert.deepStrictEqual(allowedHostList({}), ['localhost', '127.0.0.1', '[::1]']);
  assert.deepStrictEqual(allowedHostList({ EMR_ALLOWED_HOSTS: 'Emr.Example.org, ,x.test' }), ['emr.example.org', 'x.test', 'localhost', '127.0.0.1', '[::1]']);
  assert.strictEqual(allowedHostList({ RENDER: 'true' }), null);
  assert.deepStrictEqual(allowedHostList({ RENDER: 'true', RENDER_EXTERNAL_HOSTNAME: 'emr.onrender.com' }).slice(0, 1), ['emr.onrender.com']);
});

test('a foreign or odd Host gets 421 on the page and the API; loopback names with any port pass', async () => {
  const server = await start({});
  const port = server.address().port;
  try {
    for (const host of ['evil.example', 'evil.example:3070', '127.0.0.1.evil.example', 'localhost@evil.example']) {
      const r = await get(port, '/api/auth/me', { Host: host });
      assert.strictEqual(r.status, 421, `Host "${host}"`);
      assert.strictEqual(JSON.parse(r.body).code, 'BAD_HOST');
      assert.strictEqual((await get(port, '/', { Host: host })).status, 421, `page, Host "${host}"`);
    }
    for (const host of ['127.0.0.1', `127.0.0.1:${port}`, 'LOCALHOST:3070', '[::1]:3070']) {
      assert.strictEqual((await get(port, '/api/auth/me', { Host: host })).status, 401, `Host "${host}" reaches the sign-in check`);
    }
  } finally { server.close(); server.closeAllConnections(); }
});

test('allowedHosts null checks nothing; a named host works; HSTS only when the request came over HTTPS', async () => {
  const open = await start({ allowedHosts: null });
  const named = await start({ allowedHosts: ['emr.example.org'] });
  try {
    assert.strictEqual((await get(open.address().port, '/api/auth/me', { Host: 'anything.test' })).status, 401);
    assert.strictEqual((await get(named.address().port, '/api/auth/me', { Host: 'emr.example.org' })).status, 401);
    assert.strictEqual((await get(named.address().port, '/api/auth/me', { Host: '127.0.0.1' })).status, 421);
    const plain = await get(open.address().port, '/api/auth/me');
    assert.strictEqual(plain.headers['strict-transport-security'], undefined);
    const tls = await get(open.address().port, '/api/auth/me', { 'X-Forwarded-Proto': 'https' });
    assert.match(tls.headers['strict-transport-security'], /^max-age=\d{7,}$/);
  } finally { for (const s of [open, named]) { s.close(); s.closeAllConnections(); } }
});
