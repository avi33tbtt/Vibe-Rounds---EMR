'use strict';
// S4.05e1, e2: lab results list, enter, entered in error. $, api, show, charted come from app.js and patients.js.
// Only the lab role sees the controls; the server enforces it and judges the number, unit and time. Every change sends the version on screen.
// Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.
let canWriteLabResult = false, labResultPatient = null;

async function loadLabResults(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/lab-results`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('labResults').hidden = true;
    $('labResultStatus').textContent = 'Lab results not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    offerLabOrders([]);
    return;
  }
  $('labResultRows').replaceChildren(...r.body.results.map((x) => {
    const tr = document.createElement('tr');
    const ack = x.acknowledged ? `${x.acknowledged.by || 'not recorded'}, ${x.acknowledged.at || 'time not recorded'}` : 'Not acknowledged';
    // a value of 0 is a result, so only a missing one reads "not recorded"
    for (const v of [x.effective, x.display, x.code, x.value, x.unit, x.orderStatus, ack]) tr.insertCell().textContent = v ?? 'not recorded';
    tr.insertCell().append(...labResultActions(patient, x));
    return tr;
  }));
  $('labResults').hidden = !r.body.results.length;
  $('labResultStatus').textContent = r.body.results.length ? `${r.body.results.length} lab result(s).` : 'No lab results.';
  if (!canWriteLabResult) return;
  // offered: this patient's active orders that have no result yet
  const o = await api(`/patients/${encodeURIComponent(patient.id)}/lab-orders`);
  if (mine !== charted) return;
  if (o.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (o.status !== 200) { offerLabOrders([]); $('labResultOrderStatus').textContent = 'Lab orders not loaded: ' + o.body.error; return; }
  const answered = new Set(r.body.results.map((x) => x.orderId));
  offerLabOrders(o.body.orders.filter((x) => x.status === 'active' && !answered.has(x.id)));
}

// Nothing is chosen for the lab: the first option is empty. A choice already made is kept if it is still offered.
function offerLabOrders(orders) {
  const chosen = $('labResultOrder').value;
  $('labResultOrder').replaceChildren(new Option('Choose', ''), ...orders.map((x) => new Option(`${x.display || x.code}, ordered ${x.authored || 'time not recorded'}`, x.id)));
  $('labResultOrder').value = orders.some((x) => x.id === chosen) ? chosen : '';
  $('labResultOrderStatus').textContent = orders.length ? '' : 'No active order is waiting for a result.';
}

async function writeLabResult(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });           // one click, one record
  $('labResultError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/lab-results${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('labResultError').textContent = r.status === 409 ? `Not saved: ${r.body.error}. The list was read again; check it before trying again.`
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadLabResults(patient, mine);
  return ok;
}

function labResultActions(patient, x) {
  if (!canWriteLabResult || x.acknowledged) return [];       // an acknowledged result can no longer be retired
  const name = `${x.display || x.code} ${x.value ?? 'no value'} ${x.unit || ''}`.trim();
  const wrong = document.createElement('button');
  wrong.type = 'button';
  wrong.textContent = 'Entered in error';
  wrong.setAttribute('aria-label', 'Mark entered in error: ' + name);
  wrong.addEventListener('click', () => {
    if (confirm(`Mark "${name}" as entered in error? It leaves the results list and cannot be brought back.`)) {
      writeLabResult(patient, '/' + encodeURIComponent(x.id) + '/entered-in-error', { expectedVersion: x.version }, [wrong]);
    }
  });
  return [wrong];
}

function clearAddLabResult() {
  $('labResultForm').reset();
  $('addLabResult').open = false;
  $('labResultError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteLabResult = !!user && user.role === 'lab'; });
document.addEventListener('chart', ({ detail: patient }) => {
  labResultPatient = patient;
  clearAddLabResult();
  $('labResultOrder').replaceChildren();
  $('labResultOrderStatus').textContent = '';
  $('addLabResult').hidden = !(patient && canWriteLabResult);
  $('labResultRows').replaceChildren();
  $('labResults').hidden = true;
  $('labResultStatus').textContent = patient ? 'Loading…' : '';
  if (patient) loadLabResults(patient, charted);
});

$('labResultForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = { orderId: $('labResultOrder').value, value: Number($('labResultValue').value), unit: $('labResultUnit').value.trim(),
    ...($('labResultWhen').value && { effective: $('labResultWhen').value }) };
  if (await writeLabResult(labResultPatient, '', body, [$('labResultForm').querySelector('button')])) clearAddLabResult();
});
