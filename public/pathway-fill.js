'use strict';
// S12.10c: fill a suggested pathway in the chart, review, save, and show the saved answers. $, api, show, charted come from app.js and patients.js.
// PROTOTYPE. Synthetic data only. Not for clinical use. Only reached from the pathways block, so only doctor and nurse see it (the server refuses others).
// Server text goes in with textContent only. "Save new answers" is a new record; "Change" on a saved one writes a new version of it.
(() => {
  let asked = 0, open = null;   // { patient, pathwayId, pathwayVersion, questionnaire, replaces, encounter?, fields? }; encounter and fields are S14.09d
  const say = (t) => { $('pathwayFillStatus').textContent = t; };
  const el = (tag, cls, t) => { const x = document.createElement(tag); if (cls) x.className = cls; if (t !== undefined) x.textContent = t; return x; };
  const base = (o) => o.encounter ? `/encounters/${encodeURIComponent(o.encounter.id)}/pathway-form` : `/patients/${encodeURIComponent(o.patient.id)}/pathway-form`;
  const SYSTEM_NAMES = { 'http://snomed.info/sct': 'SNOMED CT', 'http://loinc.org': 'LOINC' };
  // A step's terminology code as words, or '' when it has none (the local step id is not shown).
  const codeText = (c) => (c && SYSTEM_NAMES[c.system] ? `${SYSTEM_NAMES[c.system]} ${c.code}${c.display ? ' ' + c.display : ''}` : '');
  const savedCode = (a) => codeText(((a.extension || []).find((e) => e.url === 'urn:vibe-rounds:pathway-step-code') || {}).valueCoding);
  const selects = () => [...$('pathwayFields').querySelectorAll('select[data-link-id]')];
  const stepOf = (s) => s.dataset.linkId.slice('step.'.length);
  const valueBox = (s) => $('pathwayFields').querySelector(`[data-value-for="${s.dataset.linkId}"]`);
  // S14.09d: a step that records an element has a value field; a typed one is read here, or an error in words.
  function typed() {
    const out = {};
    for (const s of selects()) {
      const box = valueBox(s), v = box && open.fields[stepOf(s)];
      if (!v || !box.value.trim()) continue;
      const r = valueFor(v, box.value);
      if (!r.ok) return { error: `${s.labels[0].textContent}: ${r.error}` };
      if (s.value && s.value !== 'completed') return { error: `${s.labels[0].textContent}: a step with a value is completed, so change its choice or clear the value.` };
      out[stepOf(s)] = { elementId: v.id, value: r.value };
    }
    return { values: out };
  }
  const home = () => $('pathways');

  function close() {
    asked++;
    open = null;
    $('pathwayFill').hidden = true;
    home().append($('pathwayFill'));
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
    for (const s of selects()) { s.value = byLink.get(s.dataset.linkId) || ''; const b = valueBox(s); if (b) b.value = ''; }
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
      const v = (open.fields || {})[it.linkId.slice('step.'.length)];
      if (v) {
        const vl = el('label', '', `${v.title}${v.unit ? ` (${v.unit})` : ''}`), box = v.input === 'select' || v.input === 'yes-no' ? el('select') : el('input');
        if (box.tagName === 'SELECT') box.append(new Option('Choose', ''), ...(v.input === 'yes-no' ? [new Option('Yes', 'yes'), new Option('No', 'no')] : v.options.map((o) => new Option(o, o))));
        else { box.type = v.input === 'date-time' ? 'datetime-local' : 'text'; if (v.input === 'number') box.inputMode = 'decimal'; }
        box.id = `pathwayValue${i}`; box.dataset.valueFor = it.linkId; vl.htmlFor = box.id;
        box.addEventListener('input', () => { if (box.value.trim() && !select.value) select.value = 'completed'; unreview(); });
        row.append(el('br'), vl, el('br'), box);
        if (v.hint) row.append(el('span', 'note-meta', ' ' + v.hint));
      }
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
  // `extra` = { encounter, fields } fills the pathway for one open encounter (S14.09d), inside the workspace.
  async function load(patient, pathwayId, after, extra) {
    close();
    const mine = asked, chart = charted, target = { patient, pathwayId, ...(extra && extra.encounter ? { encounter: extra.encounter, fields: extra.fields || {} } : {}) };
    open = target;
    (target.encounter ? $('workspaceFill') : home()).append($('pathwayFill'));
    $('pathwayFill').hidden = false;
    say('Loading…');
    const r = await api(`${base(target)}?pathwayId=${encodeURIComponent(pathwayId)}`);
    if (mine !== asked || chart !== charted) return;
    if (problem(r)) { if (after) say(after + ' ' + $('pathwayFillStatus').textContent); return; }
    draw(r.body);
    say(after || 'New answers. Fill the steps, review, then save.');
  }

  function review() {
    unreview();
    const t = open.fields ? typed() : { values: {} };
    if (t.error) return say(t.error);
    const chosen = selects().filter((s) => s.value);
    if (!chosen.length) return say('Answer at least one step first.');
    $('pathwaySummary').replaceChildren(...chosen.map((s) => el('li', '', `${s.labels[0].textContent}: ${s.selectedOptions[0].textContent}${t.values[stepOf(s)] ? ` · value ${valueBox(s).value.trim()}` : ''}`)));
    $('pathwaySave').hidden = false;
    const left = selects().length - chosen.length;
    say(`Check the answers, then save.${left ? ` ${left} step(s) not answered.` : ''}`);
  }

  async function save() {
    const mine = asked, chart = charted, o = open, btn = $('pathwaySave');
    const answers = Object.fromEntries(selects().filter((s) => s.value).map((s) => [stepOf(s), s.value]));
    const t = o.fields ? typed() : { values: {} };
    if (t.error) return say(t.error);
    btn.disabled = true;
    say('Saving…');
    const r = await api(`${base(o)}/save`, { pathwayId: o.pathwayId, pathwayVersion: o.pathwayVersion, answers, ...(Object.keys(t.values).length ? { values: t.values } : {}), ...(o.replaces ? { replaces: o.replaces } : {}) });
    btn.disabled = false;
    if (mine !== asked || chart !== charted || problem(r)) return;
    if (r.body.status === 'unchanged') return say('Nothing changed, so nothing was saved.');
    if (r.body.status !== 'saved') return say('Not saved: the answer was not understood.');
    await load(o.patient, o.pathwayId, `Saved, version ${r.body.version}.`, o.encounter && { encounter: o.encounter, fields: o.fields });
    if (o.encounter && window.refreshWorkspace) window.refreshWorkspace();
  }

  document.addEventListener('chart', close);
  $('pathwayReview').addEventListener('click', review);
  $('pathwaySave').addEventListener('click', save);
  $('pathwayClose').addEventListener('click', close);
  window.openPathway = load;
  window.closePathway = close;
})();
