'use strict';
// S4.05e1: lab results list, read only. $, api, show, charted come from app.js and patients.js.
// Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.

async function loadLabResults(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/lab-results`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('labResults').hidden = true;
    $('labResultStatus').textContent = 'Lab results not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  $('labResultRows').replaceChildren(...r.body.results.map((x) => {
    const tr = document.createElement('tr');
    const ack = x.acknowledged ? `${x.acknowledged.by || 'not recorded'}, ${x.acknowledged.at || 'time not recorded'}` : 'Not acknowledged';
    // a value of 0 is a result, so only a missing one reads "not recorded"
    for (const v of [x.effective, x.display, x.code, x.value, x.unit, x.orderStatus, ack]) tr.insertCell().textContent = v ?? 'not recorded';
    return tr;
  }));
  $('labResults').hidden = !r.body.results.length;
  $('labResultStatus').textContent = r.body.results.length ? `${r.body.results.length} lab result(s).` : 'No lab results.';
}

document.addEventListener('chart', ({ detail: patient }) => {
  $('labResultRows').replaceChildren();
  $('labResults').hidden = true;
  $('labResultStatus').textContent = patient ? 'Loading…' : '';
  if (patient) loadLabResults(patient, charted);
});
