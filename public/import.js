'use strict';
// S8.12e: Import screen. Doctor only (the server enforces it; hiding the tab is only tidiness). $, api, show come from app.js; selectTab from coding.js.
// Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.
let importSession = 0, openBatch = null;

function clearImportReport() {
  for (const k of ['importLeftOut', 'importUnmapped']) { $(k).hidden = true; $(k + 'Rows').replaceChildren(); $(k + 'Heading').textContent = ''; }
}

function clearImport() {
  importSession++; openBatch = null;
  for (const id of ['importStatus', 'importError', 'batchesStatus', 'itemsStatus', 'itemsError']) $(id).textContent = '';
  $('importProblems').replaceChildren(); $('importProblems').hidden = true;
  $('importChoose').hidden = true; $('importChooseRows').replaceChildren(); $('importChanges').hidden = true; $('importChangeRows').replaceChildren();
  clearImportReport();
  $('batchRows').replaceChildren(); $('batches').hidden = true;
  $('itemRows').replaceChildren(); $('batchItemsCard').hidden = true;
  $('importFile').value = '';
}

async function loadBatches() {
  const mine = ++importSession;
  $('batchesStatus').textContent = 'Reading staged batches...';
  const r = await api('/import/batches');
  if (mine !== importSession) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('batches').hidden = true; $('batchesStatus').textContent = 'Batches not loaded: ' + (r.status === 403 ? 'your role cannot import.' : r.body.error); return; }
  const list = r.body.batches || [];
  $('batchRows').replaceChildren(...list.map((b) => {
    const tr = document.createElement('tr');
    for (const v of [b.id, b.sourcePatientId, b.items ?? b.itemCount ?? b.entryCount, b.accepted, b.rejected]) tr.insertCell().textContent = v === undefined || v === null ? '' : String(v);
    const open = document.createElement('button');
    open.type = 'button'; open.textContent = 'Review items';
    open.setAttribute('aria-label', 'Review items of batch ' + b.id);
    open.addEventListener('click', () => loadItems(b.id));
    tr.insertCell().append(open);
    return tr;
  }));
  $('batches').hidden = !list.length;
  $('batchesStatus').textContent = list.length ? `${list.length} batch(es).` : 'No staged batches.';
}

async function loadItems(batchId) {
  const mine = importSession;
  openBatch = batchId;
  $('itemsError').textContent = '';
  const r = await api(`/import/batches/${encodeURIComponent(batchId)}/items`);
  if (mine !== importSession) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) { $('batchItemsCard').hidden = false; $('itemRows').replaceChildren(); $('itemsStatus').textContent = 'Items not loaded: ' + r.body.error; return; }
  $('batchItemsCard').hidden = false;
  $('batchItemsHeading').textContent = 'Items of batch ' + batchId;
  $('itemRows').replaceChildren(...r.body.items.map((it) => {
    const tr = document.createElement('tr');
    for (const v of [it.type, it.id, it.state]) tr.insertCell().textContent = v || '';
    const cell = tr.insertCell();
    if (it.state === 'staged' || it.state === 'pending') {
      for (const [what, label] of [['accept', 'Accept'], ['reject', 'Reject']]) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = label;
        b.setAttribute('aria-label', `${label} ${it.type} ${it.id}`);
        b.addEventListener('click', () => decide(batchId, it, what, b));
        cell.append(b, ' ');
      }
    }
    return tr;
  }));
  $('itemsStatus').textContent = `${r.body.items.length} item(s).`;
  const staged = r.body.items.filter((it) => it.state === 'staged' || it.state === 'pending').length;
  $('acceptAllBar').hidden = staged === 0; $('acceptAllAsk').hidden = true; $('acceptAllBtn').hidden = false;
  $('acceptAllText').textContent = `Write ${staged} staged item(s) to the chart under new ids, the Patient first?`;
}

// S21.05a: accept every staged item of the open batch. The confirmation is in the page (no dialog); items that cannot be accepted stay staged with a reason.
function wireAcceptAll() {
  $('acceptAllBtn').addEventListener('click', () => { $('acceptAllBtn').hidden = true; $('acceptAllAsk').hidden = false; });
  $('acceptAllNo').addEventListener('click', () => { $('acceptAllAsk').hidden = true; $('acceptAllBtn').hidden = false; });
  $('acceptAllYes').addEventListener('click', async () => {
    const mine = importSession, batchId = openBatch;
    if (!batchId) return;
    $('acceptAllYes').disabled = true; $('itemsError').textContent = '';
    const r = await api(`/import/batches/${encodeURIComponent(batchId)}/accept-all`, {});
    $('acceptAllYes').disabled = false;
    if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
    if (mine !== importSession) return;
    await loadItems(batchId); loadBatches();
    if (r.status !== 200) { $('itemsError').textContent = 'Not done: ' + r.body.error; return; }
    $('itemsStatus').textContent = `${r.body.accepted} accepted.` + (r.body.remaining ? ` ${r.body.remaining} stayed staged: ` + r.body.failed.slice(0, 5).map((f) => `${f.type} ${f.id} (${f.error})`).join('; ') : '');
  });
}
wireAcceptAll();

async function decide(batchId, it, what, button) {
  const mine = importSession;
  if (what === 'accept' && !confirm(`Accept ${it.type} ${it.id}? It is written to the chart under a new id.`)) return;
  button.disabled = true;
  $('itemsError').textContent = '';
  const r = await api(`/import/batches/${encodeURIComponent(batchId)}/items/${encodeURIComponent(it.entry)}/${what}`, {});
  button.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (mine !== importSession) return;
  if (r.status !== 200) $('itemsError').textContent = (r.status === 409 ? 'Cannot decide this item now: ' : 'Not done: ') + r.body.error;
  await loadItems(batchId);
  loadBatches();
}

function showImportChanges(changes) {
  const v = importChangeLines(changes);
  $('importChangesHeading').textContent = v.heading;
  $('importChangeRows').replaceChildren(...v.lines.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  $('importChanges').hidden = !v.heading;
}

// S12.18: what was left out and which places have text only; the server text goes in with textContent only
function showImportReport(body) {
  clearImportReport();
  for (const [k, v] of [['importLeftOut', leftOutLines(body.leftOut)], ['importUnmapped', unmappedLines(body.unmapped)]]) {
    $(k + 'Heading').textContent = v.heading;
    $(k + 'Rows').replaceChildren(...v.lines.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $(k).hidden = !v.heading;
  }
}

// patientId: the Patient picked from the list (a file with several patients), else none
async function stageChosenFile(patientId) {
  $('importError').textContent = ''; $('importStatus').textContent = '';
  $('importProblems').replaceChildren(); $('importProblems').hidden = true;
  $('importChoose').hidden = true; $('importChooseRows').replaceChildren(); $('importChanges').hidden = true; $('importChangeRows').replaceChildren();
  clearImportReport();
  const file = $('importFile').files[0];
  if (!file) { $('importError').textContent = 'Choose a .json file first.'; return; }
  if (file.size > 10000000) { $('importError').textContent = 'The file is larger than 10 MB, the import limit.'; return; }   // S12.16: same number and words as src/import/limits.js
  let bundle;
  try { bundle = JSON.parse(await file.text()); } catch { $('importError').textContent = 'The file is not valid JSON.'; return; }
  const mine = importSession;
  $('importStage').disabled = true;
  const r = await api('/import/stage' + (patientId ? '?patient=' + encodeURIComponent(patientId) : ''), bundle);
  $('importStage').disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (mine !== importSession) return;
  if (r.status === 201) {
    const u = (r.body.unmapped || []).length;
    $('importStatus').textContent = `Staged batch ${r.body.batch.id}: ${r.body.batch.entryCount} item(s)` + (u ? `, ${u} place(s) with text only (not coded).` : '.') + ' Nothing is in the chart yet. Accept or reject each item below.';
    showImportChanges(r.body.changes);
    showImportReport(r.body);
    $('importFile').value = '';
    await loadBatches();
    await loadItems(r.body.batch.id);
  } else if (r.status === 409 && r.body.code === 'CHOOSE_PATIENT') {
    $('importStatus').textContent = 'Nothing was staged yet.';
    showImportChanges(r.body.changes);
    $('importChooseRows').replaceChildren(...choosePatientLines(r.body.choose).map((c) => {
      const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span');
      t.textContent = c.label + ' ';
      b.type = 'button'; b.className = 'btn-primary'; b.textContent = 'Import this patient';
      b.addEventListener('click', () => stageChosenFile(c.id));
      li.append(t, b);
      return li;
    }));
    $('importChoose').hidden = false;
  } else if (r.status === 400 && (r.body.code === 'INVALID' || r.body.code === 'NOTHING_TO_IMPORT')) {
    $('importError').textContent = 'The file was not staged: ' + r.body.error;
    $('importProblems').replaceChildren(...(r.body.problems || []).map((p) => { const li = document.createElement('li'); li.textContent = typeof p === 'string' ? p : (p.message || JSON.stringify(p)); return li; }));
    $('importProblems').hidden = false;
    showImportChanges(r.body.changes);
    showImportReport(r.body);
  } else if (r.status === 403) $('importError').textContent = 'Only a doctor can import.';
  else if (r.status === 0) $('importError').textContent = 'No answer from the server. Try again.';
  else $('importError').textContent = 'Not staged: ' + r.body.error;
}
$('importStage').addEventListener('click', () => stageChosenFile(null));

document.addEventListener('session', ({ detail: user }) => {
  clearImport();
  const allowed = !!user && user.role === 'doctor';
  $('tab-import').hidden = !allowed;
  if (allowed) loadBatches();
});
