'use strict';
// S4.05d: lab orders list, order, cancel, entered in error. $, api, show, charted come from app.js and patients.js.
// Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.
// Only a doctor sees the controls (nurse, viewer and lab read the list); the server enforces it. Every change sends the version on screen.
// An order is completed by acknowledging its result (S4.05e), so there is no "complete" control here.
let canWriteLabOrder = false, labOrderPatient = null, labTestsAsked = 0;

async function loadLabOrders(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/lab-orders`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('labOrders').hidden = true;
    $('labOrderStatus').textContent = 'Lab orders not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  $('labOrderRows').replaceChildren(...r.body.orders.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.authored, x.display, x.code, x.status]) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...labOrderActions(patient, x));
    return tr;
  }));
  $('labOrders').hidden = !r.body.orders.length;
  $('labOrderStatus').textContent = r.body.orders.length ? `${r.body.orders.length} lab order(s).` : 'No lab orders.';
}

async function writeLabOrder(patient, path, body, controls) {
  const mine = charted;
  controls.forEach((c) => { c.disabled = true; });           // one click, one record
  $('labOrderError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/lab-orders${path}`, body);
  controls.forEach((c) => { c.disabled = false; });
  if (r.status === 401) { show(null, 'Your session ended. Sign in again.'); return false; }
  if (mine !== charted) return false;
  const ok = r.status === 200 || r.status === 201;
  if (!ok) {
    $('labOrderError').textContent = r.status === 409 ? 'Someone else changed this order. The list was read again; check it before changing it.'
      : r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  }
  await loadLabOrders(patient, mine);
  return ok;
}

function labOrderActions(patient, x) {
  if (!canWriteLabOrder) return [];
  const name = x.display || x.code, url = '/' + encodeURIComponent(x.id), buttons = [];
  const button = (label, aria) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', aria + name); buttons.push(b); return b; };
  if (x.status === 'active') {                               // only an active order can be cancelled
    button('Cancel order', 'Cancel order: ').addEventListener('click', () => {
      if (confirm(`Cancel the order for \"${name}\"? It stays on the list as revoked.`)) writeLabOrder(patient, url + '/status', { status: 'revoked', expectedVersion: x.version }, buttons);
    });
  }
  button('Entered in error', 'Mark entered in error: ').addEventListener('click', () => {
    if (confirm(`Mark the order for \"${name}\" as entered in error? It leaves the list and cannot be brought back.`)) {
      writeLabOrder(patient, url + '/entered-in-error', { expectedVersion: x.version }, buttons);
    }
  });
  return buttons;
}

function clearLabTests() {
  labTestsAsked++;
  $('labTest').replaceChildren();
  $('labSearchStatus').textContent = '';
}
function clearAddLabOrder() {
  clearLabTests();
  $('labSearchForm').reset();
  $('labOrderForm').reset();
  $('addLabOrder').open = false;
  $('labOrderError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteLabOrder = !!user && user.role === 'doctor'; });
document.addEventListener('chart', ({ detail: patient }) => {
  labOrderPatient = patient;
  clearAddLabOrder();
  $('labOrderRows').replaceChildren();
  $('labOrders').hidden = true;
  $('labOrderStatus').textContent = patient ? 'Loading…' : '';
  $('addLabOrder').hidden = !(patient && canWriteLabOrder);
  if (patient) loadLabOrders(patient, charted);
});
$('labQ').addEventListener('input', clearLabTests);        // an old result must not be ordered under new search words

$('labSearchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearLabTests();
  const mine = labTestsAsked;
  const r = await api('/terminology/lab-tests?q=' + encodeURIComponent($('labQ').value));
  if (mine !== labTestsAsked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('labSearchStatus').textContent = r.body.error; return; }
  const found = r.body.concepts;
  // nothing is chosen for the doctor: the first option is empty
  if (found.length) $('labTest').append(new Option('Choose', ''), ...found.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, c.code)));
  $('labSearchStatus').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
});

$('labOrderForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (await writeLabOrder(labOrderPatient, '', { code: $('labTest').value }, [$('labOrderForm').querySelector('button')])) clearAddLabOrder();
});
