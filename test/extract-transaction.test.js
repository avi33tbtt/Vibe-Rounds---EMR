'use strict';
// S20.04d1 (W19): the check of VCF's $extract transaction Bundle. Pure: no database. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { checkExtractTransaction: check, MAX_ENTRIES } = require('../src/fhir/extract-transaction');

// real output of VCF a9c8b3d: $populate then $extract with transaction=true on the fever fixture
const real = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', 'fixtures', 'vcf-extract-transaction.json'), 'utf8'));
const copy = () => JSON.parse(JSON.stringify(real));
const msgs = (b) => check(b).problems.map((p) => p.message).join(' | ');

test('the Bundle VCF makes passes, and says which patient and what it holds', () => {
  const r = check(real);
  assert.deepStrictEqual(r.problems, []); assert.strictEqual(r.ok, true);
  assert.strictEqual(r.patientId, 'pt-fever-b');
  assert.deepStrictEqual(r.observations, [{ entry: 0, id: real.entry[0].resource.id, system: 'http://loinc.org', code: '8310-5', value: 38.6, unit: 'Cel', effective: '2026-12-14T10:00:00.000Z', status: 'final' }]);
});

test('what is not a transaction of Observations is refused, all at once', () => {
  for (const [label, b, re] of [['not an object', [], /must be a FHIR Bundle/], ['collection', { ...copy(), type: 'collection' }, /must be "transaction"/], ['batch', { ...copy(), type: 'batch' }, /must be "transaction"/],
    ['no entries', { resourceType: 'Bundle', type: 'transaction', entry: [] }, /no entries/], ['too many', { ...copy(), entry: Array.from({ length: MAX_ENTRIES + 1 }, () => real.entry[0]) }, /more than 50/]]) assert.match(msgs(b), re, label);
  const b = copy(); b.entry[0].request = { method: 'POST', url: 'Observation' }; b.entry.push({ resource: { resourceType: 'Condition', id: 'c1' }, request: { method: 'PUT', url: 'Condition/c1' } });
  const m = msgs(b); assert.match(m, /request\.method must be "PUT"/); assert.match(m, /Condition is not accepted/);
});

test('each entry is a PUT of its own id, once, for one patient', () => {
  let b = copy(); b.entry[0].request.url = 'Observation/other'; assert.match(msgs(b), /request\.url must be "Observation\/vcf-/);
  b = copy(); b.entry[0].resource.id = 'bad id!'; assert.match(msgs(b), /id must be 1 to 64/);
  b = copy(); b.entry.push(JSON.parse(JSON.stringify(b.entry[0]))); assert.match(msgs(b), /appears more than once/);
  b = copy(); const x = JSON.parse(JSON.stringify(b.entry[0])); x.resource.id = 'vcf-x-2'; x.request.url = 'Observation/vcf-x-2'; x.resource.subject.reference = 'Patient/someone-else'; b.entry.push(x);
  assert.match(msgs(b), /refers to 2 patients/);
  b = copy(); b.entry[0].resource.subject = { reference: 'Group/1' }; assert.match(msgs(b), /subject must be "Patient/);
});

test('the value, code, status and time are checked', () => {
  const edit = (f) => { const b = copy(); f(b.entry[0].resource); return msgs(b); };
  assert.match(edit((r) => { r.status = 'preliminary'; }), /status must be/);
  assert.match(edit((r) => { r.code.coding[0].system = 'http://snomed.info/sct'; }), /exactly one LOINC coding/);
  assert.match(edit((r) => { r.code.coding.push({ system: 'http://loinc.org', code: '1' }); }), /exactly one LOINC coding/);
  assert.match(edit((r) => { delete r.valueQuantity; }), /valueQuantity needs/);
  assert.match(edit((r) => { r.valueQuantity.value = '38.6'; }), /valueQuantity needs/);
  assert.match(edit((r) => { r.valueQuantity.unit = ''; }), /valueQuantity needs/);
  assert.match(edit((r) => { r.effectiveDateTime = 'yesterday'; }), /effectiveDateTime/);
  assert.match(edit((r) => { r.effectiveDateTime = '2026-13-45'; }), /effectiveDateTime/);
});
