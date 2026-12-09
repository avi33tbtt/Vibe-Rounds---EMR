'use strict';
// S5.04b2a: the clinic offset helper. No database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { clinicOffset, withOffset } = require('../src/server/clock');

test('a time with no zone gets seconds and the clinic offset; the default is +05:45', () => {
  assert.strictEqual(clinicOffset({}), '+05:45');
  assert.strictEqual(withOffset('2026-12-01T09:00', {}), '2026-12-01T09:00:00+05:45');
  assert.strictEqual(withOffset('2026-12-01T09:00:30', {}), '2026-12-01T09:00:30+05:45');
  assert.strictEqual(withOffset('2026-12-01T09:00:30.5', {}), '2026-12-01T09:00:30.5+05:45');
});
test('a date, or a time that has Z or an offset, keeps its zone; only seconds are filled in', () => {
  assert.strictEqual(withOffset('2026-12-01', {}), '2026-12-01');
  assert.strictEqual(withOffset('2026-12-01T09:00:00Z', {}), '2026-12-01T09:00:00Z');
  assert.strictEqual(withOffset('2026-12-01T09:00+01:00', {}), '2026-12-01T09:00:00+01:00');
  for (const v of [5, null, undefined, 'yesterday', '']) assert.strictEqual(withOffset(v, {}), v);
});
test('EMR_UTC_OFFSET changes the offset, and a bad value is refused', () => {
  assert.strictEqual(withOffset('2026-12-01T09:00', { EMR_UTC_OFFSET: '-08:00' }), '2026-12-01T09:00:00-08:00');
  assert.strictEqual(withOffset('2026-12-01T09:00', { EMR_UTC_OFFSET: 'Z' }), '2026-12-01T09:00:00Z');
  for (const bad of ['0545', '+5:45', '+25:00', 'Nepal']) assert.throws(() => clinicOffset({ EMR_UTC_OFFSET: bad }), /EMR_UTC_OFFSET/);
});
