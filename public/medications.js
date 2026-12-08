'use strict';
// S4.03d: medication list, add and correct. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Only a doctor sees the controls (a nurse reads); the server enforces it.
// Every correction sends the version that was on screen. Stopping a medication keeps it on the list with its new status.
const MEDICATION_STATUSES = ['active', 'on-hold', 'stopped', 'completed'];
let canWriteMedication = false, medicationPatient = null, medicinesAsked = 0;

async function loadMedications(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/medications`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('medications').hidden = true;
    $('medicationStatus').textContent = 'Medications not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  $('medicationRows').replaceChildren(...r.body.medications.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.display, x.code, x.status, x.start, x.dose]) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...medicationActions(patient, x));
    return tr;
  }));
  $('medications').hidden = !r.body.medications.length;
  $('medicationStatus').textContent = r.body.medications.length ? `${r.body.medications.length} medication(s).` : 'No medications recorded.';
}

async function writeMedication(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });           // one click, one record
  $('medicationError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/medications${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('medicationError').textContent = r.status === 409 ? 'Someone else changed this medication. The list was read again; check it before changing it.'
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadMedications(patient, mine);
  return ok;
}

function medicationActions(patient, x) {
  if (!canWriteMedication) return [];
  const name = x.display || x.code;
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'New status of ' + name);
  select.append(...MEDICATION_STATUSES.map((s) => new Option(s, s, s === x.status, s === x.status)));
  const save = document.createElement('button'), wrong = document.createElement('button');
  save.type = wrong.type = 'button';
  save.textContent = 'Save status';
  save.setAttribute('aria-label', 'Save status of ' + name);
  wrong.textContent = 'Entered in error';
  wrong.setAttribute('aria-label', 'Mark entered in error: ' + name);
  const url = '/' + encodeURIComponent(x.id);
  save.addEventListener('click', () => writeMedication(patient, url + '/status', { status: select.value, expectedVersion: x.version }, [save, wrong]));
  wrong.addEventListener('click', () => {
    if (confirm(`Mark "${name}" as entered in error? It leaves the medication list and cannot be brought back.`)) {
      writeMedication(patient, url + '/entered-in-error', { expectedVersion: x.version }, [save, wrong]);
    }
  });
  return [select, save, wrong];
}

function clearMedicines() {
  medicinesAsked++;
  $('medicine').replaceChildren();
  $('medSearchStatus').textContent = '';
}
function clearAddMedication() {
  clearMedicines();
  $('medSearchForm').reset();
  $('medicationForm').reset();
  $('addMedication').open = false;
  $('medicationError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteMedication = !!user && user.role === 'doctor'; });
document.addEventListener('chart', ({ detail: patient }) => {
  medicationPatient = patient;
  clearAddMedication();
  $('medicationRows').replaceChildren();
  $('medications').hidden = true;
  $('medicationStatus').textContent = patient ? 'Loading…' : '';
  $('addMedication').hidden = !(patient && canWriteMedication);
  if (patient) loadMedications(patient, charted);
});
$('medQ').addEventListener('input', clearMedicines);       // an old result must not be saved under new search words

$('medSearchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMedicines();
  const mine = medicinesAsked;
  const r = await api('/terminology/medications?q=' + encodeURIComponent($('medQ').value));
  if (mine !== medicinesAsked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('medSearchStatus').textContent = r.body.error; return; }
  const found = r.body.concepts;
  // nothing is chosen for the doctor: the first option is empty
  if (found.length) $('medicine').append(new Option('Choose', ''), ...found.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, c.code)));
  $('medSearchStatus').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
});

$('medicationForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = { code: $('medicine').value, ...($('dose').value.trim() && { dose: $('dose').value }), ...($('medStart').value && { start: $('medStart').value }) };
  if (await writeMedication(medicationPatient, '', body, [$('medicationForm').querySelector('button')])) clearAddMedication();
});
