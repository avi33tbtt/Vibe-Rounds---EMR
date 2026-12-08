'use strict';
// S4.06d1: immunization list. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. S4.06d3: Entered in error asks first and sends the version on screen.
// S4.06d2: record. Doctor and nurse see the form (a viewer reads); the server enforces it. Nothing is chosen by default.
let canWriteImmunization = false, immunizationPatient = null, vaccinesAsked = 0;

async function loadImmunizations(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/immunizations`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('immunizations').hidden = true;
    $('immunizationStatus').textContent = 'Immunizations not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  $('immunizationRows').replaceChildren(...r.body.immunizations.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.occurrence, x.display, x.code, x.lot]) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...immunizationActions(patient, x));
    return tr;
  }));
  $('immunizations').hidden = !r.body.immunizations.length;
  $('immunizationStatus').textContent = r.body.immunizations.length ? `${r.body.immunizations.length} immunization(s).` : 'No immunizations recorded.';
}

function immunizationActions(patient, x) {
  if (!canWriteImmunization) return [];
  const name = `${x.display || x.code}, ${x.occurrence || 'date not recorded'}`;   // the same vaccine can be on two rows
  const wrong = document.createElement('button');
  wrong.type = 'button';
  wrong.textContent = 'Entered in error';
  wrong.setAttribute('aria-label', 'Mark entered in error: ' + name);
  wrong.addEventListener('click', async () => {
    if (!confirm(`Mark \"${name}\" as entered in error? It leaves the immunization list and cannot be brought back.`)) return;
    const mine = charted;
    wrong.disabled = true;
    $('immunizationError').textContent = '';
    const r = await api(`/patients/${encodeURIComponent(patient.id)}/immunizations/${encodeURIComponent(x.id)}/entered-in-error`, { expectedVersion: x.version });
    wrong.disabled = false;
    if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
    if (mine !== charted) return;
    if (r.status !== 200) {
      $('immunizationError').textContent = r.status === 409 ? 'Someone else changed this immunization. The list was read again; check it before changing it.'
        : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
    }
    await loadImmunizations(patient, mine);
  });
  return [wrong];
}

function clearVaccineChoices() {
  vaccinesAsked++;
  $('vaccineCode').replaceChildren();
  $('vaccineSearchStatus').textContent = '';
}
function clearAddImmunization() {
  clearVaccineChoices();
  $('vaccineSearchForm').reset();
  $('immunizationForm').reset();
  $('addImmunization').open = false;
  $('immunizationError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteImmunization = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  immunizationPatient = patient;
  clearAddImmunization();
  $('immunizationRows').replaceChildren();
  $('immunizations').hidden = true;
  $('immunizationStatus').textContent = patient ? 'Loading…' : '';
  $('addImmunization').hidden = !(patient && canWriteImmunization);
  if (patient) loadImmunizations(patient, charted);
});
$('vaccineQ').addEventListener('input', clearVaccineChoices);   // an old result must not be saved under new search words

$('vaccineSearchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearVaccineChoices();
  const mine = vaccinesAsked;
  const r = await api('/terminology/vaccines?q=' + encodeURIComponent($('vaccineQ').value));
  if (mine !== vaccinesAsked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('vaccineSearchStatus').textContent = r.body.error; return; }
  const found = r.body.concepts;
  // nothing is chosen for the user: the first option is empty
  if (found.length) $('vaccineCode').append(new Option('Choose', ''), ...found.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, c.code)));
  $('vaccineSearchStatus').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
});

$('immunizationForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!$('vaccineCode').value) return;                        // an empty choice saves nothing
  const patient = immunizationPatient, mine = charted;
  const button = $('immunizationForm').querySelector('button');
  button.disabled = true;                                     // one click, one record
  $('immunizationError').textContent = '';
  const body = { code: $('vaccineCode').value, occurrence: $('vaccineDate').value, lot: $('vaccineLot').value.trim() };
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/immunizations`, body);
  button.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (mine !== charted) return;
  if (r.status === 201) clearAddImmunization();
  else $('immunizationError').textContent = r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  await loadImmunizations(patient, mine);
});
