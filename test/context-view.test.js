'use strict';
// S14.08b: the wording of the encounter workspace (public/context-view.js). No database, no browser. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { elementView, pathwayLine, stepFields, valueFor, problemText, summaryText } = require('../public/context-view.js');

const temp = { id: 'core.body-temperature', version: '0.1.0', name: 'Body temperature', because: ['core.fever'], missing: ['core.body-temperature'], draft: true,
  field: { input: 'number', unit: 'Cel', unitLabel: '°C', range: { low: 25, high: 45 } } };

test('a number element shows its unit, plausible range, why asked and the draft mark', () => {
  const v = elementView(temp);
  assert.deepStrictEqual([v.input, v.unit, v.hint], ['number', '°C', '°C, plausible 25 to 45']);
  assert.strictEqual(v.meta, 'core.body-temperature 0.1.0 · DRAFT, not reviewed');
  assert.strictEqual(v.why, 'Asked because of: core.fever. No recent value of: core.body-temperature.');
});

test('each input type, and an element that cannot be entered says why', () => {
  const of = (field) => elementView({ id: 'x', name: 'X', field });
  assert.deepStrictEqual(of({ input: 'select', options: ['a', 'b'] }).options, ['a', 'b']);
  assert.strictEqual(of({ input: 'presence' }).input, 'presence');
  const none = of({ input: 'none', reason: 'a diagnosis: record it in Problems' });
  assert.deepStrictEqual([none.input, none.reason], ['none', 'a diagnosis: record it in Problems']);
  assert.strictEqual(of({ input: 'surprise' }).input, 'none', 'an unknown input is never drawn');
  assert.match(of(undefined).reason, /cannot be entered/);
});

test('typed input becomes the value the route takes, or an error in words', () => {
  const num = elementView(temp), yn = elementView({ id: 'y', field: { input: 'yes-no' } }), sel = elementView({ id: 's', field: { input: 'select', options: ['a'] } });
  assert.deepStrictEqual(valueFor(num, ' 38.6 '), { ok: true, value: '38.6' });
  assert.strictEqual(valueFor(num, '  ').ok, false);
  assert.deepStrictEqual(valueFor(yn, 'no'), { ok: true, value: false });
  assert.strictEqual(valueFor(yn, '').error, 'Answer yes or no.');
  assert.strictEqual(valueFor(sel, 'z').ok, false);
  assert.deepStrictEqual(valueFor(elementView({ id: 'p', field: { input: 'presence' } }), true), { ok: true, value: true });
});

test('a failure is said in words and never looks like an empty list', () => {
  assert.match(problemText(200, { status: 'unavailable', reason: 'no relation content is installed' }), /unavailable: no relation content is installed\. Nothing was saved/);
  assert.match(problemText(200, { status: 'insufficient-context', reason: 'x' }), /could not judge/);
  assert.strictEqual(problemText(401, {}), 'Your session ended. Sign in again.');
  assert.strictEqual(problemText(422, { error: { code: 'VALIDATION', message: 'Body temperature: 99 °C is outside the plausible range 25 to 45' } }), 'Not done: Body temperature: 99 °C is outside the plausible range 25 to 45');
  assert.strictEqual(problemText(403, { error: 'no' }), 'Not done: no');
  assert.match(problemText(0, {}), /^Not done:/);
  assert.strictEqual(problemText(200, { status: 'ok' }), '');
});

test('the summary and pathway line are plain text', () => {
  assert.strictEqual(summaryText({ elements: [], pathways: [], gaps: [] }), 'No element is asked for now; no pathway suggested.');
  assert.match(summaryText({ elements: [1], pathways: [1, 2], gaps: [1], demo: true }), /^1 element\(s\) to capture; 2 suggested pathway\(s\)\. 1 relation\(s\) could not be judged for lack of data\. DEMO/);
  assert.deepStrictEqual(pathwayLine({ id: 'p', name: '<b>Fever</b>', version: '1', because: ['core.fever'] }), { title: '<b>Fever</b>', meta: 'p 1', why: 'Asked because of: core.fever.' });
});

test('S14.09d: a step records a value field only for an element that can be typed', () => {
  const pathway = { steps: [
    { id: 'chart-temp', elements: [{ id: 'core.body-temperature', name: 'Body temperature', field: temp.field }] },
    { id: 'review', elements: [] },
    { id: 'gap', elements: [{ id: 'core.missing', name: 'core.missing', field: null }] },
    { id: 'dx', elements: [{ id: 'core.dx', name: 'Dx', field: { input: 'none', reason: 'a diagnosis: record it in Problems' } }] },
    { id: 'sym', elements: [{ id: 'core.fever', name: 'Fever', field: { input: 'presence' } }] },
    { id: 'second', elements: [{ id: 'core.dx', name: 'Dx', field: { input: 'none' } }, { id: 'core.pulse', name: 'Pulse', field: { input: 'number', unit: '/min' } }] }
  ] };
  const f = stepFields(pathway);
  assert.deepStrictEqual(Object.keys(f), ['chart-temp', 'second']);
  assert.deepStrictEqual([f['chart-temp'].id, f['chart-temp'].unit, f.second.id], ['core.body-temperature', '°C', 'core.pulse']);
  assert.deepStrictEqual(stepFields({ steps: null }), {}, 'an older-format pathway has no fields');
  assert.deepStrictEqual(stepFields(undefined), {});
});
