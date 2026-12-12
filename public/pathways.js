'use strict';

// S12.09c: what one suggested pathway says, as plain text lines (no DOM, so test/pathway-view.test.js can run it). Server text is never HTML.
function pathwayView(x, demoAnswer) {
  const stepText = (st, i) => `${i + 1}. ${st.label}${Number.isInteger(st.dueWithinHours) && st.dueWithinHours > 0 ? ` (within ${st.dueWithinHours} hour${st.dueWithinHours === 1 ? '' : 's'})` : ''}`;
  const steps = Array.isArray(x.steps) ? x.steps.filter((st) => st && typeof st.label === 'string' && st.label).map(stepText) : null;
  return {
    meta: `Pathway ${x.pathwayName || x.pathwayId}, version ${x.pathwayVersion} · review state: ${x.reviewState || 'not given'}${x.demo || demoAnswer ? ' · DEMO' : ''}`,
    why: typeof x.reason === 'string' && x.reason ? x.reason : '',
    text: x.text || '',
    stepsHeading: steps === null ? 'Steps: not given by this forms service.' : steps.length ? 'Steps:' : 'Steps: this pathway lists none.',
    steps: steps || []
  };
}
if (typeof module !== 'undefined') module.exports = { pathwayView };
// S5.14b: pathways VCF recommends, in the chart beside Forms. $ and charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse only, because forms.js asks VCF only for them and hands the answer on in the
// `suggestions` event: viewer and lab get no block and nothing is asked. "Fill pathway" (S12.10c, pathway-fill.js) records step statuses; nothing is run or ordered.
// "unavailable", "insufficient-context" and an answer without a `pathways` list (an older VCF) are said in words; they must never look like "no pathway".
if (typeof document !== 'undefined') {
  document.addEventListener('chart', () => {
    $('pathwayRows').replaceChildren();
    $('pathwayStatus').textContent = '';
    $('pathways').hidden = true;
  });

  document.addEventListener('suggestions', ({ detail: { patient, mine, r } }) => {
    if (mine !== charted || r.status === 401) return;       // only the newest chart draws; forms.js handles an ended session
    const say = (t) => { $('pathwayStatus').textContent = t; };
    $('pathways').hidden = false;
    $('pathwayRows').replaceChildren();
    if (r.status !== 200) return say('Pathway suggestions not loaded.');
    const b = r.body;
    if (b.status === 'unavailable') return say('Pathway suggestions are unavailable: ' + b.reason);
    if (b.status === 'insufficient-context') return say('The forms service could not judge from this record. This does not mean there is no pathway to suggest.');
    if (b.status !== 'ok') return say('Pathway suggestions not loaded: the answer was not understood.');
    if (b.pathways === undefined) return say('This forms service does not report pathways, so none can be shown. This does not mean there is none to suggest.');
    if (!Array.isArray(b.pathways)) return say('Pathway suggestions not loaded: the answer was not understood.');
    $('pathwayRows').replaceChildren(...b.pathways.map((x) => {
      const v = pathwayView(x, b.demo), li = document.createElement('li');
      const para = (cls, t) => { const p = document.createElement('p'); p.className = cls; p.textContent = t; return p; };
      li.append(para('note-meta', v.meta), para('note-text', v.text));
      if (v.why) li.append(para('note-meta', 'Why suggested: ' + v.why));
      li.append(para('note-meta', v.stepsHeading));
      if (v.steps.length) { const ol = document.createElement('ol'); ol.className = 'pathway-steps'; for (const t of v.steps) { const s = document.createElement('li'); s.textContent = t; ol.append(s); } li.append(ol); }
      const fill = document.createElement('button');
      fill.type = 'button';
      fill.textContent = 'Fill pathway';
      fill.setAttribute('aria-label', `Fill pathway ${x.pathwayName || x.pathwayId}`);
      fill.addEventListener('click', () => openPathway(patient, x.pathwayId));
      if (v.steps.length) li.append(fill);
      return li;
    }));
    say(b.pathways.length ? `${b.pathways.length} suggested pathway(s).` : 'No pathways suggested.');
  });
}
