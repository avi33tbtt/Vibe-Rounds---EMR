'use strict';
// S18.04: the wording of the Marketplace tab as plain data (no DOM, so test/market-view.test.js can run it). PROTOTYPE. Synthetic data only. Not for clinical use.
// Server text is only ever put on the page with textContent.
const MARKET_TYPE_ORDER = ['pack', 'pathway', 'encyclopedia-element', 'relation-set', 'trajectory-definition', 'element', 'form'];

const typeLabel = (t) => String(t || 'other').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) + 's';

// items: [{ key, type, id, version, status, draft, title, installed, installedVersion }] from GET /api/market/items
// -> [{ type, label, rows: [{ key, title, id, version, marks: [text], installed, canInstall, canUninstall }] }], types in a fixed order, then the rest A to Z.
function marketGroups(items) {
  const list = Array.isArray(items) ? items.filter((i) => i && typeof i.key === 'string' && typeof i.type === 'string') : [];
  const rank = (t) => { const n = MARKET_TYPE_ORDER.indexOf(t); return n < 0 ? MARKET_TYPE_ORDER.length : n; };
  const types = [...new Set(list.map((i) => i.type))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return types.map((type) => ({
    type, label: typeLabel(type),
    rows: list.filter((i) => i.type === type).sort((a, b) => String(a.title || a.id).localeCompare(String(b.title || b.id)) || String(a.version).localeCompare(String(b.version))).map((i) => {
      const newer = !i.installed && !!i.installedVersion;
      const marks = [];
      if (i.installed) marks.push('Installed');
      if (newer) marks.push(`Newer version (installed: ${i.installedVersion})`);
      if (i.draft) marks.push('Draft');
      if (i.unsupported) marks.push(`Not supported: ${i.unsupported}`);
      return { key: i.key, title: i.title || i.id, id: i.id, version: i.version, marks, installed: !!i.installed, canInstall: !i.installed && !i.unsupported, canUninstall: !!i.installed };
    }),
  }));
}

// -> one line saying what the cache holds
function marketStatusLine(body) {
  if (!body || body.status === 'not-synced') return 'The Marketplace has not been synced yet. Press Sync to read it.';
  const s = body.synced || {};
  const n = Array.isArray(body.items) ? body.items.length : 0;
  return `${n} item${n === 1 ? '' : 's'} offered${s.fetchedAt ? ', last synced ' + s.fetchedAt : ''}.${s.signature ? ' ' + s.signature.words : ''}`;
}

// -> the text for a finished sync
function syncLine(r) {
  if (!r) return '';
  return r.status === 'up-to-date' ? 'Already up to date.' : r.status === 'first' ? 'Synced for the first time.' : 'Synced: the Marketplace has changed since the last sync.';
}

// -> the question shown in the page before a change (no dialog)
function confirmText(op, row) {
  const what = `${row.title} (${row.type ? row.type + ' ' : ''}${row.version})`;
  return op === 'uninstall' ? `Uninstall ${what}? It stops being used by this EMR at once.` : `Install ${what}? It is used by this EMR at once.`;
}

// -> the text for a failed call: the server's words for a refusal, else a plain sentence
function refusalText(status, body) {
  const m = body && typeof body.error === 'string' && body.error ? body.error : '';
  if (status === 403) return 'Your role cannot manage the Marketplace.';
  if (status === 0) return m || 'The server could not be reached.';
  return m || `The request failed (${status}).`;
}

if (typeof module !== 'undefined') module.exports = { marketGroups, marketStatusLine, syncLine, confirmText, refusalText, MARKET_TYPE_ORDER };
