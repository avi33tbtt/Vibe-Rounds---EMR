'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { explorerRoutes, explorerBase } = require('../src/server/explorer-link');

test('no address means no link', () => {
  assert.strictEqual(explorerBase(undefined), null);
  assert.strictEqual(explorerBase('  '), null);
});

test('a plain address is accepted and the route returns it', () => {
  let handler, body;
  explorerRoutes('http://127.0.0.1:3000/')({ get: (p, h) => { assert.strictEqual(p, '/explorer'); handler = h; } });
  handler({}, { json: (b) => { body = b; } });
  assert.deepStrictEqual(body, { url: 'http://127.0.0.1:3000' });
});

test('unsafe or odd addresses stop start-up', () => {
  for (const v of ['javascript:alert(1)', 'nope', 'http://u:p@host', 'http://host/?a=1', 'http://host/#x']) {
    assert.throws(() => explorerBase(v), /EMR_EXPLORER_URL/, v);
  }
});
