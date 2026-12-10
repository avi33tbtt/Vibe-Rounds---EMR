'use strict';
// S6.12c: VCC's signals in the chart, read-only. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor, nurse and viewer (as the route): other roles have no block and nothing is asked.
// "unavailable", "no rules switched on" and "no signals" are said in different words; none of the first two may look like the last.
let canSeeSignals = false;

const signalLine = (className, text) => { const e = document.createElement('p'); e.className = className; e.textContent = text; return e; };

function drawSignal(s, explanation) {
  const li = document.createElement('li'), title = document.createElement('p'), strong = document.createElement('strong');
  strong.textContent = (s.ruleStatus === 'reviewed' ? '' : `${String(s.ruleStatus).toUpperCase()}, NOT REVIEWED: `) + s.title;
  title.className = 'note-text';
  title.append(strong);
  const codes = (list) => (list || []).map((m) => (typeof m === 'string' ? m : m.concept)).join(', ') || 'none';
  li.append(title, signalLine('note-meta', `Rule ${s.ruleId}, version ${s.ruleVersion} · ${s.category} · ${s.severity}`),
    signalLine('note-text', explanation || `${s.message}\nFound in the record: ${codes(s.matched)}\nNot found in the record: ${codes(s.missing)}`));
  return li;
}

async function loadSignals(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/signals`, {});
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  const say = (t) => { $('signalStatus').textContent = t; };
  const b = r.body;
  if (r.status !== 200) return say('Signals not loaded: ' + b.error);
  if (b.status === 'unavailable') return say(`Signals are unavailable: ${b.reason}. This does not mean there are none.`);
  if (b.status !== 'ok') return say('Signals not loaded: the answer was not understood.');
  const a = b.answer, setup = a.setup || { rulesOn: [], leftOut: [] };
  $('signalRows').replaceChildren(...a.signals.map((s) => drawSignal(s, a.explanations[s.ruleId])));
  const notes = [];
  if (a.insufficient.length) notes.push('Could not be judged: ' + a.insufficient.map((x) => `${x.ruleId} (${(x.reasons || []).join(', ')})`).join('; ') + '.');
  if (setup.leftOut.length) notes.push('Switched on but not run: ' + setup.leftOut.map((x) => `${x.id} (${x.reason})`).join('; ') + '.');
  $('signalNotes').textContent = notes.join(' ');
  if (a.signals.length) return say(`${a.signals.length} signal(s). Information only, not orders.`);
  if (!setup.rulesOn.length) return say('No signal rules are running on this installation, so nothing was checked.');
  say(`No signals from the ${setup.rulesOn.length} rule(s) that ran. This is not a statement that all is well.`);
}

document.addEventListener('session', ({ detail: user }) => { canSeeSignals = !!user && ['doctor', 'nurse', 'viewer'].includes(user.role); });
document.addEventListener('chart', ({ detail: patient }) => {
  $('signalRows').replaceChildren();
  $('signalNotes').textContent = '';
  $('signals').hidden = !(patient && canSeeSignals);
  $('signalStatus').textContent = patient && canSeeSignals ? 'Loading…' : '';
  if (patient && canSeeSignals) loadSignals(patient, charted);
});
