'use strict';
// S18.04: the wording of the Marketplace tab (public/market-view.js) and its page wiring. Synthetic data only. No browser or database needed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { marketGroups, marketStatusLine, syncLine, confirmText, refusalText } = require('../public/market-view.js');

const item = (o) => ({ key: `${o.type}|${o.id}|${o.version}`, status: 'published', draft: false, title: o.id, installed: false, installedVersion: null, ...o });

test('items are grouped by type in a fixed order, with installed, draft and newer-version marks', () => {
  const g = marketGroups([
    item({ type: 'form', id: 'f1', version: '1.0.0' }),
    item({ type: 'pathway', id: 'p1', version: '1.0.0', installed: true, installedVersion: '1.0.0' }),
    item({ type: 'pathway', id: 'p2', version: '2.0.0', installedVersion: '1.0.0' }),
    item({ type: 'pack', id: 'k1', version: '1.0.0', draft: true, status: 'draft' }),
    null, { key: 1 },
  ]);
  assert.deepStrictEqual(g.map((x) => x.type), ['pack', 'pathway', 'form']);
  assert.strictEqual(g[1].label, 'Pathways');
  assert.deepStrictEqual(g[0].rows[0].marks, ['Draft']);
  assert.deepStrictEqual(g[1].rows[0], { key: 'pathway|p1|1.0.0', title: 'p1', id: 'p1', version: '1.0.0', marks: ['Installed'], installed: true, canInstall: false, canUninstall: true });
  assert.deepStrictEqual(g[1].rows[1].marks, ['Newer version (installed: 1.0.0)']);
  assert.strictEqual(g[1].rows[1].canInstall, true);
  assert.deepStrictEqual(marketGroups(undefined), []);
  assert.deepStrictEqual(marketGroups([item({ type: 'relation-set', id: 'r', version: '1' }), item({ type: 'encyclopedia-element', id: 'e', version: '1' })]).map((x) => x.label), ['Encyclopedia elements', 'Relation sets']);
});

test('status, sync and confirmation texts', () => {
  assert.match(marketStatusLine({ status: 'not-synced', items: [] }), /not been synced/);
  assert.strictEqual(marketStatusLine({ status: 'ok', synced: { fetchedAt: '2026-12-14T00:00:00Z' }, items: [1] }), '1 item offered, last synced 2026-12-14T00:00:00Z.');
  assert.strictEqual(syncLine({ status: 'up-to-date' }), 'Already up to date.');
  assert.match(syncLine({ status: 'first' }), /first time/);
  assert.match(confirmText('uninstall', { title: 'Chest pain', type: 'pathway', version: '1.0.0' }), /^Uninstall Chest pain \(pathway 1\.0\.0\)\?/);
  assert.match(confirmText('install', { title: 'X', version: '2' }), /^Install X \(2\)\?/);
});

test('a refusal is shown in the server words; a 403 and a lost server get plain sentences', () => {
  assert.strictEqual(refusalText(409, { error: 'not offered by the Marketplace: a|b|c' }), 'not offered by the Marketplace: a|b|c');
  assert.strictEqual(refusalText(403, { error: 'x' }), 'Your role cannot manage the Marketplace.');
  assert.strictEqual(refusalText(0, { error: 'The server could not be reached.' }), 'The server could not be reached.');
  assert.strictEqual(refusalText(500, {}), 'The request failed (500).');
});

test('the page has the tab, the panel and the in-page question, and loads the view script first', () => {
  const root = path.join(__dirname, '..', 'public');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const id of ['tab-market', 'panel-market', 'marketSync', 'marketStatus', 'marketAsk', 'marketAskText', 'marketYes', 'marketNo', 'marketError', 'marketGroups']) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(html.indexOf('/market-view.js') > 0 && html.indexOf('/market-view.js') < html.indexOf('/market.js'));
  const js = fs.readFileSync(path.join(root, 'market.js'), 'utf8');
  assert.ok(!/\b(confirm|alert|prompt)\(/.test(js), 'no browser dialogs');
  assert.ok(!js.includes('innerHTML'), 'server text only by textContent');
});
