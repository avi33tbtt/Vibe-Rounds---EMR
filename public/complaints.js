'use strict';
// S4.08b: complaints in the chart, above Problems: list, add, correct. $, api, show come from app.js; charted from patients.js.
// Server text goes in with textContent only. Only a doctor sees the controls; the server enforces it. PROTOTYPE. Synthetic data only.
(() => {
  let canWrite = false, current = null, searched = 0;
  const url = (p, rest = '') => `/patients/${encodeURIComponent(p.id)}/complaints${rest}`;
  const ended = () => show(null, 'Your session ended. Sign in again.');

  async function load(patient, mine) {
    const r = await api(url(patient));
    if (mine !== charted) return;
    if (r.status === 401) return ended();
    // a failure must never look like an empty list
    if (r.status !== 200) {
      $('complaintRows').replaceChildren();
      $('complaints').hidden = true;
      $('complaintStatus').textContent = 'Complaints not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
      return;
    }
    const list = r.body.complaints;
    $('complaintRows').replaceChildren(...list.map((x) => {
      const tr = document.createElement('tr');
      for (const v of [x.display || x.code, x.code, x.onset ? x.onset.slice(0, 10) : '', new Date(x.recorded).toLocaleDateString()]) tr.insertCell().textContent = v;
      const cell = tr.insertCell();
      if (canWrite) {
        const wrong = document.createElement('button');
        wrong.type = 'button';
        wrong.textContent = 'Entered in error';
        wrong.setAttribute('aria-label', 'Mark complaint entered in error: ' + (x.display || x.code));
        wrong.addEventListener('click', () => {
          if (confirm(`Mark "${x.display || x.code}" as entered in error? It leaves the list and cannot be brought back.`)) {
            write(patient, url(patient, `/${encodeURIComponent(x.id)}/entered-in-error`), { expectedVersion: x.version }, wrong);
          }
        });
        cell.append(wrong);
      }
      return tr;
    }));
    $('complaints').hidden = !list.length;
    $('complaintStatus').textContent = list.length ? `${list.length} complaint(s).` : 'No complaints recorded.';
  }

  // One write for the open chart. Afterwards the list is read again, unless another chart was opened meanwhile.
  async function write(patient, path, body, control) {
    const mine = charted;
    control.disabled = true;                              // one click, one record
    $('complaintError').textContent = '';
    const r = await api(path, body);
    control.disabled = false;
    if (r.status === 401) { ended(); return false; }
    if (mine !== charted) return false;
    const ok = r.status === 200 || r.status === 201;
    if (!ok) {
      $('complaintError').textContent = r.status === 409 ? 'Someone else changed this complaint. The list was read again; check it before changing it.'
        : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
    }
    await load(patient, mine);
    return ok;
  }

  function clearConcepts() {
    searched++;
    $('complaintConcept').replaceChildren();
    $('complaintFound').textContent = '';
  }
  function clearAdd() {
    clearConcepts();
    $('complaintSearch').reset();
    $('complaintForm').reset();
    $('addComplaint').open = false;
    $('complaintError').textContent = '';
  }

  document.addEventListener('session', ({ detail: user }) => { canWrite = !!user && user.role === 'doctor'; });
  document.addEventListener('chart', ({ detail: patient }) => {
    current = patient;
    clearAdd();
    $('complaintRows').replaceChildren();
    $('complaints').hidden = true;
    $('complaintStatus').textContent = patient ? 'Loading…' : '';
    $('addComplaint').hidden = !(patient && canWrite);
    if (patient) load(patient, charted);
  });
  $('complaintQ').addEventListener('input', clearConcepts);     // an old result must not be saved under new search words

  $('complaintSearch').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearConcepts();
    const mine = searched;
    const r = await api('/terminology/conditions?q=' + encodeURIComponent($('complaintQ').value));
    if (mine !== searched) return;
    if (r.status === 401) return ended();
    if (r.status !== 200) { $('complaintFound').textContent = r.body.error; return; }
    const found = r.body.concepts;
    // nothing is chosen for the doctor: the first option is empty
    if (found.length) $('complaintConcept').append(new Option('Choose', ''), ...found.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, c.code)));
    $('complaintFound').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
  });

  $('complaintForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { code: $('complaintConcept').value, ...($('complaintOnset').value && { onset: $('complaintOnset').value }) };
    if (await write(current, url(current), body, $('complaintForm').querySelector('button'))) clearAdd();
  });
})();
