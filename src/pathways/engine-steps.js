'use strict';
// S14.09a: an engine pathway (one entry of `evaluate(...).pathways`) in the shape the pathway form already takes (S12.10a), so the same
// Questionnaire and response builders serve the engine. Pure. PROTOTYPE. Synthetic data only. Not for clinical use.
//   enginePathwayInput(entry) -> { pathwayId, pathwayVersion, pathwayName, reviewState, steps: [{ id, label, dueWithinHours?, code? }] }
// `steps` null (an older-format pathway) or empty gives no steps, which pathwayQuestionnaire refuses in words: never an empty form.
// Element and form names on a step are not part of that shape: recording a value in a step is S14.09c, not here.
// `draft` on the entry becomes reviewState 'draft'; anything else is 'reviewed' only because the engine said it was not draft.
function enginePathwayInput(entry) {
  const e = entry || {};
  return {
    pathwayId: e.id, pathwayVersion: e.version, pathwayName: e.name || e.id,
    reviewState: e.draft ? 'draft' : 'reviewed',
    steps: Array.isArray(e.steps) ? e.steps.map(({ id, label, dueWithinHours, code }) => ({ id, label, ...(dueWithinHours ? { dueWithinHours } : {}), ...(code ? { code } : {}) })) : []
  };
}

module.exports = { enginePathwayInput };
