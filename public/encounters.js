'use strict';
// S4.04c: encounter list, start, finish, cancel, entered in error. $, api, show, charted come from app.js and patients.js.
// Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.
// A doctor or a nurse sees the controls (a viewer reads); the server enforces it. Every change sends the version that was on screen.
const ENCOUNTER_CLASSES = { AMB: 'Ambulatory (visit)', EMER: 'Emergency', IMP: 'Inpatient (admission)' };
let canWriteEncounter = false, encounterPatient = null;

async function loadEncounters(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/encounters`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('encounters').hidden = true;
    $('encounterStatus').textContent = 'Encounters not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  $('encounterRows').replaceChildren(...r.body.encounters.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [ENCOUNTER_CLASSES[x.class] || x.class, x.status, x.start, x.end]) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...encounterActions(patient, x));
    return tr;
  }));
  $('encounters').hidden = !r.body.encounters.length;
  $('encounterStatus').textContent = r.body.encounters.length ? `${r.body.encounters.length} encounter(s).` : 'No encounters recorded.';
}

async function writeEncounter(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });           // one click, one record
  $('encounterError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/encounters${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('encounterError').textContent = r.status === 409 ? 'Someone else changed this encounter. The list was read again; check it before changing it.'
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadEncounters(patient, mine);
  return ok;
}

function encounterActions(patient, x) {
  if (!canWriteEncounter) return [];
  const name = `${ENCOUNTER_CLASSES[x.class] || x.class} of ${x.start || 'unknown start'}`;
  const url = '/' + encodeURIComponent(x.id);
  const make = (text, label) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', `${label}: ${name}`); return b; };
  const buttons = [];
  const controls = () => buttons;
  if (x.status === 'in-progress') {
    const finish = make('Finish', 'Finish'), cancel = make('Cancel', 'Cancel');
    const workspace = make('Workspace', 'Open workspace');
    workspace.addEventListener('click', () => openWorkspace(patient, x));
    buttons.push(workspace);
    finish.addEventListener('click', () => writeEncounter(patient, url + '/status', { status: 'finished', expectedVersion: x.version }, controls()));
    cancel.addEventListener('click', () => {
      if (confirm(`Cancel this encounter (${name})? A cancelled encounter has no end time.`)) writeEncounter(patient, url + '/status', { status: 'cancelled', expectedVersion: x.version }, controls());
    });
    buttons.push(finish, cancel);
  }
  const wrong = make('Entered in error', 'Mark entered in error');
  wrong.addEventListener('click', () => {
    if (confirm(`Mark "${name}" as entered in error? It leaves the encounter list and cannot be brought back.`)) {
      writeEncounter(patient, url + '/entered-in-error', { expectedVersion: x.version }, controls());
    }
  });
  buttons.push(wrong);
  return buttons;
}

function clearAddEncounter() {
  $('encounterForm').reset();
  $('addEncounter').open = false;
  $('encounterError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteEncounter = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  encounterPatient = patient;
  clearAddEncounter();
  $('encounterRows').replaceChildren();
  $('encounters').hidden = true;
  $('encounterStatus').textContent = patient ? 'Loading…' : '';
  $('addEncounter').hidden = !(patient && canWriteEncounter);
  if (patient) loadEncounters(patient, charted);
});

$('encounterForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = { class: $('encounterClass').value, ...($('encounterStart').value && { start: $('encounterStart').value }) };
  if (await writeEncounter(encounterPatient, '', body, [$('encounterForm').querySelector('button')])) clearAddEncounter();
});
