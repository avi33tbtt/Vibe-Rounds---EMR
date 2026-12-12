'use strict';
// S14.02: content loader. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { installContent, loadInstalled, ContentError } = require('../src/context/content');

const sha = (s) => 'sha256:' + crypto.createHash('sha256').update(s).digest('hex');
const put = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };

function market() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-content-'));
  const from = path.join(root, 'market'), to = path.join(root, 'installed');
  const entry = (rel, body, extra) => { const text = JSON.stringify(body); put(from, rel, text); return { id: 'synthetic', version: '0.1.0', status: 'draft', path: rel, checksum: sha(text), ...extra }; };
  const element = entry('encyclopedia/encyclopedia-element/synthetic/0.1.0.json', { n: 1 }, { type: 'encyclopedia-element' });
  const relation = entry('encyclopedia/relation-set/synthetic/0.1.0.json', { n: 2 }, { type: 'relation-set' });
  const pack = entry('packs/synthetic/pack.json', { parts: { elements: [{ id: 'synthetic', version: '0.1.0', checksum: element.checksum }] } }, { kind: 'pack' });
  const index = (entries) => put(from, 'encyclopedia/index.json', JSON.stringify({ format: 'vibe-encyclopedia/1', entries }));
  const list = (entries) => put(from, 'install-list.json', JSON.stringify({ format: 'vibe-market-install-list/1', entries }));
  index([element, relation]);
  list([pack, { ...relation, kind: 'relation' }]);
  return { from, to, element, relation, pack, index, list };
}
const refused = (m, pattern) => {
  assert.throws(() => installContent(m.from, m.to), (e) => e instanceof ContentError && pattern.test(e.message));
  assert.ok(!fs.existsSync(m.to), 'nothing installed');
};

test('installs a pinned copy and reads it back', () => {
  const m = market();
  assert.strictEqual(installContent(m.from, m.to).entries.length, 3);
  fs.rmSync(m.from, { recursive: true });
  assert.deepStrictEqual(loadInstalled(m.to).map((e) => e.type), ['encyclopedia-element', 'relation-set', 'pack']);
});

test('a changed file is refused and nothing is installed', () => {
  for (const which of ['element', 'relation', 'pack']) {
    const m = market();
    fs.appendFileSync(path.join(m.from, m[which].path), ' ');
    refused(m, /checksum does not match/);
  }
});

test('a refused update keeps the earlier copy', () => {
  const m = market();
  installContent(m.from, m.to);
  fs.appendFileSync(path.join(m.from, m.element.path), ' ');
  assert.throws(() => installContent(m.from, m.to), ContentError);
  assert.strictEqual(loadInstalled(m.to).length, 3);
});

test('a changed installed copy is refused', () => {
  const m = market();
  installContent(m.from, m.to);
  fs.appendFileSync(path.join(m.to, m.element.path), ' ');
  assert.throws(() => loadInstalled(m.to), /checksum does not match/);
});

test('lists that disagree, a changed pack part, and unsafe paths are refused', () => {
  let m = market();
  m.list([{ ...m.relation, kind: 'relation', checksum: sha('other') }]);
  refused(m, /disagree/);
  m = market();
  m.index([m.relation]);
  refused(m, /missing or changed/);
  m = market();
  m.index([{ ...m.element, path: '../outside.json' }]);
  refused(m, /unsafe path/);
  m = market();
  fs.rmSync(path.join(m.from, m.element.path));
  fs.symlinkSync(__filename, path.join(m.from, m.element.path));
  refused(m, /outside the folder/);
});

test('a pack pathway that is not a trajectory is left alone', () => {
  const m = market();
  const pack = JSON.stringify({ parts: { pathways: [{ id: 'old', version: '0.1.0', checksum: sha('x') }] } });
  put(m.from, m.pack.path, pack);
  put(m.from, 'artefacts/old/0.1.0.json', '{}');
  m.list([{ ...m.pack, checksum: sha(pack) }, { id: 'old', version: '0.1.0', kind: 'pathway', path: 'artefacts/old/0.1.0.json', checksum: sha('{}') }]);
  assert.strictEqual(installContent(m.from, m.to).entries.length, 4);
});

test('a folder holding other files is not overwritten', () => {
  const m = market();
  put(m.to, 'keep.txt', 'mine');
  assert.throws(() => installContent(m.from, m.to), /not empty/);
  assert.ok(fs.existsSync(path.join(m.to, 'keep.txt')));
});
