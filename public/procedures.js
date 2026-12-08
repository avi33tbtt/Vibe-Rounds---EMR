'use strict';
// S4.06b: procedure list, record and correct. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Doctor and nurse see the controls (a viewer reads); the server enforces it.
// Every correction sends the version that was on screen. Nothing is chosen by default: the first option of the search is empty.
const PROCEDURE_STATUSES = ['preparation', 'in-progress', 'on-hold', 'stopped', 'completed', 'not-done'];
let canWriteProcedure = false, procedurePatient = null, proceduresAsked = 0;

async function loadProcedures(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/procedures`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('procedures').hidden = true;
    $('procedureStatus').textContent = 'Procedures not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  $('procedureRows').replaceChildren(...r.body.procedures.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.performed, x.display, x.code, x.status]) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...procedureActions(patient, x));
    return tr;
  }));
  $('procedures').hidden = !r.body.procedures.length;
  $('procedureStatus').textContent = r.body.procedures.length ? `${r.body.procedures.length} procedure(s).` : 'No procedures recorded.';
}

async function writeProcedure(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });           // one click, one record
  $('procedureError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/procedures${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('procedureError').textContent = r.status === 409 ? 'Someone else changed this procedure. The list was read again; check it before changing it.'
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadProcedures(patient, mine);
  return ok;
}

function procedureActions(patient, x) {
  if (!canWriteProcedure) return [];
  const name = x.display || x.code;
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'New status of ' + name);
  select.append(...PROCEDURE_STATUSES.map((s) => new Option(s, s, s === x.status, s === x.status)));
  const save = document.createElement('button'), wrong = document.createElement('button');
  save.type = wrong.type = 'button';
  save.textContent = 'Save status';
  save.setAttribute('aria-label', 'Save status of ' + name);
  wrong.textContent = 'Entered in error';
  wrong.setAttribute('aria-label', 'Mark entered in error: ' + name);
  const url = '/' + encodeURIComponent(x.id);
  save.addEventListener('click', () => writeProcedure(patient, url + '/status', { status: select.value, expectedVersion: x.version }, [save, wrong]));
  wrong.addEventListener('click', () => {
    if (confirm(`Mark \"${name}\" as entered in error? It leaves the procedure list and cannot be brought back.`)) {
      writeProcedure(patient, url + '/entered-in-error', { expectedVersion: x.version }, [save, wrong]);
    }
  });
  return [select, save, wrong];
}

function clearProcedureChoices() {
  proceduresAsked++;
  $('procedureCode').replaceChildren();
  $('procSearchStatus').textContent = '';
}
function clearAddProcedure() {
  clearProcedureChoices();
  $('procSearchForm').reset();
  $('procedureForm').reset();
  $('addProcedure').open = false;
  $('procedureError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteProcedure = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  procedurePatient = patient;
  clearAddProcedure();
  $('procedureRows').replaceChildren();
  $('procedures').hidden = true;
  $('procedureStatus').textContent = patient ? 'Loading…' : '';
  $('addProcedure').hidden = !(patient && canWriteProcedure);
  if (patient) loadProcedures(patient, charted);
});
$('procQ').addEventListener('input', clearProcedureChoices);   // an old result must not be saved under new search words

$('procSearchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearProcedureChoices();
  const mine = proceduresAsked;
  const r = await api('/terminology/procedures?q=' + encodeURIComponent($('procQ').value));
  if (mine !== proceduresAsked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('procSearchStatus').textContent = r.body.error; return; }
  const found = r.body.concepts;
  // nothing is chosen for the user: the first option is empty
  if (found.length) $('procedureCode').append(new Option('Choose', ''), ...found.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, c.code)));
  $('procSearchStatus').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
});

$('procedureForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!$('procedureCode').value) return;                      // an empty choice saves nothing
  const body = { code: $('procedureCode').value, status: $('procedureNewStatus').value, performed: $('procPerformed').value };
  if (await writeProcedure(procedurePatient, '', body, [$('procedureForm').querySelector('button')])) clearAddProcedure();
});
