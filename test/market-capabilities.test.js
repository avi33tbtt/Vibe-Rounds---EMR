'use strict';
// S28.02 (W100): a package that needs what the EMR lacks cannot be installed. No database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { installContent, loadInstalled } = require('../src/context/content');
const { offered, installOne } = require('../src/context/market-install');
const { marketGroups } = require('../public/market-view');

const sha = (s) => 'sha256:' + crypto.createHash('sha256').update(s).digest('hex');
const put = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };

function market() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-cap-')), from = path.join(root, 'market'), to = path.join(root, 'installed');
  const entry = (type, id, body, extra) => { const rel = `encyclopedia/${type}/${id}/0.1.0.json`, text = JSON.stringify(body); put(from, rel, text); return { type, id, version: '0.1.0', status: 'draft', path: rel, checksum: sha(text), ...extra }; };
  put(from, 'encyclopedia/index.json', JSON.stringify({ format: 'vibe-encyclopedia/1', entries: [
    entry('encyclopedia-element', 'plain', { n: 1 }),
    entry('encyclopedia-element', 'entry-needs', { n: 2 }, { runtime: { requires: ['rule-eval'] } }),
    entry('encyclopedia-element', 'file-needs', { runtime: { requires: ['agent-exec'] } }),
    entry('clinical-rule', 'rule', { runtime: { requires: [] } }),
  ] }));
  put(from, 'install-list.json', JSON.stringify({ format: 'vibe-market-install-list/1', entries: [] }));
  return { from, to };
}
const demo = { by: 'admin', policy: { mode: 'demo', minLevel: 'reviewed' } };

test('what needs a missing capability is refused in words, even in demo mode, and nothing is written', () => {
  const m = market();
  for (const [key, words] of [['encyclopedia-element|entry-needs|0.1.0', /rule-eval/], ['encyclopedia-element|file-needs|0.1.0', /agent-exec/], ['clinical-rule|rule|0.1.0', /rule-eval/]]) {
    assert.throws(() => installOne(m.from, m.to, key, demo), words);
  }
  assert.strictEqual(fs.existsSync(m.to), false);
  assert.strictEqual(installOne(m.from, m.to, 'encyclopedia-element|plain|0.1.0', demo).status, 'installed');
});

test('the tab marks it, with the reason and no Install button', () => {
  const m = market();
  const rows = marketGroups(offered(m.from, m.to)).flatMap((g) => g.rows);
  assert.deepStrictEqual(rows.filter((r) => r.canInstall).map((r) => r.id), ['plain']);
  assert.match(rows.find((r) => r.id === 'rule').marks.join(' '), /Not supported: rule needs rule-eval/);
});

test('the command-line install leaves them out', () => {
  const m = market();
  installContent(m.from, m.to);
  assert.deepStrictEqual(loadInstalled(m.to).map((e) => e.id), ['plain']);
});
