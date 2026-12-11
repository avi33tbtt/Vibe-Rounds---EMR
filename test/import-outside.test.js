'use strict';
// S12.19a and b: outside sample files (test/fixtures/import-outside/, see its README) go through convert, left-out and check. No database or browser needed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { convertBundle } = require('../src/import/convert-bundle');
const { splitLeftOut } = require('../src/import/left-out');
const { checkBundle } = require('../src/import/check-bundle');

const load = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'import-outside', name), 'utf8'));
const run = (name) => {
  const conv = convertBundle(load(name));
  assert.ok(conv.ok, 'converts');
  const split = splitLeftOut(conv.bundle);
  return { conv, split, check: checkBundle(split.bundle) };
};

test('a big real Synthea transaction Bundle: converted, 145 items left out by type, refused by the coding rules with reasons', () => {
  const { conv, split, check } = run('synthea-transaction-armand155-mcglynn426.json');
  assert.strictEqual(conv.bundle.entry.length, 600);
  assert.deepStrictEqual(split.leftOut.byType, { Claim: 56, ExplanationOfBenefit: 56, CareTeam: 4, CarePlan: 4, Device: 4, SupplyDelivery: 15, ImagingStudy: 2, Medication: 2, MedicationAdministration: 2 });
  assert.deepStrictEqual([split.leftOut.total, split.bundle.entry.length], [145, 455]);
  assert.strictEqual(check.ok, false);
  const kinds = {};
  for (const p of check.problems) { const k = `${p.resource.split('/')[0]} ${/component/.test(p.message) ? 'component ' : ''}${/(wrong-primary|wrong-additional)/.exec(p.message)[1]}`; kinds[k] = (kinds[k] || 0) + 1; }
  assert.deepStrictEqual(kinds, { 'Observation component wrong-primary': 210, 'Observation wrong-primary': 44, 'DiagnosticReport wrong-additional': 29, 'Immunization wrong-primary': 13 });
  assert.strictEqual(check.unmapped.length, 0);
});

test('a hand-edited bad file: what is left out is listed, and every problem is named', () => {
  const { split, check } = run('bad-hand-edited.json');
  assert.deepStrictEqual(split.leftOut.items.map((x) => x.resource.split('/')[0]), ['Practitioner', 'Condition']);
  assert.match(split.leftOut.items[1].reason, /ICD/);
  assert.strictEqual(check.ok, false);
  const text = check.problems.map((p) => p.message).join('\n');
  for (const re of [/Condition: code needs a coding/, /must refer to its patient/, /effective\[x\].*required/, /Patient\/someone-else, which is not the Patient in the Bundle/]) assert.match(text, re);
  assert.strictEqual(check.problems.length, 4);
  assert.deepStrictEqual(check.unmapped.map((u) => u.path), ['code']);
});

test('a HAPI-style searchset (hand-written look-alike): references rewritten, directory records left out, the rest passes with one text-only place', () => {
  const { conv, split, check } = run('hapi-style-searchset.json');
  assert.deepStrictEqual(conv.changes.map((c) => c.message), ['Condition: reference Patient/hs-p1/_history/2 written as Patient/hs-p1', 'Observation: reference http://hapi.example.org/baseR4/Patient/hs-p1 written as Patient/hs-p1']);
  assert.deepStrictEqual([split.leftOut.total, split.leftOut.byType], [2, { Practitioner: 1, Organization: 1 }]);
  assert.deepStrictEqual(check.problems, []);
  assert.strictEqual(check.ok, true);
  assert.deepStrictEqual(check.resources.map((r) => `${r.type}/${r.id}`), ['Patient/hs-p1', 'Condition/hs-c1', 'Observation/hs-o1', 'Observation/hs-o2']);
  assert.deepStrictEqual(check.unmapped, [{ entry: 3, resource: 'Observation/hs-o2', path: 'valueCodeableConcept' }]);
});
