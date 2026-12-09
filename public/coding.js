'use strict';
// S4.07g2: Coding screen shell: tab switching and terminology release status. $, api, show come from app.js.
// Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.
// The Coding tab is for admin, doctor and nurse (coding.formulary.read, S4.07b option C). Lab and viewer never see the tab.
// The server enforces the roles; hiding is only tidiness. A failure is never drawn as an empty table.
const CODING_ROLES = ['admin', 'doctor', 'nurse'];
let codingSession = 0;   // changes on every sign in or out and on every read, so a late answer is dropped

function selectTab(name) {
  for (const b of document.querySelectorAll('.tabs [role="tab"]')) {
    const on = b.id === 'tab-' + name;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    $(b.getAttribute('aria-controls')).hidden = !on;
  }
}

function clearCoding() {
  $('releaseRows').replaceChildren();
  $('releases').hidden = true;
  $('releasesStatus').textContent = '';
  $('releasesWarning').hidden = true;
  $('releasesReload').hidden = true;
}

async function loadReleases() {
  const mine = ++codingSession;
  $('releasesStatus').textContent = 'Reading terminology status...';
  const r = await api('/terminology/releases');
  if (mine !== codingSession) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  $('releasesReload').hidden = false;
  if (r.status !== 200) {
    $('releases').hidden = true;
    $('releasesWarning').hidden = true;
    $('releasesStatus').textContent = 'Terminology status not loaded: ' + (r.status === 403 ? 'your role cannot see it.' : r.body.error);
    return;
  }
  const list = r.body.releases;
  $('releaseRows').replaceChildren(...list.map((x) => {
    const tr = document.createElement('tr');
    tr.insertCell().textContent = x.name;
    tr.insertCell().textContent = x.source === 'loaded' ? 'Loaded release' : 'Demo subset, unverified';
    tr.insertCell().textContent = x.release;
    tr.insertCell().textContent = String(x.count);
    tr.insertCell().textContent = x.loadedAt ? x.loadedAt : 'not applicable';
    return tr;
  }));
  $('releases').hidden = !list.length;
  $('releasesWarning').hidden = !list.some((x) => x.source !== 'loaded');
  const n = list.filter((x) => x.source === 'loaded').length;
  $('releasesStatus').textContent = list.length ? `${n} of ${list.length} systems use a loaded release.` : 'No terminology status returned.';
}

for (const b of document.querySelectorAll('.tabs [role="tab"]')) b.addEventListener('click', () => selectTab(b.id.slice(4)));
$('releasesReload').addEventListener('click', loadReleases);

// On every sign in or out, nothing of the last user stays on the page.
document.addEventListener('session', ({ detail: user }) => {
  codingSession++;
  clearCoding();
  selectTab('patients');
  const allowed = !!user && CODING_ROLES.includes(user.role);
  $('tab-coding').hidden = !allowed;
  if (allowed) loadReleases();
});
