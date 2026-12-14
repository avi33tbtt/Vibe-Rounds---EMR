'use strict';
// S14.08b: encounter workspace: the elements to capture and the pathways suggested for one open encounter, save one element at a time.
// $, api, show, charted come from app.js and patients.js; wording comes from context-view.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Only doctor and nurse get the button (encounters.js); the server refuses others.
(() => {
  let asked = 0, open = null;      // open = { patient, encounter }
  const say = (t) => { $('workspaceStatus').textContent = t; };
  const el = (tag, cls, t) => { const x = document.createElement(tag); if (cls) x.className = cls; if (t !== undefined) x.textContent = t; return x; };

  function close() {
    asked++;
    open = null;
    if (window.closePathway) window.closePathway();     // S14.09d: the pathway form lives inside the workspace while it is open
    $('workspace').hidden = true;
    for (const id of ['workspaceElements', 'workspacePathways']) $(id).replaceChildren();
    $('workspaceTitle').textContent = '';
    say('');
  }

  function input(v) {
    if (v.input === 'select') { const s = el('select'); s.append(new Option('Choose', ''), ...v.options.map((o) => new Option(o, o))); return s; }
    if (v.input === 'yes-no') { const s = el('select'); s.append(new Option('Choose', ''), new Option('Yes', 'yes'), new Option('No', 'no')); return s; }
    const i = el('input');
    i.type = v.input === 'number' ? 'text' : v.input === 'date-time' ? 'datetime-local' : 'text';
    if (v.input === 'number') i.inputMode = 'decimal';
    return i;
  }

  function drawElement(x, onSave) {
    const v = elementView(x), li = el('li'), msg = el('p', 'error');
    msg.setAttribute('role', 'alert');
    li.dataset.element = v.id;
    li.append(el('p', '', v.title), el('p', 'note-meta', v.meta));
    if (v.why) li.append(el('p', 'note-meta', v.why));
    if (v.input === 'none') { li.append(el('p', 'note-meta', 'Not entered here: ' + v.reason + '.')); return li; }
    const btn = el('button', 'btn-primary', v.input === 'presence' ? 'Record as present' : 'Save'), id = `ws-${v.id.replace(/[^A-Za-z0-9]/g, '-')}`;
    btn.type = 'button';
    btn.setAttribute('aria-label', `${btn.textContent}: ${v.title}`);
    if (v.input !== 'presence') {
      const field = input(v), label = el('label', '', v.title + (v.unit ? ` (${v.unit})` : ''));
      field.id = id; label.htmlFor = id;
      li.append(label, el('br'), field);
      if (v.hint) li.append(el('span', 'note-meta', ' ' + v.hint));
      btn.addEventListener('click', () => onSave(v, field.value, btn, msg));
    } else btn.addEventListener('click', () => onSave(v, true, btn, msg));
    li.append(el('br'), btn, msg);
    return li;
  }

  function draw(c) {
    const items = c.elements.map((x) => drawElement(x, save));
    $('workspaceElements').replaceChildren(...(items.length ? items : [el('li', 'note-meta', 'No element is asked for now.')]));
    $('workspacePathways').replaceChildren(...(c.pathways.length ? c.pathways.map((p) => {
      const l = pathwayLine(p), li = el('li');
      li.append(el('p', '', l.title), el('p', 'note-meta', l.meta));
      if (l.why) li.append(el('p', 'note-meta', l.why));
      if (Array.isArray(p.steps) && p.steps.length) {       // S14.09d: a pathway without steps (older format) has nothing to fill
        const b = el('button', 'btn-primary', 'Fill pathway');
        b.type = 'button';
        b.setAttribute('aria-label', 'Fill pathway: ' + l.title);
        b.addEventListener('click', () => window.openPathway(open.patient, p.id, undefined, { encounter: open.encounter, fields: stepFields(p) }));
        li.append(el('br'), b);
      }
      return li;
    }) : [el('li', 'note-meta', 'No pathway suggested.')]));
    say(summaryText(c));
  }

  const url = (o) => `/encounters/${encodeURIComponent(o.encounter.id)}`;

  async function load(patient, encounter, after) {
    close();
    const mine = asked, chart = charted, target = { patient, encounter };
    open = target;
    $('workspace').hidden = false;
    $('workspaceTitle').textContent = `Workspace: encounter of ${encounter.start || 'unknown start'}`;
    say('Loading…');
    const r = await api(url(target) + '/context');
    if (mine !== asked || chart !== charted) return;
    const p = problemText(r.status, r.body);
    if (p || r.body.status !== 'ok') return say(after ? after + ' ' + (p || 'The checklist could not be worked out.') : p || 'The checklist could not be worked out.');
    draw(r.body);
    if (after) say(after + ' ' + $('workspaceStatus').textContent);
  }

  async function save(v, raw, btn, msg) {
    const mine = asked, chart = charted, o = open;
    msg.textContent = '';
    const value = valueFor(v, raw);
    if (!value.ok) { msg.textContent = value.error; return; }
    btn.disabled = true;
    const r = await api(url(o) + '/elements', { elementId: v.id, value: value.value });
    btn.disabled = false;
    if (mine !== asked || chart !== charted) return;
    if (r.status === 409) return load(o.patient, o.encounter, 'The list changed, so it was read again; nothing was saved.');
    const p = problemText(r.status, r.body);
    if (p) { msg.textContent = p; return; }
    draw(r.body.context);
    say('Saved ' + v.title + '. ' + $('workspaceStatus').textContent);
  }

  // S14.09d: read the checklist again after a pathway save (a value in a step is a new record), leaving the open pathway form as it is.
  async function refresh() {
    const mine = asked, chart = charted, o = open;
    if (!o) return;
    const r = await api(url(o) + '/context');
    if (mine !== asked || chart !== charted || problemText(r.status, r.body) || r.body.status !== 'ok') return;
    draw(r.body);
  }

  document.addEventListener('chart', close);
  $('workspaceClose').addEventListener('click', close);
  window.openWorkspace = load;
  window.refreshWorkspace = refresh;
})();
