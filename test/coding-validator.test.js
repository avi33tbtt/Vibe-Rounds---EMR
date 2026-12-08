'use strict';
// S2.05a: the coding-rule validator agrees with contracts/coding-rules.examples.json, accepts all fixtures,
// and refuses ICD and wrong systems in the coded places of each resource type.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { checkCodings, validateResourceCodings } = require('../src/store/coding');

const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', f), 'utf8'));
const E = read('coding-rules.examples.json');
const index = read('fixtures/index.json');
const fixtures = index.bundles.flatMap(b => read('fixtures/' + b.file).entry.map(e => e.resource));

const SN = 'http://snomed.info/sct', LN = 'http://loinc.org', RX = 'http://www.nlm.nih.gov/research/umls/rxnorm', UC = 'http://unitsofmeasure.org';
const ICD = 'http://hl7.org/fhir/sid/icd-10';
const cc = (system, code = '1') => ({ coding: [{ system, code }] });
const problems = (r, o) => validateResourceCodings(r, o).problems.map(p => `${p.path}:${p.problem}`);

test('every valid example passes and every wrong example is refused for the stated reason', () => {
  assert.ok(E.valid.length >= 12 && E.wrong.length >= 12);
  for (const ex of E.valid) assert.deepStrictEqual(checkCodings(ex), { ok: true }, ex.name);
  for (const ex of E.wrong) assert.deepStrictEqual(checkCodings(ex), { ok: false, problem: ex.expect }, ex.name);
});

test('no codings, a coding with no system, and an element with no rule', () => {
  assert.strictEqual(checkCodings({ element: 'Condition.code', codings: [] }).problem, 'no-coding');
  assert.strictEqual(checkCodings({ element: 'Condition.code' }).problem, 'no-coding');
  assert.strictEqual(checkCodings({ element: 'Condition.code', codings: [{ code: '1' }] }).problem, 'no-system');
  assert.strictEqual(checkCodings({ element: 'Condition.code', codings: [null] }).problem, 'no-system');
  assert.strictEqual(checkCodings({ element: 'Patient.nothing', codings: [{ system: SN, code: '1' }] }).problem, 'no-rule');
});

test('all 27 fixture resources pass with nothing unmapped', () => {
  assert.strictEqual(fixtures.length, 27);
  for (const r of fixtures) assert.deepStrictEqual(validateResourceCodings(r), { problems: [], unmapped: [] }, r.resourceType + ' ' + r.id);
});

test('ICD is refused in the coded place and anywhere else in the record', () => {
  assert.deepStrictEqual(problems({ resourceType: 'Condition', code: cc(ICD, 'E11') }), ['code.coding[0]:forbidden-system']);
  assert.deepStrictEqual(problems({ resourceType: 'Condition', code: { coding: [{ system: SN, code: '1' }, { system: ICD, code: 'E11' }] } }), ['code.coding[1]:forbidden-system']);
  assert.deepStrictEqual(problems({ resourceType: 'Patient', extension: [{ valueCodeableConcept: cc('http://hl7.org/fhir/sid/icd-10-cm') }] }), ['extension[0].valueCodeableConcept.coding[0]:forbidden-system']);
  assert.deepStrictEqual(problems({ resourceType: 'Encounter', reasonCode: [cc('http://id.who.int/icd/release/11/mms')] }), ['reasonCode[0].coding[0]:forbidden-system']);
});

test('wrong primary system in each coded place', () => {
  const lab = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }];
  const vit = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }];
  const cases = [
    [{ resourceType: 'Condition', code: cc(LN) }, 'code:wrong-primary'],
    [{ resourceType: 'Observation', category: lab, code: cc(SN) }, 'code:wrong-primary'],
    [{ resourceType: 'Observation', category: vit, code: cc(SN) }, 'code:wrong-primary'],
    [{ resourceType: 'Observation', code: cc(LN) }, 'code:wrong-primary'],
    [{ resourceType: 'Observation', category: vit, code: cc(LN), component: [{ code: cc(SN) }] }, 'component[0].code:wrong-primary'],
    [{ resourceType: 'Observation', code: cc(SN), valueCodeableConcept: cc(LN) }, 'valueCodeableConcept:wrong-primary'],
    [{ resourceType: 'Observation', category: lab, code: cc(LN), valueQuantity: { value: 1, system: 'http://example.org/units' } }, 'valueQuantity.system:wrong-primary'],
    [{ resourceType: 'ServiceRequest', category: lab, code: cc(SN) }, 'code:wrong-primary'],
    [{ resourceType: 'DiagnosticReport', code: cc(SN) }, 'code:wrong-primary'],
    [{ resourceType: 'Procedure', code: cc(LN) }, 'code:wrong-primary'],
    [{ resourceType: 'Procedure', code: cc(SN), bodySite: [cc(LN)] }, 'bodySite[0]:wrong-primary'],
    [{ resourceType: 'Immunization', vaccineCode: cc(RX) }, 'vaccineCode:wrong-primary'],
    [{ resourceType: 'MedicationRequest', medicationCodeableConcept: cc(SN) }, 'medicationCodeableConcept:wrong-primary'],
    [{ resourceType: 'MedicationStatement', medicationCodeableConcept: cc(RX), dosage: [{ route: cc(RX) }] }, 'dosage[0].route:wrong-primary'],
    [{ resourceType: 'MedicationRequest', medicationCodeableConcept: cc(RX), dosageInstruction: [{ site: cc(LN) }] }, 'dosageInstruction[0].site:wrong-primary'],
    [{ resourceType: 'AllergyIntolerance', code: cc(LN) }, 'code:wrong-primary'],
    [{ resourceType: 'AllergyIntolerance', code: cc(RX), reaction: [{ manifestation: [cc(RX)] }] }, 'reaction[0].manifestation[0]:wrong-primary'],
    [{ resourceType: 'Specimen', type: cc(LN) }, 'type:wrong-primary'],
  ];
  for (const [r, want] of cases) assert.deepStrictEqual(problems(r), [want], r.resourceType + ' ' + want);
});

test('valid variants: either allergy system first, local code second, CVX only on import', () => {
  assert.deepStrictEqual(problems({ resourceType: 'AllergyIntolerance', code: cc(RX) }), []);
  assert.deepStrictEqual(problems({ resourceType: 'AllergyIntolerance', code: cc(SN) }), []);
  assert.deepStrictEqual(problems({ resourceType: 'Condition', code: { coding: [{ system: SN, code: '1' }, { system: 'urn:vibe-rounds:local:problems', code: 'X' }] } }), []);
  const v = { resourceType: 'Immunization', vaccineCode: { coding: [{ system: SN, code: '1' }, { system: 'http://hl7.org/fhir/sid/cvx', code: '3' }] } };
  assert.deepStrictEqual(problems(v), ['vaccineCode:wrong-additional']);
  assert.deepStrictEqual(problems(v, { onImport: true }), []);
  assert.deepStrictEqual(problems({ resourceType: 'Observation', code: cc(LN), category: [{ coding: [{ system: 'x', code: 'vital-signs' }] }], valueQuantity: { value: 1, system: UC } }), []);
});

test('text-only concepts are listed as unmapped, not refused; empty ones are refused', () => {
  const r = { resourceType: 'Condition', code: { text: 'sore knee' } };
  assert.deepStrictEqual(validateResourceCodings(r), { problems: [], unmapped: ['code'] });
  assert.deepStrictEqual(validateResourceCodings({ resourceType: 'Procedure', code: cc(SN), bodySite: [{ coding: [], text: 'left knee' }] }).unmapped, ['bodySite[0]']);
  assert.deepStrictEqual(problems({ resourceType: 'Condition', code: {} }), ['code:no-coding']);
  assert.deepStrictEqual(problems({ resourceType: 'Condition', code: { coding: [] } }), ['code:no-coding']);
});

test('types with no coding rules pass; junk input never throws; input is never changed', () => {
  assert.deepStrictEqual(problems({ resourceType: 'Patient', name: [{ family: 'Test' }] }), []);
  for (const junk of [null, undefined, 5, 'x', [], {}, { resourceType: 'Observation', component: [null, 3], category: 'x' }, { resourceType: 'Procedure', bodySite: 'x' }]) assert.doesNotThrow(() => validateResourceCodings(junk));
  const r = { resourceType: 'Condition', code: cc(ICD) }, copy = JSON.stringify(r);
  validateResourceCodings(r); assert.strictEqual(JSON.stringify(r), copy);
});
