'use strict';
// S12.10c: fill a suggested pathway in the chart, review, save, and show the saved answers. $, api, show, charted come from app.js and patients.js.
// PROTOTYPE. Synthetic data only. Not for clinical use. Only reached from the pathways block, so only doctor and nurse see it (the server refuses others).
// Server text goes in with textContent only. "Save new answers" is a new record; "Change" on a saved one writes a new version of it.
(() => {
  let asked = 0, open = null;   // { patient, pathwayId, pathwayVersion, questionnaire, replaces }
  const say = (t) => { $('pathwayFillStatus').textContent = t; };
  const el = (tag, cls, t) => { const x = document.createElement(tag); if (cls) x.className = cls; if (t !== undefined) x.textContent = t; return x; };
  const base = (o) => `/patients/${encodeURIComponent(o.patient.id)}/pathway-form`;
  const SYSTEM_NAMES = { 'http://snomed.info/sct': 'SNOMED CT', 'http://loinc.org': 'LOINC' };
  // A step's terminology code as words, or '' when it has none (the local step id is not shown).
  const codeText = (c) => (c && SYSTEM_NAMES[c.system] ? `${SYSTEM_NAMES[c.system]} ${c.code}${c.display ? ' ' + c.display : ''}` : '');
  const savedCode = (a) => codeText(((a.extension || []).find((e) => e.url === 'urn:vibe-rounds:pathway-step-code') || {}).valueCoding);
  const selects = () => [...$('pathwayFields').querySelectorAll('select')];

  function close() {
    asked++;
    open = null;
    $('pathwayFill').hidden = true;
    for (const id of ['pathwayFields', 'pathwaySummary', 'pathwaySaved']) $(id).replaceChildren();
    $('pathwayFillTitle').textContent = '';
    $('pathwayReview').hidden = $('pathwaySave').hidden = true;
    say('');
  }

  // Why there is no form, in words. Never silent, never an empty form.
  function problem(r) {
    if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return true; }
    if (r.body.status === 'unavailable') return say('The forms service is unavailable: ' + r.body.reason + '. Nothing was saved.'), true;
    if (r.body.status === 'insufficient-context') return say('The forms service could not judge from this record. Nothing was saved.'), true;
    if (r.status >= 400) return say('Not done: ' + r.body.error), true;
    return false;
  }

  // Any change to an answer, or a new target, takes back the review: what is saved is what was last reviewed.
  function unreview() { $('pathwaySummary').replaceChildren(); $('pathwaySave').hidden = true; }

  function fill(answers, replaces) {
    const byLink = new Map((answers || []).map((i) => [i.linkId, i.answer[0].valueCoding.code]));
    for (const s of selects()) s.value = byLink.get(s.dataset.linkId) || '';
    open.replaces = replaces;
    unreview();
    say(replaces ? `Changing saved answers, version ${replaces.version}. Review, then save.` : 'New answers. Fill the steps, review, then save.');
  }

  function draw(body) {
    open.pathwayVersion = body.pathwayVersion;
    open.questionnaire = body.questionnaire;
    open.replaces = undefined;
    $('pathwayFillTitle').textContent = body.questionnaire.title;
    $('pathwayFields').replaceChildren(...body.questionnaire.item.map((it, i) => {
      const row = el('p'), label = el('label', '', it.text), select = el('select');
      select.id = `pathwayStep${i}`;
      select.dataset.linkId = it.linkId;
      label.htmlFor = select.id;
      select.append(new Option('Not answered', ''), ...it.answerOption.map((o) => new Option(o.valueCoding.display, o.valueCoding.code)));
      select.addEventListener('change', unreview);
      const code = codeText((it.code || [])[0]);
      row.append(label, el('br'), select);
      if (code) row.append(el('br'), el('span', 'note-meta', code));
      return row;
    }));
    $('pathwaySaved').replaceChildren(...(body.saved.length ? body.saved.map((s) => {
      const li = el('li'), change = el('button', '', 'Change');
      li.append(el('p', 'note-meta', `Saved ${new Date(s.authored).toLocaleString()} · version ${s.version}`),
        ...s.item.map((a) => el('p', 'note-text', `${a.text}: ${a.answer[0].valueCoding.display}${savedCode(a) ? ` (${savedCode(a)})` : ''}`)), change);
      change.type = 'button';
      change.addEventListener('click', () => fill(s.item, { responseId: s.responseId, version: s.version }));
      return li;
    }) : [el('li', 'note-meta', 'No saved answers of this pathway yet.')]));
    $('pathwayReview').hidden = false;
  }

  // `after` is said once the form is drawn again (after a save).
  async function load(patient, pathwayId, after) {
    close();
    const mine = asked, chart = charted, target = { patient, pathwayId };
    open = target;
    $('pathwayFill').hidden = false;
    say('Loading…');
    const r = await api(`${base(target)}?pathwayId=${encodeURIComponent(pathwayId)}`);
    if (mine !== asked || chart !== charted) return;
    if (problem(r)) { if (after) say(after + ' ' + $('pathwayFillStatus').textContent); return; }
    draw(r.body);
    say(after || 'New answers. Fill the steps, review, then save.');
  }

  function review() {
    const chosen = selects().filter((s) => s.value);
    unreview();
    if (!chosen.length) return say('Answer at least one step first.');
    $('pathwaySummary').replaceChildren(...chosen.map((s) => el('li', '', `${s.labels[0].textContent}: ${s.selectedOptions[0].textContent}`)));
    $('pathwaySave').hidden = false;
    const left = selects().length - chosen.length;
    say(`Check the answers, then save.${left ? ` ${left} step(s) not answered.` : ''}`);
  }

  async function save() {
    const mine = asked, chart = charted, o = open, btn = $('pathwaySave');
    const answers = Object.fromEntries(selects().filter((s) => s.value).map((s) => [s.dataset.linkId.slice('step.'.length), s.value]));
    btn.disabled = true;
    say('Saving…');
    const r = await api(`${base(o)}/save`, { pathwayId: o.pathwayId, pathwayVersion: o.pathwayVersion, answers, ...(o.replaces ? { replaces: o.replaces } : {}) });
    btn.disabled = false;
    if (mine !== asked || chart !== charted || problem(r)) return;
    if (r.body.status === 'unchanged') return say('Nothing changed, so nothing was saved.');
    if (r.body.status !== 'saved') return say('Not saved: the answer was not understood.');
    await load(o.patient, o.pathwayId, `Saved, version ${r.body.version}.`);
  }

  document.addEventListener('chart', close);
  $('pathwayReview').addEventListener('click', review);
  $('pathwaySave').addEventListener('click', save);
  $('pathwayClose').addEventListener('click', close);
  window.openPathway = load;
})();
