'use strict';
// S12.18: what the import leaves out (src/import/left-out.js, the stage route, the Import screen wording). No database or browser needed.
const test = require('node:test');
const assert = require('node:assert');
const { splitLeftOut } = require('../src/import/left-out');
const { checkBundle } = require('../src/import/check-bundle');
const { leftOutLines, unmappedLines, IMPORT_LEFT_OUT_SHOWN } = require('../public/import-view.js');

const P = { resourceType: 'Patient', id: 'p1', name: [{ family: 'T' }], gender: 'female', birthDate: '1980-01-01' };
const coll = (...rs) => ({ resourceType: 'Bundle', type: 'collection', entry: rs.map((resource) => ({ resource })) });
const ICD = 'http://hl7.org/fhir/sid/icd-10';

test('types this import does not take are left out with a reason each; the rest stays', () => {
  const b = coll(P, { resourceType: 'Practitioner', id: 'dr1' }, { resourceType: 'Organization', id: 'o1' }, { resourceType: 'Claim', id: 'c1' }, { resourceType: 'Claim', id: 'c2' },
    { resourceType: 'Encounter', id: 'e1', status: 'finished', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/p1' } });
  const r = splitLeftOut(b);
  assert.deepStrictEqual(r.bundle.entry.map((e) => e.resource.id), ['p1', 'e1']);
  assert.deepStrictEqual([r.leftOut.total, r.leftOut.byType], [4, { Practitioner: 1, Organization: 1, Claim: 2 }]);
  assert.deepStrictEqual(r.leftOut.items.map((x) => x.resource), ['Practitioner/dr1', 'Organization/o1', 'Claim/c1', 'Claim/c2']);
  assert.match(r.leftOut.items[0].reason, /directory record kept by the admin/);
  assert.match(r.leftOut.items[2].reason, /Claim is not a chart resource type/);
  assert.strictEqual(b.entry.length, 6, 'the input is not changed');
  assert.deepStrictEqual(checkBundle(r.bundle).problems, [], 'what is left passes the checker');
});

test('an ICD-coded resource is left out whole, with its place and the rule; a text-only code stays and is listed by the checker', () => {
  const icd = { resourceType: 'Condition', id: 'c-icd', subject: { reference: 'Patient/p1' }, code: { coding: [{ system: ICD, code: 'E11' }], text: 'Diabetes' } };
  const text = { resourceType: 'Observation', id: 'o-text', status: 'final', subject: { reference: 'Patient/p1' }, code: { text: 'felt hot' } };
  const r = splitLeftOut(coll(P, icd, text));
  assert.deepStrictEqual(r.bundle.entry.map((e) => e.resource.id), ['p1', 'o-text']);
  assert.deepStrictEqual(r.leftOut.items, [{ resource: 'Condition/c-icd', reason: 'ICD coding at code.coding[0]: ICD is never stored (E-06)' }]);
  assert.deepStrictEqual(checkBundle(r.bundle).unmapped, [{ entry: 1, resource: 'Observation/o-text', path: 'code' }]);
  assert.strictEqual(splitLeftOut(coll({ ...P, identifier: [{ type: { coding: [{ system: ICD, code: 'x' }] } }] })).bundle.entry.length, 1, 'a Patient is never left out; the checker refuses the file');
});

test('a file with only skipped types leaves nothing to stage; a file with nothing to leave out reports none', () => {
  const r = splitLeftOut(coll({ resourceType: 'Claim', id: 'c1' }, { resourceType: 'ExplanationOfBenefit', id: 'x1' }));
  assert.deepStrictEqual([r.bundle.entry.length, r.leftOut.total], [0, 2]);
  assert.deepStrictEqual(splitLeftOut(coll(P)).leftOut, { total: 0, byType: {}, items: [] });
});

test('the screen wording: counts by type, one line each, a cut with how many more; nothing left out gives no heading', () => {
  const lo = { total: 3, byType: { Claim: 2, Practitioner: 1 }, items: [{ resource: 'Claim/c1', reason: 'r1' }, { resource: 'Claim/c2', reason: 'r2' }, { resource: 'Practitioner/d', reason: 'r3' }] };
  assert.deepStrictEqual(leftOutLines(lo), { heading: 'Left out of the import (3: 2 Claim, 1 Practitioner). Nothing here was staged or written:', lines: ['Claim/c1: r1', 'Claim/c2: r2', 'Practitioner/d: r3'] });
  assert.deepStrictEqual(leftOutLines({ total: 0, byType: {}, items: [] }), { heading: '', lines: [] });
  assert.deepStrictEqual(leftOutLines(undefined), { heading: '', lines: [] });
  const many = Array.from({ length: IMPORT_LEFT_OUT_SHOWN + 4 }, (_, i) => ({ resource: 'Claim/' + i, reason: 'r' }));
  const v = leftOutLines({ total: many.length + 10, byType: { Claim: many.length + 10 }, items: many });
  assert.strictEqual(v.lines[v.lines.length - 1], `... and ${many.length + 10 - IMPORT_LEFT_OUT_SHOWN} more.`);
  assert.deepStrictEqual(unmappedLines([{ entry: 1, resource: 'Observation/o1', path: 'code' }, null]), { heading: 'Places with text only, not coded (1). They are staged as written:', lines: ['Observation/o1 code: text only, no code'] });
  assert.deepStrictEqual(unmappedLines([]), { heading: '', lines: [] });
});
