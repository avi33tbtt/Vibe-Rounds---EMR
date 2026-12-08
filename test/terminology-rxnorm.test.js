'use strict';
// S2.06c: the RxNorm loader reads a tiny SYNTHETIC RXNCONSO.RRF (written to a temp folder, never a real release).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadRxnorm } = require('../src/terminology/rxnorm');
const rules = require('../contracts/coding-rules.json');

const RX = rules.systems.rxnorm.uri;
// RXCUI|LAT|TS|LUI|STT|SUI|ISPREF|RXAUI|SAUI|SCUI|SDUI|SAB|TTY|CODE|STR|SRL|SUPPRESS|CVF|
const row = (cui, tty, str, { sab = 'RXNORM', lat = 'ENG', sup = 'N' } = {}) => `${cui}|${lat}|P|L1|PF|S1|Y|A${cui}||${cui}||${sab}|${tty}|${cui}|${str}|0|${sup}||`;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'emr-rxn-'));
const rejects = (p, code) => assert.rejects(p, e => e.name === 'TerminologyError' && e.code === code);
const write = (dir, lines, sub = 'RxNorm_full_01012099/rrf', nl = '\n') => {
  const d = path.join(dir, sub); fs.mkdirSync(d, { recursive: true });
  const f = path.join(d, 'RXNCONSO.RRF'); fs.writeFileSync(f, lines.join(nl) + nl); return f;
};

test('a synthetic RXNCONSO.RRF loads: RXNORM, English, not suppressed, ingredient and drug types, version, status', async () => {
  const d = tmp();
  try {
    write(d, [
      row(990001, 'IN', 'Synthetic ingredient'),
      row(990002, 'SCD', 'Synthetic ingredient 500 MG Oral Tablet'),
      row(990003, 'SBD', 'Synthetic ingredient 500 MG Oral Tablet [Brandex]'),
      row(990004, 'IN', 'Suppressed one', { sup: 'O' }),
      row(990005, 'IN', 'Other vocabulary', { sab: 'SNOMEDCT_US' }),
      row(990006, 'IN', 'Not english', { lat: 'SPA' }),
      row(990007, 'BN', 'Brandex'),
      row(990008, 'PIN', 'Precise synthetic ingredient'),
      row(990009, 'GPCK', 'Synthetic pack'),
    ]);
    const cat = await loadRxnorm(d);
    assert.strictEqual(cat.size, 5);
    assert.deepStrictEqual(cat.lookup(RX, '990001'), { system: RX, code: '990001', display: 'Synthetic ingredient', version: 'rxnorm-01012099', status: 'verified' });
    for (const c of ['990004', '990005', '990006', '990007']) assert.strictEqual(cat.lookup(RX, c), null, c);
    assert.ok(cat.lookup(RX, '990002') && cat.lookup(RX, '990003') && cat.lookup(RX, '990008') && cat.lookup(RX, '990009'));
    assert.strictEqual(cat.search('synthetic ingredient 500')[0].code !== undefined, true);
    assert.strictEqual(cat.lookup('http://www.nlm.nih.gov/research/umls/rxnorm|990001').code, '990001');
    assert.strictEqual(cat.label, 'rxnorm:rxnorm-01012099');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('one entry per RXCUI: best term type is the display, the other strings are searchable', async () => {
  const d = tmp();
  try {
    const f = write(d, [row(990010, 'MIN', 'Alpha / Beta'), row(990010, 'SCD', 'Alpha 5 MG / Beta 10 MG Oral Tablet'), row(990010, 'SCD', 'Alpha 5 MG / Beta 10 MG Oral Tablet'), row(990010, 'IN', 'Alpha Beta combined')], 'x', '\r\n');
    const cat = await loadRxnorm(f, { version: 'rxnorm-test' });
    assert.strictEqual(cat.size, 1);
    assert.strictEqual(cat.lookup(RX, '990010').display, 'Alpha 5 MG / Beta 10 MG Oral Tablet');
    assert.strictEqual(cat.lookup(RX, '990010').version, 'rxnorm-test');
    assert.strictEqual(cat.search('alpha beta combined')[0].code, '990010');
    assert.strictEqual(cat.search('alpha / beta')[0].code, '990010');
    assert.strictEqual((await loadRxnorm(f)).lookup(RX, '990010').version, 'rxnorm-unknown');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('clear errors: no path, missing path, no file, not an RRF, nothing usable', async () => {
  await rejects(loadRxnorm(), 'rxnorm-path-missing');
  await rejects(loadRxnorm('/no/such/path'), 'rxnorm-path-missing');
  assert.rejects(loadRxnorm('/no/such/path'), /RxNorm/);
  const d = tmp();
  try {
    await rejects(loadRxnorm(d), 'rxnorm-files-missing');
    await rejects(loadRxnorm(write(d, ['a|b|c'], 'a')), 'rxnorm-bad-file');
    await rejects(loadRxnorm(write(d, [row(1, 'IN', 'x', { sup: 'Y' }), row(2, 'BN', 'y')], 'b')), 'rxnorm-empty');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('RXNCONSO.RRF is found inside a release folder, and no real release is committed', async () => {
  const d = tmp();
  try {
    write(d, [row(990020, 'IN', 'Deep ingredient')], 'RxNorm_full_prescribe_02022099/rrf/deeper');
    const cat = await loadRxnorm(d);
    assert.strictEqual(cat.lookup(RX, '990020').display, 'Deep ingredient');
    assert.strictEqual(cat.lookup(RX, '990020').version, 'rxnorm-02022099');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  assert.match(fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8'), /^terminology\/licensed\/$/m);
});
