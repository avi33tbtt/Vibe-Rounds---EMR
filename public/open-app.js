'use strict';
// S19.09e (W43): "Open app" on an opened chart (SMART EHR launch). The server makes a one-time launch id for this person, app and patient and returns the app's address;
// this page only opens it in a new tab. $ and api come from app.js. Hiding the row is tidiness: the server decides who may launch and which apps exist. PROTOTYPE. Synthetic data only.
let launchUser = null, launchPatient = null, launching = 0;

async function syncLaunch() {
  const mine = ++launching;
  $('openAppRow').hidden = true; $('openAppStatus').textContent = '';
  if (!launchUser || !launchPatient) return;
  const r = await api('/fhir/auth/launch-apps');
  if (mine !== launching || r.status !== 200 || !r.body.apps || !r.body.apps.length) return;   // a late answer never shows under another chart
  const sel = $('openAppSel'); sel.replaceChildren();
  for (const a of r.body.apps) { const o = document.createElement('option'); o.value = a.client_id; o.textContent = a.name; sel.append(o); }
  $('openAppRow').hidden = false;
}

async function openApp() {
  const p = launchPatient; if (!p) return;
  $('openApp').disabled = true; $('openAppStatus').textContent = 'Starting…';
  const r = await api('/fhir/auth/launch', { client_id: $('openAppSel').value, patient: p.id });
  $('openApp').disabled = false;
  if (r.status === 200 && r.body.url) { $('openAppStatus').textContent = 'The app opened in a new tab. You will sign in to approve it.'; window.open(r.body.url, '_blank', 'noopener'); return; }
  $('openAppStatus').textContent = r.status === 401 ? 'Your session ended. Sign in again.' : r.status === 403 ? 'Your role cannot open an app.' : `The app could not be opened: ${(r.body && (r.body.error || r.body.message)) || r.status}`;
}

$('openApp').addEventListener('click', openApp);
document.addEventListener('chart', ({ detail }) => { launchPatient = detail; syncLaunch(); });
document.addEventListener('session', ({ detail }) => { launchUser = detail; launchPatient = null; syncLaunch(); });
