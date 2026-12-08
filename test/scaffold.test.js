'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('scaffold files exist', () => {
  for (const f of ['README.md', 'DECISIONS.md', 'NOTICE.md', '.gitignore', 'package.json', '.github/workflows/ci.yml']) {
    assert.ok(fs.existsSync(path.join(root, f)), f + ' is missing');
  }
});

test('.gitignore keeps secrets and licensed terminology out', () => {
  const lines = read('.gitignore').split(/\r?\n/);
  for (const l of ['.env', 'terminology/licensed/', 'node_modules/']) {
    assert.ok(lines.includes(l), l + ' not ignored');
  }
});

test('package.json: Node 22 and npm test runs node --test', () => {
  const p = JSON.parse(read('package.json'));
  assert.match(p.engines.node, /22/);
  assert.match(p.scripts.test, /node --test/);
});

test('prototype banner is in the README, DECISIONS and NOTICE', () => {
  for (const f of ['README.md', 'DECISIONS.md', 'NOTICE.md']) {
    assert.match(read(f), /PROTOTYPE\. Synthetic data only\. Not for clinical use/, f);
  }
});

test('DECISIONS.md lists E-01 to E-10 once each', () => {
  const t = read('DECISIONS.md');
  for (let i = 1; i <= 10; i++) {
    const id = 'E-' + String(i).padStart(2, '0');
    assert.strictEqual(t.split('| ' + id + ' |').length - 1, 1, id);
  }
});

test('CI runs npm test on Node 22', () => {
  // The workflow waits in program/pending/ until it can be placed at .github/workflows/ci.yml
  const live = path.join(root, '.github/workflows/ci.yml');
  const y = fs.existsSync(live) ? read('.github/workflows/ci.yml') : read('.github/workflows/ci.yml');
  assert.match(y, /node-version:\s*22/);
  assert.match(y, /npm test/);
});
