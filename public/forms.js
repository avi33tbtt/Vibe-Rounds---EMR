'use strict';
// S5.07e1: form suggestions from VCF in the chart. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse only: other roles have no block and nothing is asked.
// "unavailable" and "insufficient-context" are said in words; they must never look like "nothing to suggest".
// S5.07e3: "Check form" sends the completed form to /extract and keeps the answer in `extracted` for S5.07f. Nothing is stored.
// S5.07f: the doctor keeps or drops each extracted observation (none kept at first), then one click on Save sends /forms/save. Nobody else sees the Save button.
// S5.08b: "Download case for VCF" saves GET /export (the Bundle /suggest sends) as a file. Same roles as the block it sits in.
// S5.07e2b: "Open form" draws VCF's items with the prefilled values and where each came from. Nothing is sent or stored from here (S5.07e3).
let chartedPatient = null, canSeeForms = false, isDoctor = false, formsAsked = 0, openedForm = null, extracted = null;   // only the newest opened form may draw
const VALUE_KEYS = { decimal: 'valueDecimal', integer: 'valueInteger', string: 'valueString', text: 'valueString' };

async function loadForms(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/suggest`, {});
  if (mine !== charted) return;
  document.dispatchEvent(new CustomEvent('suggestions', { detail: { patient, mine, r } }));   // S5.14b: the pathways block reads the same answer (one request)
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
  openedForm = extracted = null;
  $('formExtract').hidden = true;
  $('formExtractStatus').textContent = '';
  $('formExtracted').replaceChildren();
  $('formSave').hidden = true;
  $('formSaveStatus').textContent = '';
}

// The answers typed on screen, as a completed QuestionnaireResponse. Empty boxes are left out.
function buildResponse(patient, suggestion) {
  const item = [];
  for (const input of $('formFields').querySelectorAll('input[data-link-id]')) {
    if (input.value.trim() === '') continue;
    const key = input.dataset.valueKey, n = Number(input.value);
    if (key !== 'valueString' && !Number.isFinite(n)) throw new Error(`${input.labels[0].textContent}: not a number.`);
    if (key === 'valueInteger' && !Number.isInteger(n)) throw new Error(`${input.labels[0].textContent}: a whole number is needed.`);
    item.push({ linkId: input.dataset.linkId, answer: [{ [key]: key === 'valueString' ? input.value : n }] });
  }
  if (!item.length) throw new Error('Nothing is filled in.');
  return { resourceType: 'QuestionnaireResponse', questionnaire: `urn:vcf:questionnaire:${suggestion.formId}|${suggestion.formVersion}`,
    status: 'completed', subject: { reference: `Patient/${patient.id}` }, authored: new Date().toISOString(), item };
}

async function sendForm(patient, suggestion) {
  const mine = formsAsked, chart = charted, btn = $('formExtract');
  const say = (t) => { $('formExtractStatus').textContent = t; };
  extracted = null;
  $('formExtracted').replaceChildren();
  $('formSave').hidden = true;
  $('formSaveStatus').textContent = '';
  let response;
  try { response = buildResponse(patient, suggestion); } catch (e) { return say(e.message); }
  btn.disabled = true;
  say('Checking…');
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/extract?formId=${encodeURIComponent(suggestion.formId)}&version=${encodeURIComponent(suggestion.formVersion)}`, response);
  if (mine !== formsAsked || chart !== charted) return;
  btn.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.body.status === 'unavailable') return say('The forms service is unavailable: ' + r.body.reason + ' The form is kept; nothing was saved.');
  if (r.status !== 200) return say('The form was refused: ' + ((r.body.error && r.body.error.message) || r.body.error) + ' The form is kept; nothing was saved.');
  if (r.body.status === 'nothing-to-extract') return say('Nothing could be read from this form. It is kept; nothing was saved.');
  if (r.body.status !== 'ok' || !Array.isArray(r.body.observations)) return say('The answer was not understood. The form is kept; nothing was saved.');
  extracted = { formId: suggestion.formId, version: suggestion.formVersion, response, result: r.body };
  $('formExtracted').replaceChildren(...r.body.observations.map((o) => {
    const li = document.createElement('li'), box = document.createElement('input'), name = document.createElement('label');
    box.type = 'checkbox';
    box.id = 'formKeep-' + o.id;
    box.dataset.obsId = o.id;
    box.disabled = !isDoctor;
    name.htmlFor = box.id;
    name.textContent = ` ${o.concept}: ${o.value}${o.unit ? ' ' + o.unit : ''}`;
    li.className = 'note-text';
    li.append(box, name);
    return li;
  }));
  $('formSave').hidden = !isDoctor;
  $('formSave').disabled = false;
  say(`${r.body.observations.length} observation(s) read from the form. Nothing is saved yet.${isDoctor ? ' Tick the ones to keep, then save.' : ' Only a doctor can save.'}`);
}

async function saveForm(patient) {
  const mine = formsAsked, chart = charted, btn = $('formSave');
  const say = (t) => { $('formSaveStatus').textContent = t; };
  if (!extracted) return;
  const reviewed = [...$('formExtracted').querySelectorAll('input[type=checkbox]')].filter((b) => b.checked).map((b) => b.dataset.obsId);
  if (!reviewed.length) return say('Tick at least one observation to keep.');
  btn.disabled = true;                      // /forms/save does not refuse the same form twice
  say('Saving…');
  const { formId, version, response } = extracted;
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/forms/save`, { formId, version: Number(version), response, reviewed });
  if (mine !== formsAsked || chart !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status === 201 && r.body.status === 'saved') {
    extracted = null;
    $('formExtracted').replaceChildren();
    btn.hidden = true;
    return say(`Saved ${r.body.observationIds.length} observation(s) with their source. Filled values are kept on screen only until the form is closed.`);
  }
  btn.disabled = false;
  if (r.body.status === 'unavailable') return say('Not saved: the forms service is unavailable: ' + r.body.reason);
  if (r.body.status === 'nothing-to-extract') return say('Not saved: nothing could be read from this form.');
  say('Not saved: ' + ((r.body.error && r.body.error.message) || r.body.error || 'the answer was not understood') + ' The form is kept.');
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
    input.dataset.valueKey = key;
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
  openedForm = { patient, suggestion };
  $('formExtract').hidden = false;
  $('formExtract').disabled = false;
  $('formTitle').focus();
}

$('formExtract').addEventListener('click', () => { if (openedForm) sendForm(openedForm.patient, openedForm.suggestion); });
$('formSave').addEventListener('click', () => { if (openedForm) saveForm(openedForm.patient); });
$('caseExport').addEventListener('click', async () => {
  const patient = chartedPatient, mine = charted, say = (t) => { $('caseExportStatus').textContent = t; };
  if (!patient) return;
  $('caseExport').disabled = true;
  say('Preparing the file…');
  try {
    const r = await fetch(`/api/patients/${encodeURIComponent(patient.id)}/export`);
    if (mine !== charted) return;
    if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
    if (!r.ok) {
      let text = '';
      try { const b = await r.json(); text = (b.error && b.error.message) || b.error || ''; } catch { /* not JSON */ }
      return say('The file was not made: ' + (text || 'HTTP ' + r.status) + '.');
    }
    const url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
    a.href = url;
    a.download = `case-${patient.id}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say(`Saved case-${patient.id}.json.`);
  } catch { if (mine === charted) say('The file was not made: the server could not be reached.'); }
  finally { $('caseExport').disabled = false; }
});
document.addEventListener('session', ({ detail: user }) => { isDoctor = !!user && user.role === 'doctor'; canSeeForms = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  chartedPatient = patient || null;
  $('caseExportStatus').textContent = '';
  closeForm();
  $('formRows').replaceChildren();
  $('forms').hidden = !(patient && canSeeForms);
  $('formStatus').textContent = patient && canSeeForms ? 'Loading…' : '';
  if (patient && canSeeForms) loadForms(patient, charted);
});
