'use strict';
// S8.12b (E7.1): "Download chart (FHIR)" button on an opened chart, doctor only. Saves exactly what GET /api/patients/:id/fhir-export returns. PROTOTYPE. Synthetic data only. Not for clinical use.
// $ comes from app.js. Hiding the button is only tidiness: the server refuses every other role (chart.export) and audits the refusal.
let exportUser = null;       // set on every sign in or out
let exportPatient = null;    // the chart now open, or null
let exporting = 0;           // only the newest click may report, so a late answer never shows under another chart

function syncExport() {
  const show = !!exportPatient && !!exportUser && exportUser.role === 'doctor';
  $('exportChart').hidden = !show;
  if (!show) { exporting++; $('exportChart').disabled = false; $('exportStatus').textContent = ''; }
}

async function downloadChart() {
  const p = exportPatient;
  if (!p) return;
  const mine = ++exporting;
  $('exportChart').disabled = true;
  $('exportStatus').textContent = 'Preparing the file…';
  let r, text = '';
  try { r = await fetch(`/api/patients/${encodeURIComponent(p.id)}/fhir-export`); text = await r.text(); } catch { r = null; }
  if (mine !== exporting) return;
  $('exportChart').disabled = false;
  if (!r) { $('exportStatus').textContent = 'The server could not be reached.'; return; }
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) {
    let why = '';
    try { why = JSON.parse(text).error.message || JSON.parse(text).error; } catch { /* not JSON */ }
    $('exportStatus').textContent = r.status === 403 ? 'Your role cannot download a chart.' : `Download failed: ${why || r.status}`;
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/fhir+json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `chart-${p.id}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  $('exportStatus').textContent = 'Chart file downloaded. It names the patient: keep it safe.';
}

$('exportChart').addEventListener('click', downloadChart);
document.addEventListener('chart', ({ detail }) => { exportPatient = detail; syncExport(); });
document.addEventListener('session', ({ detail }) => { exportUser = detail; exportPatient = null; syncExport(); });
