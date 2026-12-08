'use strict';
// S1.03: contracts/coding-rules.json is well formed, and its valid and wrong-system examples behave as PLAN section 3 says.
// `check` below is a small reference reader of the rules, used only to prove the data says what is meant. The real
// coding-rule validator is row S2.05 (E2.3); it must give the same answers on contracts/coding-rules.examples.json.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', f), 'utf8'));
const R = read('coding-rules.json');
const E = read('coding-rules.examples.json');

const isSystem = (key, uri) => { const s = R.systems[key]; return !!s && (s.uri ? uri === s.uri : uri.startsWith(s.uriPrefix)); };
const isForbidden = (uri) => R.forbidden.uriPrefixes.some(p => uri.startsWith(p));

function ruleFor(element, category) {
  const hits = R.rules.filter(r => r.element === element);
  return hits.find(r => r.when && r.when.category === category) || hits.find(r => r.when && r.when.category === 'default') || hits.find(r => !r.when) || null;
}

// -> { ok: true } or { ok: false, problem: 'forbidden-system' | 'wrong-primary' | 'wrong-additional' | 'no-rule' | 'no-coding' }
function check({ element, category, onImport, codings }) {
  if (!codings || !codings.length) return { ok: false, problem: 'no-coding' };
  if (codings.some(c => isForbidden(c.system))) return { ok: false, problem: 'forbidden-system' };
  const rule = ruleFor(element, category);
  if (!rule) return { ok: false, problem: 'no-rule' };
  if (!rule.primary.some(k => isSystem(k, codings[0].system))) return { ok: false, problem: 'wrong-primary' };
  const extra = rule.alsoAllowed.filter(k => onImport || !(rule.alsoAllowedOnlyOnImport || []).includes(k));
  for (const c of codings.slice(1)) if (!extra.some(k => isSystem(k, c.system))) return { ok: false, problem: 'wrong-additional' };
  return { ok: true };
}

test('rules file is well formed', () => {
  const ids = R.rules.map(r => r.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'rule ids must be unique');
  for (const r of R.rules) {
    assert.ok(r.element && Array.isArray(r.primary) && r.primary.length, r.id + ': element and primary');
    assert.ok(Array.isArray(r.alsoAllowed), r.id + ': alsoAllowed');
    for (const k of [...r.primary, ...r.alsoAllowed]) assert.ok(R.systems[k], r.id + ': unknown system ' + k);
    for (const k of r.alsoAllowedOnlyOnImport || []) assert.ok(r.alsoAllowed.includes(k), r.id + ': import-only system must also be in alsoAllowed');
  }
  for (const s of Object.values(R.systems)) assert.ok(s.uri || s.uriPrefix);
});

test('E-06: no ICD system is allowed anywhere', () => {
  for (const r of R.rules) for (const k of [...r.primary, ...r.alsoAllowed]) {
    const s = R.systems[k]; assert.ok(!isForbidden(s.uri || s.uriPrefix), r.id + ' allows ' + k);
  }
  assert.ok(isForbidden('http://hl7.org/fhir/sid/icd-10-cm'));
});

test('PLAN section 3 decisions are in the rules', () => {
  const pick = (el, cat) => ruleFor(el, cat);
  assert.deepStrictEqual(pick('Condition.code').primary, ['snomed']);
  assert.deepStrictEqual(pick('Observation.code', 'laboratory').primary, ['loinc']);
  assert.deepStrictEqual(pick('Observation.code', 'vital-signs').primary, ['loinc']);       // E-04
  assert.deepStrictEqual(pick('Observation.code').primary, ['snomed']);
  assert.deepStrictEqual(pick('ServiceRequest.code', 'laboratory').primary, ['loinc']);
  assert.deepStrictEqual(pick('ServiceRequest.code').primary, ['snomed']);
  assert.deepStrictEqual(pick('DiagnosticReport.code').primary, ['loinc']);
  assert.deepStrictEqual(pick('Procedure.code').primary, ['snomed']);
  assert.deepStrictEqual(pick('medicationCodeableConcept').primary, ['rxnorm']);
  assert.deepStrictEqual([...pick('AllergyIntolerance.code').primary].sort(), ['rxnorm', 'snomed']);  // E-05
  assert.deepStrictEqual(pick('AllergyIntolerance.reaction.manifestation').primary, ['snomed']);
  assert.deepStrictEqual(pick('Immunization.vaccineCode').primary, ['snomed']);
  assert.deepStrictEqual(pick('Quantity.system').primary, ['ucum']);
  assert.deepStrictEqual(pick('Immunization.vaccineCode').alsoAllowedOnlyOnImport, ['cvx']);
});

test('every valid example passes', () => {
  assert.ok(E.valid.length >= 12);
  for (const ex of E.valid) assert.deepStrictEqual(check(ex), { ok: true }, ex.name);
});

test('every wrong-system example is refused for the stated reason', () => {
  assert.ok(E.wrong.length >= 12);
  for (const ex of E.wrong) assert.deepStrictEqual(check(ex), { ok: false, problem: ex.expect }, ex.name);
});

test('the examples cover each rule element at least once', () => {
  const seen = new Set([...E.valid, ...E.wrong].map(x => x.element));
  for (const r of R.rules.filter(r => !r.paths && r.element !== 'dosage route, form, site')) assert.ok(seen.has(r.element), 'no example for ' + r.element);
});

test('an empty coding list is refused: unmapped text is not a coding', () => {
  assert.deepStrictEqual(check({ element: 'Condition.code', codings: [] }), { ok: false, problem: 'no-coding' });
});
