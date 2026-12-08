'use strict';
// The listen address: loopback by default, 0.0.0.0 on Render, an explicit HOST always wins. No database needed.
const test = require('node:test');
const assert = require('node:assert');
const { listenHost } = require('../src/server/host');

test('listenHost', () => {
  assert.strictEqual(listenHost({}), '127.0.0.1');
  assert.strictEqual(listenHost({ RENDER: 'true' }), '0.0.0.0');
  assert.strictEqual(listenHost({ RENDER: 'true', HOST: '127.0.0.1' }), '127.0.0.1');
  assert.strictEqual(listenHost({ HOST: '0.0.0.0' }), '0.0.0.0');
  assert.strictEqual(listenHost({ HOST: '  ' }), '127.0.0.1');
});

test('serve.js uses listenHost and no longer hard-codes a default host', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'scripts', 'serve.js'), 'utf8');
  assert.ok(src.includes('listenHost()'));
  assert.ok(!/HOST = '127\.0\.0\.1'/.test(src));
});
