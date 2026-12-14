'use strict';
// S25.06a: trusted, untrusted, draft and tampered, in both modes. No database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { policyFrom, refusal } = require('../src/context/market-policy');

const good = { state: 'verified', publisher: 'vibe-rounds', words: 'good' };
const item = { id: 'e1', publisher: 'vibe-rounds', status: 'reviewed' };
const regular = policyFrom({ mode: 'regular' }), demo = policyFrom({ mode: 'demo' });

test('regular is the default, and an unknown value is the stricter choice', () => {
  assert.deepStrictEqual(policyFrom({ mode: undefined, minLevel: undefined }).mode, 'regular');
  assert.strictEqual(policyFrom({ mode: 'Demo ' }).mode, 'regular');
  assert.strictEqual(policyFrom({ minLevel: 'typo' }).minLevel, 'endorsed');
});

test('trusted and reviewed installs in both modes', () => {
  for (const p of [regular, demo]) assert.strictEqual(refusal(item, good, p), null);
});

test('untrusted, unsigned, unchecked, unknown publisher and no answer: regular refuses, demo installs', () => {
  const cases = [['not-trusted', item], ['unsigned', item], ['unchecked', item]].map(([state, i]) => [i, { state, words: state }]);
  cases.push([item, null], [{ ...item, publisher: undefined }, good], [{ ...item, publisher: 'other' }, good], [item, { state: 'verified', words: 'key without publisher' }]);
  for (const [i, s] of cases) {
    assert.ok(refusal(i, s, regular), JSON.stringify([i, s]));
    assert.strictEqual(refusal(i, s, demo), null);
  }
});

test('draft, ai-draft and too low a level: regular refuses in words, demo installs', () => {
  for (const i of [{ ...item, status: 'draft' }, { ...item, origin: 'ai-draft' }, { ...item, status: 'deprecated' }]) {
    assert.match(refusal(i, good, regular), /not reviewed yet/);
    assert.strictEqual(refusal(i, good, demo), null);
  }
  assert.match(refusal(item, good, policyFrom({ mode: 'regular', minLevel: 'endorsed' })), /not endorsed yet/);
});

test('tampered installs nothing in either mode', () => {
  for (const p of [regular, demo]) assert.match(refusal(item, { state: 'tampered', words: 'The files differ.' }, p), /any mode/);
});
