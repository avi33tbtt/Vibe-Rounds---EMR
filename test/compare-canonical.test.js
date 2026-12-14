'use strict';
// S27.03d (W158): the canonical comparison's own checks. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { diffPaths, compareReads } = require('../scripts/compare-canonical');

const rec = (resourceType, id, extra = {}) => ({ resource: { resourceType, id, ...extra }, provenance: {} });
const read = (records, over = {}) => ({ complete: true, records, problems: [], ...over });

test('diffPaths names where values differ and stops at five', () => {
  assert.deepStrictEqual(diffPaths({ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [1, 2] } }), []);
  assert.match(diffPaths({ b: { c: [1, 2] } }, { b: { c: [1, 3] } })[0], /^\/b\/c\/1: 2 vs 3$/);
  assert.match(diffPaths({ a: 1 }, {})[0], /^\/a: 1 vs undefined$/);
  const many = Object.fromEntries([...Array(9).keys()].map((i) => [`k${i}`, i]));
  assert.strictEqual(diffPaths(many, {}).length, 5);
});

test('equal reads are the same; anything else is named', () => {
  const a = read([rec('Patient', 'p'), rec('Condition', 'c', { code: 'x' })]);
  assert.deepStrictEqual(compareReads('A', a, 'B', read([rec('Patient', 'p'), rec('Condition', 'c', { code: 'x' })])), []);
  assert.match(compareReads('A', a, 'B', read([rec('Patient', 'p')])).join(';'), /only in A: Condition\/c/);
  assert.match(compareReads('A', read([rec('Patient', 'p')]), 'B', a).join(';'), /only in B: Condition\/c/);
  assert.match(compareReads('A', a, 'B', read([rec('Patient', 'p'), rec('Condition', 'c', { code: 'y' })])).join(';'), /Condition\/c differs \(A vs B\): \/code: "x" vs "y"/);
  assert.match(compareReads('A', a, 'B', read(a.records, { complete: false, problems: ['Observation was not read'] })).join(';'), /B read is not complete: Observation was not read/);
});
