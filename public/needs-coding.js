'use strict';
// S4.07i1: Needs coding queue (Coding tab). S4.07i2b: only a doctor sees Decide (propose, save a new code, reject; coding.review). S4.07i2c: Approve on a proposed element, no code sent. S4.07i3: Apply on approved or edited elements. $, api, show come from app.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse read it (coding.queue.read); the server enforces it.
// The admin has no clinical access (S4.07b option C), so the block stays hidden for the admin and sends no request.
// A failure is never drawn as an empty list. The text is the clinician's own words and is shown as text, never as HTML.
const QUEUE_ROLES = ['doctor', 'nurse'];
let queueAsked = 0, queueSession = 0, canDecide = false, deciding = null, decideAsked = 0, found = [];   // changes on every sign in or out and on every read, so a late answer is dropped

function clearQueue() {
  closeDecide();
  uncodedAsked++;
  $('uncodedRows').replaceChildren();
  $('uncodedStatus').textContent = '';
  $('queueRows').replaceChildren();
  $('queue').hidden = true;
  $('queueStatus').textContent = '';
  $('queueReload').hidden = true;
  $('queueTruncated').hidden = true;
}

// S12.10d4: pathway steps saved without a code. Read only, so no buttons.
let uncodedAsked = 0;
async function loadUncoded() {
  const mine = ++uncodedAsked;
  $('uncodedRows').replaceChildren();
  $('uncodedStatus').textContent = 'Reading pathway steps...';
  const r = await api('/coding/pathway-steps');
  if (mine !== uncodedAsked || r.status === 401) return;      // loadQueue reports an ended session
  if (r.status !== 200) { $('uncodedStatus').textContent = 'Pathway steps not loaded: ' + r.body.error; return; }
  $('uncodedRows').replaceChildren(...r.body.items.map((x) => {
    const li = document.createElement('li');
    li.textContent = `${x.pathway}, step ${x.step}: ${x.text}`;
    return li;
  }));
  const n = r.body.items.length;
  $('uncodedStatus').textContent = !n ? 'No filled pathway step is without a code.' : r.body.truncated ? `Showing the first ${n} of ${r.body.total} steps.` : `${n} step(s) without a code.`;
}

async function loadQueue() {
  loadUncoded();
  const mine = ++queueAsked;
  $('queueStatus').textContent = 'Reading the Needs coding queue...';
  const r = await api('/coding/queue');
  if (mine !== queueAsked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  $('queueReload').hidden = false;
  if (r.status !== 200) {
    $('queue').hidden = true;
    $('queueTruncated').hidden = true;
    $('queueStatus').textContent = 'Needs coding not loaded: ' + (r.status === 403 ? 'your role cannot see it.' : r.body.error);
    return;
  }
  const list = r.body.items;
  $('queueRows').replaceChildren(...list.map((x) => {
    const tr = document.createElement('tr');
    const d = x.decision;
    const code = d && d.code ? `${d.code} ${d.display}` : null;
    for (const v of [x.patientId, x.type, x.path, x.text, x.state, code, d ? d.decidedBy : null]) tr.insertCell().textContent = v || 'none';
    tr.insertCell().textContent = String(x.version);
    tr.insertCell().append(...decideButton(x));
    return tr;
  }));
  closeDecide();                                              // an open panel holds versions that may be old now
  $('queue').hidden = !list.length;
  $('queueTruncated').hidden = !r.body.truncated;
  if (r.body.truncated) $('queueTruncated').textContent = `Showing the first ${list.length} of ${r.body.total} elements.`;
  $('queueStatus').textContent = list.length ? `${list.length} element(s) need coding.` : 'Nothing needs coding.';
}

function decideButton(x) {
  if (!canDecide) return [];
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = 'Decide';
  b.setAttribute('aria-label', `Decide code for ${x.type} ${x.path}`);
  b.addEventListener('click', () => openDecide(x));
  const d = x.decision, out = [b];
  if (d && (d.state === 'approved' || d.state === 'edited')) {   // S4.07i3: only a decided code can be applied
    const a = document.createElement('button');
    a.type = 'button';
    a.textContent = 'Apply';
    a.setAttribute('aria-label', `Apply code ${d.code} to ${x.type} ${x.path}`);
    a.addEventListener('click', () => applyCode(x, a));
    out.push(a);
  }
  return out;
}

async function applyCode(x, button) {
  if (!confirm(`Write code ${x.decision.code} (${x.decision.display}) into the record? This makes a new version of it.`)) return;
  const sess = queueSession;
  button.disabled = true;                                     // one click, one request
  const r = await api('/coding/queue/apply', { type: x.type, id: x.id, path: x.path, resourceVersion: x.version, expectedVersion: x.decision.version });
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (sess !== queueSession) return;
  if (r.status === 200 || r.status === 201) { await loadQueue(); $('queueStatus').textContent = 'Code applied. The element left the list.'; return; }
  if (r.status === 409) { await loadQueue(); $('queueStatus').textContent = 'Someone else changed this element. The list was read again; check it before applying.'; return; }
  button.disabled = false;
  $('queueStatus').textContent = r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not applied: ' + r.body.error;
}

function clearDecideChoices() {
  decideAsked++;
  found = [];
  $('decideCode').replaceChildren();
  $('decideSystem').replaceChildren();
  $('decideSystemRow').hidden = true;
  $('decideSearchStatus').textContent = '';
}
function closeDecide() {
  deciding = null;
  clearDecideChoices();
  $('decideSearchForm').reset();
  $('decideError').textContent = '';
  $('decidePanel').hidden = true;
}
function openDecide(x) {
  closeDecide();
  const d = x.decision, hasLive = !!d && d.state !== 'rejected';
  deciding = { type: x.type, id: x.id, path: x.path, resourceVersion: x.version, decisionVersion: d ? d.version : 0, hasLive, systems: [] };
  $('decideTitle').textContent = `Decide: ${x.type} ${x.path}`;
  $('decideText').textContent = 'Text: ' + x.text;
  $('decideCurrent').textContent = d && d.code ? `Now ${d.state}: ${d.code} (${d.display}).` : d ? `Now ${d.state}, no code.` : 'No decision yet.';
  $('decidePropose').hidden = hasLive;
  $('decideEdit').hidden = !hasLive || d.state === 'rejected';
  $('decideApprove').hidden = !(d && d.state === 'proposed');   // S4.07i2c: only a proposed decision can be approved
  $('decideReject').hidden = !!d && d.state === 'rejected';
  $('decidePanel').hidden = false;
  $('decidePanel').focus();
}
function showCodes() {                                       // the code list for the chosen system only
  $('decideCode').replaceChildren();
  const sys = deciding.systems.length > 1 ? $('decideSystem').value : (deciding.systems[0] || {}).system;
  const list = found.filter((c) => c.system === sys);
  if (sys && list.length) $('decideCode').append(new Option('Choose', ''), ...list.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, String(found.indexOf(c)))));
}

async function sendDecide(action) {
  if (!deciding) return;
  const body = { action, type: deciding.type, id: deciding.id, path: deciding.path, resourceVersion: deciding.resourceVersion, expectedVersion: deciding.decisionVersion };
  if (action === 'approve') {
    // no code is sent: the server approves the code that was proposed
  } else if (action !== 'reject') {
    const c = found[Number($('decideCode').value)];
    if ($('decideCode').value === '' || !c) return;            // nothing is chosen by default; an empty choice saves nothing
    body.code = c.code;
    if (deciding.systems.length > 1) body.system = c.system;
  } else if (!confirm('Reject this element? It has no match and will show as rejected.')) return;
  const sess = queueSession, buttons = $('decidePanel').querySelectorAll('button');
  for (const b of buttons) b.disabled = true;                  // one click, one request
  $('decideError').textContent = '';
  const r = await api('/coding/queue/decision', body);
  for (const b of buttons) b.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (sess !== queueSession) return;
  if (r.status === 200 || r.status === 201) return loadQueue();
  if (r.status === 409) {
    await loadQueue();                                         // closes the panel
    $('queueStatus').textContent = 'Someone else changed this element. The list was read again; check it before deciding.';
    return;
  }
  $('decideError').textContent = r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
}

$('decideQ').addEventListener('input', clearDecideChoices);   // an old result must not be saved under new search words
$('decideSystem').addEventListener('change', showCodes);
$('decideSearchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!deciding) return;
  clearDecideChoices();
  const mine = decideAsked, sess = queueSession, el = deciding;
  const q = new URLSearchParams({ type: el.type, id: el.id, path: el.path, resourceVersion: String(el.resourceVersion), q: $('decideQ').value });
  const r = await api('/coding/queue/search?' + q);
  if (mine !== decideAsked || sess !== queueSession) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status === 409) {
    await loadQueue();
    $('queueStatus').textContent = 'Someone else changed this element. The list was read again; check it before deciding.';
    return;
  }
  if (r.status !== 200) { $('decideSearchStatus').textContent = r.body.error; return; }
  found = r.body.results;
  el.systems = r.body.systems;
  if (el.systems.length > 1) {                                // the element allows two systems: the reviewer chooses, nothing is guessed
    $('decideSystem').append(new Option('Choose a system', ''), ...el.systems.map((s) => new Option(s.name, s.system)));
    $('decideSystemRow').hidden = false;
  }
  showCodes();
  $('decideSearchStatus').textContent = !found.length ? 'Nothing found.' : el.systems.length > 1 ? `${found.length} found. Choose a system, then a code.` : `${found.length} found. Choose one below.`;
});
$('decideApprove').addEventListener('click', () => sendDecide('approve'));
$('decidePropose').addEventListener('click', () => sendDecide('propose'));
$('decideEdit').addEventListener('click', () => sendDecide('edit'));
$('decideReject').addEventListener('click', () => sendDecide('reject'));
$('decideCancel').addEventListener('click', closeDecide);

$('queueReload').addEventListener('click', loadQueue);

document.addEventListener('session', ({ detail: user }) => {
  queueAsked++; queueSession++;
  clearQueue();
  canDecide = !!user && user.role === 'doctor';
  const allowed = !!user && QUEUE_ROLES.includes(user.role);
  $('needsCoding').hidden = !allowed;
  if (allowed) loadQueue();
});
