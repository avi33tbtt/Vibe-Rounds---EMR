'use strict';
// S12.17a: the outside-file converter (src/import/convert-bundle.js). Runs its selftest; no database needed.
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('convert-bundle selftest passes', () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'src', 'import', 'convert-bundle.js'), '--selftest'], { encoding: 'utf8' });
  assert.match(out, /selftest: ok/);
});
