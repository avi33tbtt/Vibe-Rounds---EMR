'use strict';
// S5.14b: pathways VCF recommends, in the chart beside Forms. $ and charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse only, because forms.js asks VCF only for them and hands the answer on in the
// `suggestions` event: viewer and lab get no block and nothing is asked. There is no button: the EMR does not run pathways, it only names them.
// "unavailable", "insufficient-context" and an answer without a `pathways` list (an older VCF) are said in words; they must never look like "no pathway".
document.addEventListener('chart', () => {
  $('pathwayRows').replaceChildren();
  $('pathwayStatus').textContent = '';
  $('pathways').hidden = true;
});

document.addEventListener('suggestions', ({ detail: { mine, r } }) => {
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
    const li = document.createElement('li'), meta = document.createElement('p'), text = document.createElement('p');
    meta.className = 'note-meta';
    meta.textContent = `Pathway ${x.pathwayName || x.pathwayId}, version ${x.pathwayVersion} · review state: ${x.reviewState || 'not given'}${x.demo || b.demo ? ' · DEMO' : ''}`;
    text.className = 'note-text';
    text.textContent = x.text || '';
    li.append(meta, text);
    return li;
  }));
  say(b.pathways.length ? `${b.pathways.length} suggested pathway(s).` : 'No pathways suggested.');
});
