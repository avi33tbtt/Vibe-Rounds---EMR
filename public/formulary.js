'use strict';
// S4.07h1: formulary list, read only (Coding tab). $, api, show come from app.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Admin, doctor and nurse read it (coding.formulary.read); the server enforces it.
// A failure is never drawn as an empty list. S4.07h2: only a doctor sees the add form (coding.review); the server enforces it and
// writes the state (proposed), never the caller. S4.07h3: only a doctor sees Review (approve, edit, reject);
// the reviewer is the signed-in user and is never typed, and every change sends the version on screen. A rejected product is final.
const FORMULARY_ROLES = ['admin', 'doctor', 'nurse'];
let formularyAsked = 0, formularySession = 0, canReview = false, reviewing = null, reviewAsked = 0;   // changes on every sign in or out and on every read, so a late answer is dropped

function clearFormulary() {
  $('formularyRows').replaceChildren();
  $('formulary').hidden = true;
  $('formularyStatus').textContent = '';
  $('formularyReload').hidden = true;
}

async function loadFormulary() {
  const mine = ++formularyAsked;
  $('formularyStatus').textContent = 'Reading the formulary...';
  const r = await api('/coding/formulary');
  if (mine !== formularyAsked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  $('formularyReload').hidden = false;
  if (r.status !== 200) {
    $('formulary').hidden = true;
    $('formularyStatus').textContent = 'Formulary not loaded: ' + (r.status === 403 ? 'your role cannot see it.' : r.body.error);
    return;
  }
  const list = r.body.products;
  $('formularyRows').replaceChildren(...list.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.product, x.state, x.code, x.display, x.reviewer, x.reviewedAt]) tr.insertCell().textContent = v || 'none';
    tr.insertCell().textContent = String(x.version);
    tr.insertCell().append(...reviewButton(x));
    return tr;
  }));
  closeReview();                                              // an open panel holds a version that may be old now
  $('formulary').hidden = !list.length;
  $('formularyStatus').textContent = list.length ? `${list.length} product(s).` : 'No products in the formulary yet.';
}

function reviewButton(x) {
  if (!canReview || x.state === 'rejected') return [];       // a rejected product is final
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = 'Review';
  b.setAttribute('aria-label', 'Review product: ' + x.product);
  b.addEventListener('click', () => openReview(x));
  return [b];
}

function clearReviewChoices() {
  reviewAsked++;
  $('reviewCode').replaceChildren();
  $('reviewSearchStatus').textContent = '';
}
function closeReview() {
  reviewing = null;
  clearReviewChoices();
  $('reviewSearchForm').reset();
  $('reviewError').textContent = '';
  $('reviewPanel').hidden = true;
}
function openReview(x) {
  closeReview();
  reviewing = { id: x.id, version: x.version, product: x.product, state: x.state };
  $('reviewTitle').textContent = 'Review: ' + x.product;
  $('reviewCurrent').textContent = x.code ? `Now ${x.state}: RxNorm ${x.code} (${x.display}).` : `Now ${x.state}, no code.`;
  $('reviewApprove').hidden = x.state !== 'proposed';
  $('reviewEdit').hidden = !['approved', 'edited'].includes(x.state);
  $('reviewPanel').hidden = false;
  $('reviewPanel').focus();
}

async function sendReview(action) {
  if (!reviewing) return;
  const body = { action, expectedVersion: reviewing.version };
  if (action !== 'reject') {
    body.code = $('reviewCode').value;
    if (!body.code) return;                                    // nothing is chosen by default; an empty choice saves nothing
  } else if (!confirm(`Reject "${reviewing.product}"? It has no match and cannot be reviewed again.`)) return;
  const sess = formularySession, id = reviewing.id, buttons = $('reviewPanel').querySelectorAll('button');
  for (const b of buttons) b.disabled = true;                  // one click, one request
  $('reviewError').textContent = '';
  const r = await api(`/coding/formulary/${encodeURIComponent(id)}/review`, body);
  for (const b of buttons) b.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (sess !== formularySession) return;
  if (r.status === 200 || r.status === 201) return loadFormulary();
  if (r.status === 409) {
    await loadFormulary();                                     // closes the panel
    $('formularyStatus').textContent = 'Someone else changed this product. The list was read again; check it before changing it.';
    return;
  }
  $('reviewError').textContent = r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
}

$('reviewQ').addEventListener('input', clearReviewChoices);    // an old result must not be saved under new search words
$('reviewSearchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearReviewChoices();
  const mine = reviewAsked, sess = formularySession;
  const r = await api('/terminology/medications?q=' + encodeURIComponent($('reviewQ').value));
  if (mine !== reviewAsked || sess !== formularySession) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('reviewSearchStatus').textContent = r.body.error; return; }
  const found = r.body.concepts;
  if (found.length) $('reviewCode').append(new Option('Choose', ''), ...found.map((c) => new Option(`${c.display} (${c.code})${c.status === 'unverified' ? ', unverified' : ''}`, c.code)));
  $('reviewSearchStatus').textContent = found.length ? `${found.length} found. Choose one below.` : 'Nothing found.';
});
$('reviewApprove').addEventListener('click', () => sendReview('approve'));
$('reviewEdit').addEventListener('click', () => sendReview('edit'));
$('reviewReject').addEventListener('click', () => sendReview('reject'));
$('reviewCancel').addEventListener('click', closeReview);

function clearAddProduct() {
  $('productForm').reset();
  $('addProduct').open = false;
  $('productError').textContent = '';
}

$('formularyReload').addEventListener('click', loadFormulary);

$('productForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const product = $('productText').value.trim();
  if (!product) return;                                       // an empty text saves nothing
  const sess = formularySession, button = $('productForm').querySelector('button');
  button.disabled = true;                                     // one click, one product
  $('productError').textContent = '';
  const r = await api('/coding/formulary', { product });
  button.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (sess !== formularySession) return;
  if (r.status === 201) { clearAddProduct(); await loadFormulary(); return; }
  $('productError').textContent = r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
});

document.addEventListener('session', ({ detail: user }) => {
  formularyAsked++; formularySession++;
  clearFormulary();
  clearAddProduct();
  closeReview();
  canReview = !!user && user.role === 'doctor';
  $('addProduct').hidden = !(user && user.role === 'doctor');
  if (user && FORMULARY_ROLES.includes(user.role)) loadFormulary();
});
