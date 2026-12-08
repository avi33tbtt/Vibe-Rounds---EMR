'use strict';
// S4.02d: add and correct problems. $, api, show come from app.js; charted and loadProblems from patients.js. PROTOTYPE. Synthetic data only.
// Only a doctor sees these controls; the server enforces it. Every correction sends the version that was on screen.
const STATUSES = ['active', 'recurrence', 'relapse', 'inactive', 'remission', 'resolved'];
let canWrite = false, current = null, searched = 0;

// One write for the patient whose chart is open. Afterwards the list is read again, unless another chart was opened meanwhile.
async function write(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });          // one click, one record
  $('problemError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/problems${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('problemError').textContent = r.status === 409 ? 'Someone else changed this problem. The list was read again; check it before changing it.'
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadProblems(patient, mine);
  return ok;
}

function problemActions(patient, x) {
  if (!canWrite) return [];
  const name = x.display || x.code;
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'New status of ' + name);
  select.append(...STATUSES.map((s) => new Option(s, s, s === x.clinicalStatus, s === x.clinicalStatus)));
  const save = document.createElement('button'), wrong = document.createElement('button');
  save.type = wrong.type = 'button';
  save.textContent = 'Save status';
  save.setAttribute('aria-label', 'Save status of ' + name);
  wrong.textContent = 'Entered in error';
  wrong.setAttribute('aria-label', 'Mark entered in error: ' + name);
  const url = '/' + encodeURIComponent(x.id);
  save.addEventListener('click', () => write(patient, url + '/status', { clinicalStatus: select.value, expectedVersion: x.version }, [save, wrong]));
  wrong.addEventListener('click', () => {
    if (confirm(`Mark "${name}" as entered in error? It leaves the problem list and cannot be brought back.`)) {
      write(patient, url + '/entered-in-error', { expectedVersion: x.version }, [save, wrong]);
    }
  });
  return [select, save, wrong];
}

function clearConcepts() {
  searched++;
  $('concept').replaceChildren();
  $('conceptStatus').textContent = '';
}
function clearAdd() {
  clearConcepts();
  $('conceptForm').reset();
  $('problemForm').reset();
  $('addProblem').open = false;
  $('problemError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWrite = !!user && user.role === 'doctor'; });
document.addEventListener('chart', ({ detail: patient }) => {
  current = patient;
  clearAdd();
  $('addProblem').hidden = !(patient && canWrite);
});
$('conceptQ').addEventListener('input', clearConcepts);     // an old result must not be saved under new search words

$('conceptForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearConcepts();
  const mine = searched;
  const r = await api('/terminology/conditions?q=' + encodeURIComponent($('conceptQ').value));
  if (mine !== searched) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('conceptStatus').textContent = r.body.error; return; }
  const found = r.body.concepts;
  // nothing is chosen for the doctor: the first option is empty
  if (found.length) $('concept').append(new Option('Choose', ''), ...found.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, c.code)));
  $('conceptStatus').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
});

$('problemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = { code: $('concept').value, verificationStatus: $('certainty').value, ...($('onset').value && { onset: $('onset').value }) };
  if (await write(current, '', body, [$('problemForm').querySelector('button')])) clearAdd();
});
