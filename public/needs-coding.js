'use strict';
// S4.07i1: Needs coding queue, read only (Coding tab). $, api, show come from app.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse read it (coding.queue.read); the server enforces it.
// The admin has no clinical access (S4.07b option C), so the block stays hidden for the admin and sends no request.
// A failure is never drawn as an empty list. The text is the clinician's own words and is shown as text, never as HTML.
const QUEUE_ROLES = ['doctor', 'nurse'];
let queueAsked = 0;   // changes on every sign in or out and on every read, so a late answer is dropped

function clearQueue() {
  $('queueRows').replaceChildren();
  $('queue').hidden = true;
  $('queueStatus').textContent = '';
  $('queueReload').hidden = true;
  $('queueTruncated').hidden = true;
}

async function loadQueue() {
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
    return tr;
  }));
  $('queue').hidden = !list.length;
  $('queueTruncated').hidden = !r.body.truncated;
  if (r.body.truncated) $('queueTruncated').textContent = `Showing the first ${list.length} of ${r.body.total} elements.`;
  $('queueStatus').textContent = list.length ? `${list.length} element(s) need coding.` : 'Nothing needs coding.';
}

$('queueReload').addEventListener('click', loadQueue);

document.addEventListener('session', ({ detail: user }) => {
  queueAsked++;
  clearQueue();
  const allowed = !!user && QUEUE_ROLES.includes(user.role);
  $('needsCoding').hidden = !allowed;
  if (allowed) loadQueue();
});
