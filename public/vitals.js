'use strict';
// S4.04d: vital signs list, record, entered in error. $, api, show, charted come from app.js and patients.js.
// Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.
// A doctor or a nurse sees the controls (a viewer reads; lab is refused by the server); every change sends the version that was on screen.
// The server judges every number and unit; the screen only sends what was typed.
const VITAL_NAMES = { '85354-9': 'Blood pressure', '8867-4': 'Heart rate', '8310-5': 'Body temperature' };
let canWriteVital = false, vitalPatient = null;

function reading(x) {
  const v = x.values || [];
  if (x.code === '85354-9' && v.length === 2) return `${v[0].value}/${v[1].value} ${v[0].unit || ''}`.trim();
  return v.map((q) => `${q.value === null ? 'no value' : q.value} ${q.unit || ''}`.trim()).join(', ');
}

async function loadVitals(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/vitals`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('vitals').hidden = true;
    $('vitalStatus').textContent = 'Vital signs not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  const explorer = await explorerBaseUrl();             // explorer-link.js
  if (mine !== charted) return;
  $('vitalRows').replaceChildren(...r.body.vitals.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.effective, VITAL_NAMES[x.code] || x.display, reading(x)]) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...vitalActions(patient, x), ...explorerLink(explorer, x.code, VITAL_NAMES[x.code] || x.display));
    return tr;
  }));
  $('vitals').hidden = !r.body.vitals.length;
  $('vitalStatus').textContent = r.body.vitals.length ? `${r.body.vitals.length} reading(s), newest first.` : 'No vital signs recorded.';
}

async function writeVital(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });           // one click, one record
  $('vitalError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/vitals${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('vitalError').textContent = r.status === 409 ? 'Someone else changed this reading. The list was read again; check it before changing it.'
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadVitals(patient, mine);
  return ok;
}

function vitalActions(patient, x) {
  if (!canWriteVital) return [];
  const name = `${VITAL_NAMES[x.code] || x.display} ${reading(x)} of ${x.effective || 'unknown time'}`;
  const wrong = document.createElement('button');
  wrong.type = 'button';
  wrong.textContent = 'Entered in error';
  wrong.setAttribute('aria-label', 'Mark entered in error: ' + name);
  wrong.addEventListener('click', () => {
    if (confirm(`Mark "${name}" as entered in error? It leaves the vital signs list and cannot be brought back.`)) {
      writeVital(patient, '/' + encodeURIComponent(x.id) + '/entered-in-error', { expectedVersion: x.version }, [wrong]);
    }
  });
  return [wrong];
}

// Only the fields of the chosen kind are shown (and required).
function showVitalFields() {
  const kind = $('vitalKind').value;
  $('vitalBp').hidden = kind !== 'bp';
  $('vitalSingle').hidden = !(kind === 'hr' || kind === 'temp');
  $('vitalUnitRow').hidden = kind !== 'temp';
  $('vitalSystolic').required = $('vitalDiastolic').required = kind === 'bp';
  $('vitalValue').required = kind === 'hr' || kind === 'temp';
  $('vitalValueLabel').textContent = kind === 'hr' ? 'Heart rate (/min)' : 'Temperature';
}
function clearAddVital() {
  $('vitalForm').reset();
  showVitalFields();
  $('addVital').open = false;
  $('vitalError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteVital = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  vitalPatient = patient;
  clearAddVital();
  $('vitalRows').replaceChildren();
  $('vitals').hidden = true;
  $('vitalStatus').textContent = patient ? 'Loading…' : '';
  $('addVital').hidden = !(patient && canWriteVital);
  if (patient) loadVitals(patient, charted);
});
$('vitalKind').addEventListener('change', showVitalFields);

$('vitalForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const kind = $('vitalKind').value;
  const body = { kind, ...($('vitalWhen').value && { effective: $('vitalWhen').value }) };
  if (kind === 'bp') { body.systolic = Number($('vitalSystolic').value); body.diastolic = Number($('vitalDiastolic').value); }
  else { body.value = Number($('vitalValue').value); if (kind === 'temp') body.unit = $('vitalUnit').value; }
  if (await writeVital(vitalPatient, '', body, [$('vitalForm').querySelector('button')])) clearAddVital();
});
