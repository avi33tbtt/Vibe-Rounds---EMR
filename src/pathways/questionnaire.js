'use strict';
// S12.10a: a suggested pathway as an SDC Questionnaire, and a filled one as a QuestionnaireResponse. PROTOTYPE. Synthetic data only. Not for clinical use.
// Decision 2026-12-13 (recommended, owner: "take recommended decisions"): Questionnaire only, no PlanDefinition.
//   pathwayQuestionnaire(pathway) -> Questionnaire   pathway = one entry of VCF's `pathways` answer ({ pathwayId, pathwayVersion, pathwayName, reviewState, steps: [{ id, label, dueWithinHours? }] })
//   pathwayResponse(questionnaire, answers, { patientId, authored }) -> QuestionnaireResponse   answers = { <step id>: 'completed' | 'not-done' | 'in-progress' }
// Pure: no database, no clock, no randomness. The answer codes are the HL7 event-status system (a FHIR-required system, section 3 of PLAN.md), so no clinical code is guessed.
// Each step carries a local code in system `urn:vibe-rounds:pathway-step` (draft: it is the VCF step id).
// S12.10d3: a step VCF sends with a `code` { system, code, display? } also carries it, as coding[0] of the item and as an extension (STEP_CODE_URL) of the
// saved answer. SNOMED CT or LOINC only (the coding rules' systems); anything else refuses the whole pathway. Nothing is added to a step without one.
// Nothing here writes to the record or marks anything reviewed: a pathway that is not reviewed gives a `draft` Questionnaire and says so in its title.
const STATUS_SYSTEM = 'http://hl7.org/fhir/event-status';
const STEP_SYSTEM = 'urn:vibe-rounds:pathway-step';
const STEP_CODE_URL = 'urn:vibe-rounds:pathway-step-code';
const R = require('../../contracts/coding-rules.json');
const CODE_SYSTEMS = [R.systems.snomed.uri, R.systems.loinc.uri];
const ANSWERS = [['completed', 'Completed'], ['not-done', 'Not done'], ['in-progress', 'In progress']];
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const STEP_ID = /^[A-Za-z0-9._-]{1,64}$/;

class PathwayError extends Error { constructor(message) { super(message); this.name = 'PathwayError'; } }
const need = (ok, message) => { if (!ok) throw new PathwayError(message); };

function stepCoding(st) {
  const c = st.code;
  if (c === undefined) return null;
  need(c && typeof c === 'object' && !Array.isArray(c), `step ${st.id} has an unusable code`);
  need(CODE_SYSTEMS.includes(c.system), `step ${st.id}: a step code must be SNOMED CT or LOINC`);
  need(typeof c.code === 'string' && /^[A-Za-z0-9.-]{1,64}$/.test(c.code), `step ${st.id} has an unusable code`);
  return { system: c.system, code: c.code, ...(typeof c.display === 'string' && c.display.trim() ? { display: c.display.trim().slice(0, 200) } : {}) };
}

function pathwayQuestionnaire(p) {
  need(p && typeof p === 'object', 'the pathway must be an object');
  need(typeof p.pathwayId === 'string' && ID.test(p.pathwayId), 'pathwayId must be 1 to 64 letters, digits, "." or "-"');
  need(typeof p.pathwayVersion === 'string' && /^[A-Za-z0-9.+-]{1,32}$/.test(p.pathwayVersion), 'pathwayVersion must be a short version text');
  need(Array.isArray(p.steps) && p.steps.length > 0, 'the pathway lists no steps, so there is nothing to fill');
  const seen = new Set();
  const item = p.steps.map((st, i) => {
    need(st && typeof st.id === 'string' && STEP_ID.test(st.id), `step ${i + 1} has no usable id`);
    need(typeof st.label === 'string' && st.label.trim(), `step ${st.id} has no label`);
    need(!seen.has(st.id), `step id ${st.id} is used twice`);
    seen.add(st.id);
    const due = Number.isInteger(st.dueWithinHours) && st.dueWithinHours > 0 ? ` (within ${st.dueWithinHours} hour${st.dueWithinHours === 1 ? '' : 's'})` : '';
    const coding = stepCoding(st);
    return {
      linkId: `step.${st.id}`, code: [...(coding ? [coding] : []), { system: STEP_SYSTEM, code: st.id, display: st.label }], text: `${st.label}${due}`, type: 'choice', required: false,
      answerOption: ANSWERS.map(([code, display]) => ({ valueCoding: { system: STATUS_SYSTEM, code, display } })),
    };
  });
  const reviewed = p.reviewState === 'reviewed' || p.reviewState === 'published';
  const name = typeof p.pathwayName === 'string' && p.pathwayName ? p.pathwayName : p.pathwayId;
  return {
    resourceType: 'Questionnaire', id: `pathway-${p.pathwayId}-${p.pathwayVersion}`.replace(/[^A-Za-z0-9.-]/g, '-').slice(0, 64),
    meta: { tag: [{ system: 'urn:vibe-rounds:data', code: 'synthetic' }] },
    version: p.pathwayVersion, title: `${name}${reviewed ? '' : ' (draft, not reviewed)'}`, status: reviewed ? 'active' : 'draft', subjectType: ['Patient'], item,
  };
}

function pathwayResponse(q, answers, { patientId, authored } = {}) {
  need(q && q.resourceType === 'Questionnaire' && Array.isArray(q.item), 'a pathway Questionnaire is needed');
  need(typeof patientId === 'string' && ID.test(patientId), 'patientId must be a FHIR id');
  need(typeof authored === 'string' && !Number.isNaN(Date.parse(authored)), 'authored must be a date and time');
  need(answers && typeof answers === 'object' && !Array.isArray(answers), 'answers must be an object of step id to answer');
  const known = new Map(q.item.map((it) => [it.linkId.slice(5), it]));
  const item = [];
  for (const [id, a] of Object.entries(answers)) {
    need(known.has(id), `"${id}" is not a step of this pathway`);
    const hit = ANSWERS.find(([code]) => code === a);
    need(hit, `the answer for step ${id} must be one of ${ANSWERS.map((x) => x[0]).join(', ')}`);
    const coding = (known.get(id).code || []).find((c) => c.system !== STEP_SYSTEM);
    item.push({ linkId: `step.${id}`, ...(coding ? { extension: [{ url: STEP_CODE_URL, valueCoding: coding }] } : {}), text: known.get(id).text, answer: [{ valueCoding: { system: STATUS_SYSTEM, code: hit[0], display: hit[1] } }] });
  }
  need(item.length > 0, 'at least one step must be answered');
  item.sort((x, y) => q.item.findIndex((it) => it.linkId === x.linkId) - q.item.findIndex((it) => it.linkId === y.linkId));   // pathway order, whatever the order of the answers
  return {
    resourceType: 'QuestionnaireResponse', meta: { tag: [{ system: 'urn:vibe-rounds:data', code: 'synthetic' }] }, questionnaire: `Questionnaire/${q.id}`, status: 'completed',
    subject: { reference: `Patient/${patientId}` }, authored, item,
  };
}

module.exports = { pathwayQuestionnaire, pathwayResponse, PathwayError, ANSWERS, STATUS_SYSTEM, STEP_SYSTEM, STEP_CODE_URL };
