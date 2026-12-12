'use strict';
// S14.03: element -> input field, and typed input -> FHIR value. Pure. PROTOTYPE. Synthetic data only. Not for clinical use.
//   fieldFor(element)        -> { id, version, name, input, ... }; input 'none' carries the reason in words
//   toValue(field, raw, env) -> { ok: true, value: {value...} } or { ok: false, error }
// 'presence' is a symptom element: it has no value, and the writer (S14.04) records it as a complaint.
const { withOffset } = require('../server/clock');
const { validDate } = require('../store/validate');

const UCUM = 'http://unitsofmeasure.org';
const INPUTS = { quantity: 'number', coded: 'select', boolean: 'yes-no', text: 'text', 'date-time': 'date-time' };
const UNIT_LABELS = { Cel: '°C' };
const NUMBER = /^-?\d+(\.\d+)?$/;
const MAX_TEXT = 1000;
// The element format does not tell a symptom from a diagnosis, so the symptoms are named here (owner 2026-12-13).
const SYMPTOMS = new Set(['core.fever', 'snake.bite']);

const none = (base, reason) => ({ ...base, input: 'none', reason });

function fieldFor(el) {
  const code = el.anchor.codes[0] || null;
  const base = { id: el.id, version: el.version, name: el.name, kind: el.kind, code: code && { system: code.system, code: code.code } };
  if (el.kind === 'composite') return none(base, 'a group of elements, not an input');
  if (el.kind === 'derived') return none(base, 'worked out from other elements, not entered');
  if (el.kind === 'medication') return none(base, 'record it in Medications');   // O-5
  if (!code) return none(base, 'missing a code, so it cannot be saved');
  const v = el.value;
  if (!v) {
    if (el.kind === 'condition') return SYMPTOMS.has(el.id) ? { ...base, input: 'presence' } : none(base, 'a diagnosis: record it in Problems');
    // Blood pressure is the one observation without a value type today (O-6).
    return none(base, el.kind === 'observation' ? 'no value type; record it with the existing screen' : 'record it with the existing screen');
  }
  if (!Object.hasOwn(INPUTS, v.valueType)) return none(base, 'unknown value type: ' + v.valueType);
  const field = { ...base, input: INPUTS[v.valueType], valueType: v.valueType };
  if (v.valueType === 'quantity') Object.assign(field, { unit: v.unit, unitLabel: UNIT_LABELS[v.unit] || v.unit, range: v.plausibleRange || null });
  if (v.valueType === 'coded') field.options = [...v.allowedValues];
  return field;
}

const bad = (error) => ({ ok: false, error });
const good = (value) => ({ ok: true, value });

function toValue(field, raw, env = process.env) {
  const name = field.name;
  if (field.input === 'number') {
    const n = typeof raw === 'number' ? raw : (typeof raw === 'string' && NUMBER.test(raw.trim()) ? Number(raw.trim()) : NaN);
    if (!Number.isFinite(n)) return bad(`${name}: enter a number`);
    const r = field.range;
    if (r && (n < r.low || n > r.high)) return bad(`${name}: ${n} ${field.unitLabel} is outside the plausible range ${r.low} to ${r.high}`);
    return good({ valueQuantity: { value: n, unit: field.unitLabel, system: UCUM, code: field.unit } });
  }
  // The element format lists allowed values as words, without codes, so only text is written.
  if (field.input === 'select') return field.options.includes(raw) ? good({ valueCodeableConcept: { text: raw } }) : bad(`${name}: choose one of ${field.options.join(', ')}`);
  if (field.input === 'yes-no') return typeof raw === 'boolean' ? good({ valueBoolean: raw }) : bad(`${name}: answer yes or no`);
  if (field.input === 'text') {
    const t = typeof raw === 'string' ? raw.trim() : '';
    if (!t) return bad(`${name}: enter some text`);
    return t.length <= MAX_TEXT ? good({ valueString: t }) : bad(`${name}: at most ${MAX_TEXT} characters`);
  }
  if (field.input === 'date-time') {
    const s = withOffset(typeof raw === 'string' ? raw : '', env);
    return s.includes('T') && validDate(s) ? good({ valueDateTime: s }) : bad(`${name}: enter a real date and time`);
  }
  return bad(`${name}: ${field.reason || 'takes no value'}`);
}

module.exports = { fieldFor, toValue };
