'use strict';
// S4.07h1: formulary list, read only (Coding tab). $, api, show come from app.js. Server text goes in with textContent only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Admin, doctor and nurse read it (coding.formulary.read); the server enforces it.
// A failure is never drawn as an empty list. S4.07h2: only a doctor sees the add form (coding.review); the server enforces it and
// writes the state (proposed), never the caller. h3 (review) comes later.
const FORMULARY_ROLES = ['admin', 'doctor', 'nurse'];
let formularyAsked = 0, formularySession = 0;   // changes on every sign in or out and on every read, so a late answer is dropped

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
    return tr;
  }));
  $('formulary').hidden = !list.length;
  $('formularyStatus').textContent = list.length ? `${list.length} product(s).` : 'No products in the formulary yet.';
}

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
  $('addProduct').hidden = !(user && user.role === 'doctor');
  if (user && FORMULARY_ROLES.includes(user.role)) loadFormulary();
});
