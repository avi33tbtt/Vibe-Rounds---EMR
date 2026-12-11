'use strict';
// S8.12c1: checkBundle accepts the fixture charts and the export shape, and reports every fault with the entry it came from. No database.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { checkBundle, MAX_ENTRIES } = require('../src/import/check-bundle');

const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', f), 'utf8'));
const index = read('fixtures/index.json');
// a chart as the export makes it: only the chart types, in a collection Bundle
const chart = (file) => { const b = read('fixtures/' + file); return { resourceType: 'Bundle', type: 'collection', entry: b.entry.filter((e) => !['Practitioner', 'Organization'].includes(e.resource.resourceType)) }; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const msgs = (r) => r.problems.map((p) => p.message).join(' | ');

test('every fixture chart (without Practitioner and Organization) is accepted', () => {
  for (const f of index.bundles) { const r = checkBundle(chart(f.file)); assert.ok(r.ok, f.file + ': ' + msgs(r)); assert.ok(r.resources.length > 1); }
});

test('not a good Bundle: refused with a reason, nothing else reported', () => {
  for (const x of [null, [], {}, { resourceType: 'Patient' }, { resourceType: 'Bundle', type: 'transaction', entry: [{}] }, { resourceType: 'Bundle', type: 'collection' }, { resourceType: 'Bundle', type: 'collection', entry: [] }]) {
    const r = checkBundle(x); assert.equal(r.ok, false); assert.equal(r.problems.length, 1); assert.equal(r.resources.length, 0);
  }
  const big = { resourceType: 'Bundle', type: 'collection', entry: new Array(MAX_ENTRIES + 1).fill({}) };
  assert.match(msgs(checkBundle(big)), /more than/);
});

test('planted faults are all reported, each with its entry', () => {
  const b = chart(index.bundles[0].file);
  const i = b.entry.findIndex((e) => e.resource.resourceType === 'Condition');
  assert.ok(i > 0, 'fixture has a Condition');
  const f = clone(b);
  f.entry[i].resource.code = { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: 'E11' }] };   // ICD is never stored
  delete f.entry[i].resource.clinicalStatus;
  f.entry.push({ resource: { resourceType: 'Practitioner', id: 'p1', name: [{ family: 'X' }] } });   // not a chart type
  f.entry.push({ resource: f.entry[0].resource });                                                    // the same Patient again
  f.entry.push({ resource: { resourceType: 'Condition', id: 'c-other', subject: { reference: 'Patient/someone-else' }, code: { coding: [{ system: 'http://snomed.info/sct', code: '44054006' }] } } });
  f.entry.push({});
  const r = checkBundle(f), m = msgs(r);
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => p.entry === i && /ICD/.test(p.message)), m);
  assert.match(m, /Practitioner is not a chart resource type/);
  assert.match(m, /appears more than once/);
  assert.match(m, /not the Patient in the Bundle/);
  assert.match(m, /entry has no resource/);
});

test('exactly one Patient, ids checked, text-only required code is refused and listed', () => {
  const b = chart(index.bundles[0].file);
  const none = clone(b); none.entry = none.entry.filter((e) => e.resource.resourceType !== 'Patient');
  assert.match(msgs(checkBundle(none)), /exactly one Patient \(it holds 0\)/);
  const badId = clone(b); badId.entry[0].resource.id = 'has space';
  assert.match(msgs(checkBundle(badId)), /id must be 1 to 64/);
  const t = clone(b), i = t.entry.findIndex((e) => e.resource.resourceType === 'Condition');
  t.entry[i].resource.code = { text: 'chest pain' };
  const r = checkBundle(t);
  assert.ok(r.unmapped.some((u) => u.entry === i), 'listed as unmapped');
  assert.ok(r.problems.some((p) => p.entry === i && /code needs a coding/.test(p.message)), 'refused as on create');
});

test('the input is not changed', () => {
  const b = chart(index.bundles[0].file), before = JSON.stringify(b);
  checkBundle(b); assert.equal(JSON.stringify(b), before);
});
