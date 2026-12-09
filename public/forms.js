'use strict';
// S5.07e1: form suggestions from VCF in the chart. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse only: other roles have no block and nothing is asked.
// "unavailable" and "insufficient-context" are said in words; they must never look like "nothing to suggest".
// S5.07e2b: "Open form" draws VCF's items with the prefilled values and where each came from. Nothing is sent or stored from here (S5.07e3).
let canSeeForms = false, formsAsked = 0;   // only the newest opened form may draw
const VALUE_KEYS = { decimal: 'valueDecimal', integer: 'valueInteger', string: 'valueString', text: 'valueString' };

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
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = 'Open form';
    open.setAttribute('aria-label', `Open form ${x.formId}`);
    open.addEventListener('click', () => openForm(patient, x));
    li.append(meta, text, open);
    return li;
  }));
  say(b.suggestions.length ? `${b.suggestions.length} suggested form(s).` : 'No forms suggested.');
}

function closeForm() {
  formsAsked++;
  $('formFields').replaceChildren();
  $('formOpen').hidden = true;
  $('formTitle').textContent = $('formOpenStatus').textContent = '';
}

const line = (tag, className, text) => { const e = document.createElement(tag); e.className = className; e.textContent = text; return e; };

// One element per questionnaire item. A type this screen cannot draw is said so, never left out.
function drawItems(items, answers, sources) {
  return (items || []).flatMap((item) => {
    const label = item.text || item.linkId;
    if (item.type === 'group') return [line('h6', '', label), ...drawItems(item.item, answers, sources)];
    if (item.type === 'display') return [line('p', 'note-text', label)];
    const key = VALUE_KEYS[item.type];
    if (!key || item.repeats || item.item) return [line('p', 'error', `${label}: this screen cannot draw this kind of question (${item.type}).`)];
    const box = document.createElement('div'), name = document.createElement('label'), input = document.createElement('input');
    const source = sources.get(item.linkId);
    const unit = (source && source.unit) || (item.extension || []).map((e) => e.valueCoding && e.valueCoding.code).find(Boolean);
    input.id = 'formItem-' + item.linkId;
    input.dataset.linkId = item.linkId;
    input.type = key === 'valueString' ? 'text' : 'number';
    if (input.type === 'number') input.step = item.type === 'integer' ? '1' : 'any';
    const given = answers.get(item.linkId);
    if (given && given[key] !== undefined) input.value = given[key];
    name.htmlFor = input.id;
    name.textContent = unit ? `${label} (${unit})` : label;
    box.append(name, ' ', input);
    if (source && source.source) box.append(line('p', 'note-meta', `Prefilled from a result of ${source.source.date} (${source.source.ageDays} days old). Check it before use.`));
    return [box];
  });
}

async function openForm(patient, suggestion) {
  closeForm();
  const mine = formsAsked, chart = charted;
  const say = (t) => { $('formOpenStatus').textContent = t; };
  $('formOpen').hidden = false;
  $('formTitle').textContent = `Form ${suggestion.formId}, version ${suggestion.formVersion}`;
  say('Loading…');
  const base = `/patients/${encodeURIComponent(patient.id)}`;
  const query = `?formId=${encodeURIComponent(suggestion.formId)}&version=${encodeURIComponent(suggestion.formVersion)}`;
  const [q, p] = await Promise.all([api(`${base}/questionnaire${query}`), api(`${base}/prefill${query}`, {})]);
  if (mine !== formsAsked || chart !== charted) return;
  for (const r of [q, p]) {
    if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
    if (r.body.status === 'unavailable') return say('The form is unavailable: ' + r.body.reason);
    if (r.status !== 200) return say('The form was not opened: ' + ((r.body.error && r.body.error.message) || r.body.error));
    if (r.body.status !== 'ok') return say(`The form was not opened: the forms service answered "${r.body.status}".`);
  }
  const answers = new Map(), walk = (items) => (items || []).forEach((i) => { if (i.answer) answers.set(i.linkId, i.answer[0]); walk(i.item); });
  walk(p.body.response && p.body.response.item);
  $('formFields').replaceChildren(...drawItems(q.body.questionnaire.item, answers, new Map((p.body.prefilled || []).map((x) => [x.linkId, x]))));
  $('formTitle').textContent = `${q.body.questionnaire.title || suggestion.formId} (version ${suggestion.formVersion}, ${q.body.formStatus})`;
  say('Filled values are not saved.');
  $('formTitle').focus();
}

document.addEventListener('session', ({ detail: user }) => { canSeeForms = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  closeForm();
  $('formRows').replaceChildren();
  $('forms').hidden = !(patient && canSeeForms);
  $('formStatus').textContent = patient && canSeeForms ? 'Loading…' : '';
  if (patient && canSeeForms) loadForms(patient, charted);
});
