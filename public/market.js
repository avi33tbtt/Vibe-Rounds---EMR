'use strict';
// S18.04: Marketplace tab (admin only; the server enforces it, hiding the tab is only tidiness). $, api, show come from app.js; selectTab from coding.js.
// marketGroups etc. come from market-view.js. Server text goes in with textContent only. PROTOTYPE. Synthetic data only. Not for clinical use.
const MARKET_ROLES = ['admin'];
let marketSession = 0, marketBusy = false, marketAsk = null;   // marketAsk: { op, row } waiting for the in-page yes

function clearMarket() {
  marketSession++; marketBusy = false; marketAsk = null;
  for (const id of ['marketStatus', 'marketError', 'marketAskText']) $(id).textContent = '';
  $('marketAsk').hidden = true; $('marketGroups').replaceChildren(); $('marketSync').disabled = false;
}

function marketSetBusy(on) {
  marketBusy = on;
  for (const b of $('panel-market').querySelectorAll('button')) b.disabled = on;
}

// A change of what is installed, or a sync. A failure is shown in words and never drawn as an empty list.
async function marketCall(path, body, done) {
  const mine = marketSession;
  marketSetBusy(true); $('marketError').textContent = '';
  const r = await api(path, body);
  if (mine !== marketSession) return;
  marketSetBusy(false);
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) $('marketError').textContent = refusalText(r.status, r.body);
  else done(r.body);
  loadMarket(r.status === 200);
}

function marketRow(row, type) {
  const tr = document.createElement('tr');
  const name = tr.insertCell(); name.textContent = row.title;
  tr.insertCell().textContent = row.version;
  tr.insertCell().textContent = row.marks.length ? row.marks.join('; ') : 'Not installed';
  const act = tr.insertCell();
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = row.canUninstall ? 'Uninstall' : 'Install';
  b.setAttribute('aria-label', `${b.textContent} ${row.title} ${row.version}`);
  b.addEventListener('click', () => {
    marketAsk = { op: row.canUninstall ? 'uninstall' : 'install', row: { ...row, type } };
    $('marketAskText').textContent = confirmText(marketAsk.op, marketAsk.row);
    $('marketAsk').hidden = false; $('marketYes').focus();
  });
  if (row.canInstall || row.canUninstall) act.append(b);
  return tr;
}

async function loadMarket(keepMessage) {
  const mine = ++marketSession;
  if (!keepMessage) $('marketStatus').textContent = 'Reading the Marketplace...';
  const r = await api('/market/items');
  if (mine !== marketSession) return;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (r.status !== 200) {
    $('marketGroups').replaceChildren();
    $('marketStatus').textContent = 'Marketplace not loaded: ' + refusalText(r.status, r.body);
    return;
  }
  if (!keepMessage || !$('marketStatus').textContent) $('marketStatus').textContent = marketStatusLine(r.body);
  else $('marketStatus').textContent += ' ' + marketStatusLine(r.body);
  $('marketGroups').replaceChildren(...marketGroups(r.body.items).map((g) => {
    const sec = document.createElement('section');
    const h = document.createElement('h3'); h.textContent = `${g.label} (${g.rows.length})`;
    const wrap = document.createElement('div'); wrap.className = 'scroll';
    const t = document.createElement('table');
    const head = t.createTHead().insertRow();
    for (const x of ['Name', 'Version', 'State']) { const th = document.createElement('th'); th.textContent = x; head.append(th); }
    const th = document.createElement('th'); const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = 'Action'; th.append(sr); head.append(th);
    const body = t.createTBody(); for (const row of g.rows) body.append(marketRow(row, g.type));
    wrap.append(t); sec.append(h, wrap); return sec;
  }));
}

$('marketSync').addEventListener('click', () => {
  $('marketStatus').textContent = 'Syncing...';
  marketCall('/market/sync', {}, (b) => { $('marketStatus').textContent = syncLine(b); });
});
$('marketYes').addEventListener('click', () => {
  const a = marketAsk; if (!a || marketBusy) return;
  marketAsk = null; $('marketAsk').hidden = true;
  marketCall('/market/' + a.op, { key: a.row.key }, (b) => {
    $('marketStatus').textContent = b.status === 'unchanged' ? 'Nothing to change: it is already installed.' : `${a.row.title} ${b.status === 'uninstalled' ? 'uninstalled' : 'installed'}.`;
  });
});
$('marketNo').addEventListener('click', () => { marketAsk = null; $('marketAsk').hidden = true; });

document.addEventListener('session', ({ detail: user }) => {
  clearMarket();
  const allowed = !!user && MARKET_ROLES.includes(user.role);
  $('tab-market').hidden = !allowed;
  if (allowed) loadMarket();
});
