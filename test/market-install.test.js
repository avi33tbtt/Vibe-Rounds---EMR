'use strict';
// S18.01: install and uninstall one Marketplace item. No database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { loadInstalled, ContentError } = require('../src/context/content');
const { offered, installOne, uninstallOne } = require('../src/context/market-install');

const sha = (s) => 'sha256:' + crypto.createHash('sha256').update(s).digest('hex');
const put = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };

function market() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-mi-')), from = path.join(root, 'market'), to = path.join(root, 'installed');
  const entry = (rel, id, body, extra) => { const text = JSON.stringify(body); put(from, rel, text); return { id, version: '0.1.0', status: 'draft', path: rel, checksum: sha(text), ...extra }; };
  const el = entry('encyclopedia/encyclopedia-element/e1/0.1.0.json', 'e1', { n: 1 }, { type: 'encyclopedia-element' });
  const e2 = entry('encyclopedia/encyclopedia-element/e2/0.1.0.json', 'e2', { n: 2 }, { type: 'encyclopedia-element' });
  const rel = entry('encyclopedia/relation-set/r1/0.1.0.json', 'r1', { n: 3 }, { type: 'relation-set' });
  const pack = entry('packs/p1/pack.json', 'p1', { parts: { elements: [{ id: 'e1', version: '0.1.0', checksum: el.checksum }] } }, { kind: 'pack' });
  put(from, 'encyclopedia/index.json', JSON.stringify({ format: 'vibe-encyclopedia/1', entries: [el, e2, rel] }));
  put(from, 'install-list.json', JSON.stringify({ format: 'vibe-market-install-list/1', entries: [pack, { ...rel, kind: 'relation' }] }));
  return { from, to, root };
}
const keys = (m) => offered(m.from, m.to).map((i) => i.key);
const KEY = { e1: 'encyclopedia-element|e1|0.1.0', e2: 'encyclopedia-element|e2|0.1.0', r1: 'relation-set|r1|0.1.0', p1: 'pack|p1|0.1.0' };
const who = { by: 'admin', at: '2026-12-14T10:00:00.000Z' };
const refused = (fn, pattern) => assert.throws(fn, (e) => e instanceof ContentError && pattern.test(e.message));

test('offered lists everything with what is installed, and an empty folder is fine', () => {
  const m = market();
  assert.deepStrictEqual(keys(m).sort(), Object.values(KEY).sort());
  assert.ok(offered(m.from, m.to).every((i) => i.installed === false && i.installedVersion === null && i.draft === true));
});

test('installs one item only, reads it back, and records who and when', () => {
  const m = market();
  assert.deepStrictEqual(installOne(m.from, m.to, KEY.e2, who), { status: 'installed', added: [KEY.e2], replaced: [] });
  assert.deepStrictEqual(loadInstalled(m.to).map((e) => e.id), ['e2']);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(m.to, 'installed.json'))).history, [{ op: 'install', key: KEY.e2, ...who }]);
  assert.strictEqual(offered(m.from, m.to).find((i) => i.key === KEY.e2).installed, true);
  assert.strictEqual(offered(m.from, m.to).find((i) => i.key === KEY.e1).installed, false);
});

test('a pack brings its parts; the same install again changes nothing', () => {
  const m = market();
  assert.deepStrictEqual(installOne(m.from, m.to, KEY.p1, who).added.sort(), [KEY.e1, KEY.p1].sort());
  assert.strictEqual(installOne(m.from, m.to, KEY.p1, who).status, 'unchanged');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(m.to, 'installed.json'))).history.length, 1, 'a no-op is not logged');
});

test('uninstall removes the item and its file; unknown and not-installed are refused', () => {
  const m = market();
  installOne(m.from, m.to, KEY.e1, who); installOne(m.from, m.to, KEY.e2, who);
  assert.deepStrictEqual(uninstallOne(m.to, KEY.e1, who), { status: 'uninstalled', key: KEY.e1 });
  assert.deepStrictEqual(loadInstalled(m.to).map((e) => e.id), ['e2']);
  assert.ok(!fs.existsSync(path.join(m.to, 'encyclopedia/encyclopedia-element/e1/0.1.0.json')));
  refused(() => uninstallOne(m.to, KEY.e1, who), /not installed/);
  refused(() => installOne(m.from, m.to, 'encyclopedia-element|nope|1', who), /not offered/);
  uninstallOne(m.to, KEY.e2, who);
  assert.deepStrictEqual(loadInstalled(m.to), [], 'the last item can go: an empty install is valid');
});

test('a part of an installed pack stays until the pack goes', () => {
  const m = market();
  installOne(m.from, m.to, KEY.p1, who);
  refused(() => uninstallOne(m.to, KEY.e1, who), /part of an installed pack \(pack\|p1\|0\.1\.0\)/);
  uninstallOne(m.to, KEY.p1, who);
  uninstallOne(m.to, KEY.e1, who);
  assert.deepStrictEqual(loadInstalled(m.to), []);
});

test('a newer version of an id replaces the older one', () => {
  const m = market();
  installOne(m.from, m.to, KEY.e1, who);
  const text = JSON.stringify({ n: 99 }), rel = 'encyclopedia/encyclopedia-element/e1/0.2.0.json';
  put(m.from, rel, text);
  const idx = JSON.parse(fs.readFileSync(path.join(m.from, 'encyclopedia/index.json')));
  idx.entries.push({ id: 'e1', version: '0.2.0', status: 'draft', path: rel, checksum: sha(text), type: 'encyclopedia-element' });
  put(m.from, 'encyclopedia/index.json', JSON.stringify(idx));
  assert.strictEqual(offered(m.from, m.to).find((i) => i.key === 'encyclopedia-element|e1|0.2.0').installedVersion, '0.1.0');
  const r = installOne(m.from, m.to, 'encyclopedia-element|e1|0.2.0', who);
  assert.deepStrictEqual([r.added, r.replaced], [['encyclopedia-element|e1|0.2.0'], [KEY.e1]]);
  assert.deepStrictEqual(loadInstalled(m.to).map((e) => e.version), ['0.2.0']);
});

test('a fault changes nothing: a changed Marketplace file, and an altered installed copy', () => {
  const m = market();
  installOne(m.from, m.to, KEY.e1, who);
  const before = fs.readFileSync(path.join(m.to, 'installed.json'), 'utf8');
  fs.appendFileSync(path.join(m.from, 'encyclopedia/encyclopedia-element/e2/0.1.0.json'), ' ');
  refused(() => installOne(m.from, m.to, KEY.e1, who), /checksum does not match/);
  assert.strictEqual(fs.readFileSync(path.join(m.to, 'installed.json'), 'utf8'), before);
  fs.appendFileSync(path.join(m.to, 'encyclopedia/encyclopedia-element/e1/0.1.0.json'), ' ');
  refused(() => uninstallOne(m.to, KEY.e1, who), /checksum does not match/);
  assert.ok(fs.existsSync(path.join(m.to, 'encyclopedia/encyclopedia-element/e1/0.1.0.json')), 'an altered folder is refused, not repaired or emptied');
});

test('a folder that holds something else is never overwritten', () => {
  const m = market();
  put(m.to, 'mine.txt', 'keep');
  refused(() => installOne(m.from, m.to, KEY.e1, who), /not empty/);
  assert.strictEqual(fs.readFileSync(path.join(m.to, 'mine.txt'), 'utf8'), 'keep');
});
