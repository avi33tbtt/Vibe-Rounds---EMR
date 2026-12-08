'use strict';
// S4.03b: allergy list, add and correct. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. A doctor or a nurse sees the controls; the server enforces it.
// Every correction sends the version that was on screen. A drug (RxNorm) allergy needs no category; a SNOMED CT one does (E-05).
const ALLERGY_STATUSES = ['active', 'inactive', 'resolved'];
let canWriteAllergy = false, allergyPatient = null, substancesAsked = 0;

async function loadAllergies(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/allergies`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('allergies').hidden = true;
    $('allergyStatus').textContent = 'Allergies not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  $('allergyRows').replaceChildren(...r.body.allergies.map((x) => {
    const tr = document.createElement('tr');
    const cells = [x.display, `${x.code || ''} (${x.system === 'rxnorm' ? 'RxNorm' : 'SNOMED CT'})`, x.category, x.criticality, x.clinicalStatus, x.onset];
    for (const v of cells) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...allergyActions(patient, x));
    return tr;
  }));
  $('allergies').hidden = !r.body.allergies.length;
  $('allergyStatus').textContent = r.body.allergies.length ? `${r.body.allergies.length} allergy(ies).` : 'No allergies recorded.';
}

async function writeAllergy(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });           // one click, one record
  $('allergyError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/allergies${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('allergyError').textContent = r.status === 409 ? 'Someone else changed this allergy. The list was read again; check it before changing it.'
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadAllergies(patient, mine);
  return ok;
}

function allergyActions(patient, x) {
  if (!canWriteAllergy) return [];
  const name = x.display || x.code;
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'New status of ' + name);
  select.append(...ALLERGY_STATUSES.map((s) => new Option(s, s, s === x.clinicalStatus, s === x.clinicalStatus)));
  const save = document.createElement('button'), wrong = document.createElement('button');
  save.type = wrong.type = 'button';
  save.textContent = 'Save status';
  save.setAttribute('aria-label', 'Save status of ' + name);
  wrong.textContent = 'Entered in error';
  wrong.setAttribute('aria-label', 'Mark entered in error: ' + name);
  const url = '/' + encodeURIComponent(x.id);
  save.addEventListener('click', () => writeAllergy(patient, url + '/status', { clinicalStatus: select.value, expectedVersion: x.version }, [save, wrong]));
  wrong.addEventListener('click', () => {
    if (confirm(`Mark "${name}" as entered in error? It leaves the allergy list and cannot be brought back.`)) {
      writeAllergy(patient, url + '/entered-in-error', { expectedVersion: x.version }, [save, wrong]);
    }
  });
  return [select, save, wrong];
}

function clearSubstances() {
  substancesAsked++;
  $('substance').replaceChildren();
  $('substanceStatus').textContent = '';
  syncCategory();
}
function clearAddAllergy() {
  clearSubstances();
  $('substanceForm').reset();
  $('allergyForm').reset();
  $('addAllergy').open = false;
  $('allergyError').textContent = '';
  syncCategory();
}
// the category is asked only for a SNOMED CT substance; a drug allergy is a medication allergy and the server sets that
function syncCategory() {
  const snomed = $('substance').value.startsWith('snomed|');
  $('allergyCategory').hidden = $('allergyCategoryLabel').hidden = !snomed;
  $('allergyCategory').required = snomed;
  if (!snomed) $('allergyCategory').value = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteAllergy = !!user && ['doctor', 'nurse'].includes(user.role); });
document.addEventListener('chart', ({ detail: patient }) => {
  allergyPatient = patient;
  clearAddAllergy();
  $('allergyRows').replaceChildren();
  $('allergies').hidden = true;
  $('allergyStatus').textContent = patient ? 'Loading…' : '';
  $('addAllergy').hidden = !(patient && canWriteAllergy);
  if (patient) loadAllergies(patient, charted);
});
$('substanceQ').addEventListener('input', clearSubstances);   // an old result must not be saved under new search words
$('substance').addEventListener('change', syncCategory);

$('substanceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearSubstances();
  const mine = substancesAsked;
  const r = await api('/terminology/substances?q=' + encodeURIComponent($('substanceQ').value));
  if (mine !== substancesAsked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('substanceStatus').textContent = r.body.error; return; }
  const found = r.body.concepts;
  // nothing is chosen for the user: the first option is empty
  if (found.length) $('substance').append(new Option('Choose', ''), ...found.map((c) =>
    new Option(`${c.display} (${c.system === 'rxnorm' ? 'RxNorm' : 'SNOMED CT'} ${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, `${c.system}|${c.code}`)));
  $('substanceStatus').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
});

$('allergyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const [system, code] = $('substance').value.split('|');
  const body = { system, code, verificationStatus: $('allergyCertainty').value,
    ...(system === 'snomed' && { category: $('allergyCategory').value }),
    ...($('criticality').value && { criticality: $('criticality').value }), ...($('allergyOnset').value && { onset: $('allergyOnset').value }) };
  if (await writeAllergy(allergyPatient, '', body, [$('allergyForm').querySelector('button')])) clearAddAllergy();
});
