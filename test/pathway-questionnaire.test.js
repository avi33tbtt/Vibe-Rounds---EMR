'use strict';
// S12.10a: a suggested pathway becomes an SDC Questionnaire; a filled one a QuestionnaireResponse. Pure, no database. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { pathwayQuestionnaire, pathwayResponse, PathwayError, STATUS_SYSTEM } = require('../src/pathways/questionnaire.js');

const fever = { pathwayId: 'core.fever-chart', pathwayVersion: '0.1.0', pathwayName: 'Fever charting', reviewState: 'draft',
  steps: [{ id: 'measure', label: 'Measure temperature', dueWithinHours: 6 }, { id: 'review', label: 'Review the chart', dueWithinHours: 1 }, { id: 'document', label: 'Documentation' }] };
const bad = (p, re) => assert.throws(() => pathwayQuestionnaire(p), (e) => e instanceof PathwayError && re.test(e.message));

test('a draft pathway gives a draft Questionnaire with one choice item per step, in order, answers from the HL7 event-status system', () => {
  const q = pathwayQuestionnaire(fever);
  assert.deepStrictEqual([q.resourceType, q.status, q.id, q.title], ['Questionnaire', 'draft', 'pathway-core.fever-chart-0.1.0', 'Fever charting (draft, not reviewed)']);
  assert.deepStrictEqual(q.item.map((i) => i.linkId), ['step.measure', 'step.review', 'step.document']);
  assert.strictEqual(q.item[0].text, 'Measure temperature (within 6 hours)');
  assert.strictEqual(q.item[1].text, 'Review the chart (within 1 hour)');
  assert.strictEqual(q.item[2].text, 'Documentation');
  assert.ok(q.item.every((i) => i.type === 'choice' && i.answerOption.every((o) => o.valueCoding.system === STATUS_SYSTEM)));
  assert.deepStrictEqual(q.item[0].answerOption.map((o) => o.valueCoding.code), ['completed', 'not-done', 'in-progress']);
  assert.strictEqual(pathwayQuestionnaire({ ...fever, reviewState: 'reviewed' }).status, 'active');
  assert.deepStrictEqual(pathwayQuestionnaire(fever), q, 'same input, same output');
});

test('a pathway that cannot be filled is refused in words, never guessed', () => {
  bad({ ...fever, steps: [] }, /no steps/);
  bad({ ...fever, steps: undefined }, /no steps/);
  bad({ ...fever, steps: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] }, /used twice/);
  bad({ ...fever, steps: [{ id: 'a b', label: 'A' }] }, /no usable id/);
  bad({ ...fever, steps: [{ id: 'a', label: ' ' }] }, /no label/);
  bad({ ...fever, pathwayId: 'a/b' }, /pathwayId/);
  bad(null, /object/);
});

test('answers become a completed QuestionnaireResponse in pathway order; unknown steps, answers and an empty form are refused', () => {
  const q = pathwayQuestionnaire(fever), ctx = { patientId: 'p1', authored: '2026-12-13T09:00:00Z' };
  const r = pathwayResponse(q, { document: 'in-progress', measure: 'completed' }, ctx);
  assert.deepStrictEqual([r.resourceType, r.status, r.questionnaire, r.subject.reference], ['QuestionnaireResponse', 'completed', 'Questionnaire/pathway-core.fever-chart-0.1.0', 'Patient/p1']);
  assert.deepStrictEqual(r.item.map((i) => [i.linkId, i.answer[0].valueCoding.code]), [['step.measure', 'completed'], ['step.document', 'in-progress']]);
  const refuse = (a, re, c = ctx) => assert.throws(() => pathwayResponse(q, a, c), (e) => e instanceof PathwayError && re.test(e.message));
  refuse({ nope: 'completed' }, /not a step/);
  refuse({ measure: 'done' }, /must be one of/);
  refuse({}, /at least one/);
  refuse({ measure: 'completed' }, /patientId/, { ...ctx, patientId: '../x' });
  refuse({ measure: 'completed' }, /authored/, { ...ctx, authored: 'yesterday' });
  refuse([], /object/);
});

test('S12.10d3: a coded step carries its code in the form and the response; another system refuses the pathway', () => {
  const code = { system: 'http://loinc.org', code: '8310-5', display: 'Body temperature' };
  const coded = { ...fever, steps: [{ id: 'measure', label: 'Measure', code }, { id: 'review', label: 'Review' }] };
  const q = pathwayQuestionnaire(coded);
  assert.deepStrictEqual(q.item.map((i) => i.code.map((c) => c.code)), [['8310-5', 'measure'], ['review']]);
  const r = pathwayResponse(q, { measure: 'completed', review: 'not-done' }, { patientId: 'p1', authored: '2026-12-13T09:00:00Z' });
  assert.deepStrictEqual(r.item.map((i) => i.extension), [[{ url: 'urn:vibe-rounds:pathway-step-code', valueCoding: code }], undefined]);
  for (const system of ['http://hl7.org/fhir/sid/icd-10', 'http://www.nlm.nih.gov/research/umls/rxnorm']) bad({ ...fever, steps: [{ id: 'a', label: 'A', code: { system, code: '1' } }] }, /SNOMED CT or LOINC/);
  bad({ ...fever, steps: [{ id: 'a', label: 'A', code: { system: 'http://loinc.org', code: 'a b' } }] }, /unusable code/);
});
