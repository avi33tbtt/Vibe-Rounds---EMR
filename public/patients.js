'use strict';
// S4.01d, S4.02c: search, register, open the chart with its problem list. $, api and show come from app.js. Server text goes in with textContent only. PROTOTYPE. Synthetic data only.
let asked = 0;   // only the newest search may draw; also raised on sign out, so a late answer shows nothing

let charted = 0;   // only the newest chart may draw, so one patient's problems never appear under another's name

function clearChart() {
  charted++;
  $('opened').hidden = true;
  $('problemRows').replaceChildren();
  $('problems').hidden = true;
  $('openedName').textContent = $('openedDetail').textContent = $('problemStatus').textContent = '';
  document.dispatchEvent(new CustomEvent('chart', { detail: null }));   // problems.js clears its forms
}

async function open_(p) {
  clearChart();
  const mine = charted;
  $('openedName').textContent = `${p.family || ''}, ${p.given || ''}`;
  $('openedDetail').textContent = `${p.gender || 'sex not recorded'} · born ${p.birthDate || 'not recorded'} · MRN ${p.mrn || 'none'} · id ${p.id}`;
  $('problemStatus').textContent = 'Loading…';
  $('opened').hidden = false;
  $('opened').focus();
  document.dispatchEvent(new CustomEvent('chart', { detail: p }));
  await loadProblems(p, mine);
}

async function loadProblems(p, mine) {
  const r = await api(`/patients/${encodeURIComponent(p.id)}/chart`);
  if (mine !== charted) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty problem list
  if (r.status !== 200) { $('problemStatus').textContent = 'Problems not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error); return; }
  const explorer = await explorerBaseUrl();             // explorer-link.js
  if (mine !== charted) return;
  $('problemRows').replaceChildren(...r.body.problems.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.display, x.code, x.clinicalStatus, x.verificationStatus, x.onset]) tr.insertCell().textContent = v || 'not recorded';
    tr.insertCell().append(...problemActions(p, x), ...explorerLink(explorer, x.code, x.display));       // problems.js
    return tr;
  }));
  $('problems').hidden = !r.body.problems.length;
  $('problemStatus').textContent = r.body.problems.length ? `${r.body.problems.length} problem(s).` : 'No problems recorded.';
}

function draw(patients) {
  $('rows').replaceChildren(...patients.map((p) => {
    const tr = document.createElement('tr');
    for (const v of [p.family, p.given, p.gender, p.birthDate, p.mrn]) tr.insertCell().textContent = v || '';
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Open';
    b.setAttribute('aria-label', `Open ${p.family || ''}, ${p.given || ''}`);
    b.addEventListener('click', () => open_(p));
    tr.insertCell().append(b);
    return tr;
  }));
  $('list').hidden = !patients.length;
}

async function search() {
  const mine = ++asked;
  draw([]);
  $('listStatus').textContent = 'Searching…';
  const r = await api('/patients?q=' + encodeURIComponent($('q').value));
  if (mine !== asked) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('listStatus').textContent = r.status === 403 ? 'Your role cannot see patients.' : r.body.error; return; }
  draw(r.body.patients);
  const n = r.body.patients.length;
  $('listStatus').textContent = r.body.more ? `Showing the first ${n}. Search to narrow the list.` : `${n} patient(s).`;
}

$('searchForm').addEventListener('submit', (e) => { e.preventDefault(); search(); });
$('close').addEventListener('click', () => { clearChart(); $('q').focus(); });

$('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = e.submitter || $('registerForm').querySelector('button');
  button.disabled = true;                 // one click, one patient
  $('registerError').textContent = '';
  const r = await api('/patients', Object.fromEntries(new FormData($('registerForm'))));
  button.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 201) { $('registerError').textContent = r.body.error; return; }
  $('registerForm').reset();
  $('register').open = false;
  $('q').value = r.body.patient.id;
  await search();
  open_(r.body.patient);
});

// On every sign in or out, nothing of the last user stays on the page. The server enforces the roles; hiding is only tidiness.
document.addEventListener('session', ({ detail: user }) => {
  asked++;
  draw([]);
  $('listStatus').textContent = $('registerError').textContent = '';
  clearChart();
  $('searchForm').reset();
  $('registerForm').reset();
  $('register').open = false;
  $('register').hidden = !user || !['doctor', 'nurse'].includes(user.role);
  if (user) search();
});
