'use strict';
// S14.03: element field spec. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { fieldFor, toValue } = require('../src/context/field');

const element = (extra) => ({ id: 'synthetic.x', version: '0.1.0', name: 'X', kind: 'observation', anchor: { codes: [{ system: 'http://loinc.org', code: '8310-5', version: 'demo-1' }] }, ...extra });
const of = (value) => fieldFor(element({ value }));
const env = { EMR_UTC_OFFSET: '+05:45' };

test('each value type gives the right input and FHIR value', () => {
  const q = of({ valueType: 'quantity', unit: 'Cel', plausibleRange: { low: 25, high: 45 } });
  assert.strictEqual(q.input, 'number');
  assert.deepStrictEqual(toValue(q, '38.6').value, { valueQuantity: { value: 38.6, unit: '°C', system: 'http://unitsofmeasure.org', code: 'Cel' } });
  const c = of({ valueType: 'coded', allowedValues: ['clotted', 'not clotted'] });
  assert.strictEqual(c.input, 'select');
  assert.deepStrictEqual(toValue(c, 'clotted').value, { valueCodeableConcept: { text: 'clotted' } });
  const b = of({ valueType: 'boolean' });
  assert.strictEqual(b.input, 'yes-no');
  assert.deepStrictEqual(toValue(b, false).value, { valueBoolean: false });
  const t = of({ valueType: 'text' });
  assert.deepStrictEqual(toValue(t, ' dry cough ').value, { valueString: 'dry cough' });
  const d = of({ valueType: 'date-time' });
  assert.deepStrictEqual(toValue(d, '2026-12-13T01:40', env).value, { valueDateTime: '2026-12-13T01:40:00+05:45' });
});

test('wrong or implausible input is refused in words', () => {
  const q = of({ valueType: 'quantity', unit: 'Cel', plausibleRange: { low: 25, high: 45 } });
  assert.match(toValue(q, 386).error, /outside the plausible range 25 to 45/);
  for (const raw of ['', 'hot', '1e1', null, NaN, Infinity]) assert.strictEqual(toValue(q, raw).ok, false, String(raw));
  assert.strictEqual(toValue(q, 25).ok, true);
  assert.strictEqual(toValue(q, 45).ok, true);
  assert.strictEqual(toValue(of({ valueType: 'coded', allowedValues: ['a'] }), 'b').ok, false);
  assert.strictEqual(toValue(of({ valueType: 'boolean' }), undefined).ok, false);
  assert.strictEqual(toValue(of({ valueType: 'boolean' }), 'yes').ok, false);
  assert.strictEqual(toValue(of({ valueType: 'text' }), '  ').ok, false);
  assert.strictEqual(toValue(of({ valueType: 'text' }), 'x'.repeat(1001)).ok, false);
  for (const raw of ['2026-02-30T10:00', '2026-12-13', 'now']) assert.strictEqual(toValue(of({ valueType: 'date-time' }), raw, env).ok, false, raw);
});

test('elements that are not inputs say why', () => {
  for (const kind of ['composite', 'derived', 'medication']) assert.strictEqual(fieldFor(element({ kind })).input, 'none');
  assert.match(fieldFor(element({ anchor: { codes: [] }, value: { valueType: 'text' } })).reason, /missing a code/);
  assert.match(fieldFor(element({})).reason, /no value type/);
  assert.strictEqual(fieldFor(element({ kind: 'condition', id: 'core.fever' })).input, 'presence');
  assert.match(fieldFor(element({ kind: 'condition', id: 'dm.type-2-diabetes' })).reason, /Problems/);
  assert.strictEqual(toValue(fieldFor(element({ kind: 'composite' })), '1').ok, false);
});
