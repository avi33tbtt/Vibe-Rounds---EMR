'use strict';
// S5.07e1: form suggestions from VCF in the chart. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse only: other roles have no block and nothing is asked.
// "unavailable" and "insufficient-context" are said in words; they must never look like "nothing to suggest".
let canSeeForms = false;

async function loadForms(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/suggest`, {});
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  const say = (t) => { $('formStatus').textContent = t; };
  if (r.status !== 200) return say('Form suggestions not loaded: ' + r.body.error);
  const b = r.body;
  if (b.status === 'unavailable') return say('Form suggestions are unavailable: ' + b.reason);
  if (b.status === 'insufficient-context') return say('The forms service could not judge from this record. This does not mean there is nothing to suggest.');
  if (b.status !== 'ok' || !Array.isArray(b.suggestions)) return say('Form suggestions not loaded: the answer was not understood.');
  $('formRows').replaceChildren(...b.suggestions.map((x) => {
    const li = document.createElement('li'), meta = document.createElement('p'), text = document.createElement('p');
    meta.className = 'note-meta';
    meta.textContent = `Form ${x.formId}, version ${x.formVersion} · review state: ${x.reviewState || 'not given'}${x.demo || b.demo ? ' · DEMO' : ''}`;
    text.className = 'note-text';
    text.textContent = x.text || '';
    li.append(meta, text);
    return li;
  }));
  say(b.suggestions.length ? `${b.suggestions.length} suggested form(s).` : 'No forms suggested.');
}

document.addEventListener('session', ({ detail: user }) => { canSeeForms = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  $('formRows').replaceChildren();
  $('forms').hidden = !(patient && canSeeForms);
  $('formStatus').textContent = patient && canSeeForms ? 'Loading…' : '';
  if (patient && canSeeForms) loadForms(patient, charted);
});
