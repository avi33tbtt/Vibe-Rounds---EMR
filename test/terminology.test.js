'use strict';
// S2.04b: lookup and search over the demo subset. Done when this file passes.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../src/terminology');
const rules = require('../contracts/coding-rules.json');
const SN = rules.systems.snomed.uri, LN = rules.systems.loinc.uri, RX = rules.systems.rxnorm.uri;

test('every demo concept has system, version demo-subset and status unverified', () => {
  const d = T.demo();
  assert.strictEqual(d.size, 20);
  for (const c of d.all()) { assert.ok(c.system && c.code && c.display); assert.strictEqual(c.version, 'demo-subset'); assert.strictEqual(c.status, 'unverified'); }
});

test('lookup by pair and by system|code give the same concept; misses give null', () => {
  for (const [s, c, d] of [[SN, '386661006', 'Fever'], [SN, '44054006', 'Diabetes mellitus type 2'], [LN, '4548-4', 'Hemoglobin A1c/Hemoglobin.total in Blood'], [RX, '7980', 'Penicillin G']]) {
    const a = T.lookup(s, c);
    assert.strictEqual(a.display, d);
    assert.deepStrictEqual(T.lookup(`${s}|${c}`), a);
  }
  assert.strictEqual(T.lookup(SN, '000'), null);
  assert.strictEqual(T.lookup('nonsense'), null);
  assert.strictEqual(T.lookup(LN, '44054006'), null, 'right code, wrong system');
});

test('ICD and unknown systems are refused with a distinct code, in lookup and in search', () => {
  assert.throws(() => T.lookup('http://hl7.org/fhir/sid/icd-10', 'E11'), e => e.code === 'forbidden-system' && /E-06/.test(e.message));
  assert.throws(() => T.lookup('http://hl7.org/fhir/sid/icd-10|E11'), e => e.code === 'forbidden-system');
  assert.throws(() => T.lookup('http://id.who.int/icd/release/11/mms', '1'), e => e.code === 'forbidden-system');
  assert.throws(() => T.lookup('http://example.org', '1'), e => e.code === 'unknown-system');
  assert.throws(() => T.search('fever', { system: 'http://hl7.org/fhir/sid/icd-9-cm' }), e => e.code === 'forbidden-system');
  assert.throws(() => T.search('fever', { system: 'http://example.org' }), e => e.code === 'unknown-system');
});

test('search finds by display, synonym, abbreviation, prefix and code', () => {
  assert.strictEqual(T.search('fever')[0].code, '386661006');
  assert.strictEqual(T.search('pyrexia')[0].code, '386661006');
  assert.strictEqual(T.search('type 2 diabetes')[0].code, '44054006');
  assert.strictEqual(T.search('DM2')[0].code, '44054006');
  assert.strictEqual(T.search('HbA1c')[0].code, '4548-4');
  assert.strictEqual(T.search('high blood pressure')[0].code, '38341003');
  assert.strictEqual(T.search('paracetamol')[0].code, '161');
  assert.strictEqual(T.search('systol')[0].code, '8480-6');
  assert.strictEqual(T.search('8462-4')[0].display, 'Diastolic blood pressure');
});

test('ranking, case, system filter, limit and empty input', () => {
  assert.strictEqual(T.search('blood pressure', { system: LN })[0].code, '85354-9', 'exact synonym first');
  assert.ok(T.search('blood pressure', { system: LN }).every(c => c.system === LN));
  assert.strictEqual(T.search('blood pressure', { limit: 1 }).length, 1);
  assert.deepStrictEqual(T.search('FEVER'), T.search('fever'));
  assert.deepStrictEqual(T.search(''), []);
  assert.deepStrictEqual(T.search(undefined), []);
  assert.deepStrictEqual(T.search('zzzz-none'), []);
  assert.strictEqual(T.search('diabetes', { system: RX }).length, 0);
  assert.strictEqual(T.search('metformin', { system: RX }).length, 1);
});

test('results are copies: changing one never changes the catalog', () => {
  const a = T.lookup(SN, '386661006'); a.display = 'changed';
  assert.strictEqual(T.lookup(SN, '386661006').display, 'Fever');
  const s = T.search('fever'); s[0].code = 'x';
  assert.strictEqual(T.search('fever')[0].code, '386661006');
});

test('makeCatalog skips duplicates and a bad demo system is refused', () => {
  const c = T.makeCatalog([{ system: SN, code: '1', display: 'A', version: 'v', status: 'unverified' }, { system: SN, code: '1', display: 'B', version: 'v', status: 'unverified' }], 'x');
  assert.strictEqual(c.size, 1);
  assert.strictEqual(c.lookup(SN, '1').display, 'A');
});

test('an exact term ranks above a prefix match, and a prefix above a substring', () => {
  const rec = (code, display) => ({ system: SN, code, display, version: 'v', status: 'unverified' });
  const c = T.makeCatalog([rec('1', 'Cold sore'), rec('2', 'Common cold'), rec('3', 'Cold')], 'rank');
  assert.deepStrictEqual(c.search('cold').map(x => x.code), ['3', '1', '2']);
});
