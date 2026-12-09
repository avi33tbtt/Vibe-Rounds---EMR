'use strict';
// S1.04: contracts/integration.md has a parsable request and response example for each contract, and its feed rows
// are what the vendored mapResource produces. It does not call VCF or VCC (VCF's own contract test is row S5.04).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { mapResource, DEFS } = require('../vendor/case-map');

const doc = fs.readFileSync(path.join(__dirname, '..', 'contracts', 'integration.md'), 'utf8');
const examples = Object.fromEntries([...doc.matchAll(/<!-- example: ([\w-]+) -->\n```json\n([\s\S]*?)\n```/g)].map(m => [m[1], JSON.parse(m[2])]));

test('every contract has its examples', () => {
  assert.deepStrictEqual(Object.keys(examples).sort(), ['extract-refused', 'extract-request', 'extract-response', 'feed-rows',
    'prefill-bp-response', 'prefill-response', 'prefill-temp-response', 'signals-request', 'signals-response', 'suggest-request', 'suggest-response']);
});

test('request and response shapes', () => {
  assert.strictEqual(examples['suggest-request'].resourceType, 'Bundle');
  assert.ok(examples['suggest-response'].suggestions.length);
  assert.ok(examples['prefill-response'].prefilled.every(p => p.source.date && Number.isInteger(p.source.ageDays)));
  assert.strictEqual(examples['prefill-response'].response.status, 'in-progress');
  assert.strictEqual(examples['extract-request'].status, 'completed');
  assert.strictEqual(examples['extract-response'].bundle.type, 'collection');
  assert.strictEqual(examples['extract-refused'].error.code, 'not-final');
  assert.ok(examples['signals-response'].signals.every(s => s.format === 'vcc-fhir/signal/1' && s.readOnly === true && s.ruleId && s.ruleVersion));
});

test('feed rows equal mapResource output', () => {
  for (const { resource, row } of examples['feed-rows']) {
    const [key, values] = mapResource(resource, resource.id, JSON.stringify(resource), 'emr');
    const expected = { table: 'public.' + DEFS[key].tbl + '_emr' };
    DEFS[key].cols.forEach((c, i) => { if (c !== 'json_content') expected[c] = values[i]; });
    assert.deepStrictEqual(row, expected, resource.id);
  }
});

test('blood pressure has one derived row per component', () => {
  const rows = examples['feed-rows'].map(e => e.row);
  const byId = Object.fromEntries(rows.map(r => [r.fhir_resource_id, r]));
  assert.strictEqual(byId['obs-bp-1'].value, null);
  assert.strictEqual(byId['obs-bp-1-8480-6'].value, 148);
  assert.strictEqual(byId['obs-bp-1-8462-4'].value, 92);
});
