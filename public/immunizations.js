'use strict';
// S4.06d1: immunization list. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Read only here: recording is S4.06d2, Entered in error is S4.06d3.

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
    return tr;
  }));
  $('immunizations').hidden = !r.body.immunizations.length;
  $('immunizationStatus').textContent = r.body.immunizations.length ? `${r.body.immunizations.length} immunization(s).` : 'No immunizations recorded.';
}

document.addEventListener('chart', ({ detail: patient }) => {
  $('immunizationRows').replaceChildren();
  $('immunizations').hidden = true;
  $('immunizationStatus').textContent = patient ? 'Loading…' : '';
  if (patient) loadImmunizations(patient, charted);
});
