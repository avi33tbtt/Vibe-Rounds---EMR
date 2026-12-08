'use strict';
// S2.06b: the LOINC loader reads a tiny SYNTHETIC Loinc.csv (written to a temp folder, never a real release).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadLoinc, parseCsv } = require('../src/terminology/loinc');
const rules = require('../contracts/coding-rules.json');

const LN = rules.systems.loinc.uri;
const HEAD = 'LOINC_NUM,COMPONENT,PROPERTY,LONG_COMMON_NAME,SHORTNAME,STATUS\n';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'emr-loinc-'));
const rejects = (p, code) => assert.rejects(p, e => e.name === 'TerminologyError' && e.code === code);
const write = (dir, body, head = HEAD, nl = '\n', sub = 'Loinc_2.99/LoincTable') => {
  const d = path.join(dir, sub); fs.mkdirSync(d, { recursive: true });
  const f = path.join(d, 'Loinc.csv'); fs.writeFileSync(f, (head + body).replace(/\n/g, nl)); return f;
};

test('a synthetic Loinc.csv loads: active codes, display, synonyms, version, status', async () => {
  const d = tmp();
  try {
    write(d, [
      '"99001-1","Synthetic glucose","MCnc","Synthetic glucose [Mass/volume] in Blood","Syn Gluc Bld","ACTIVE"',
      '"99002-9","Old thing","MCnc","Old thing [Mass/volume]","Old","DEPRECATED"',
      '"99003-7","Careful thing","Prthr","Careful thing","Care","DISCOURAGED"',
      '"99004-5","Trial thing","Prthr","Trial thing [Presence]","Trial","TRIAL"',
    ].join('\n') + '\n');
    const cat = await loadLoinc(d);
    assert.strictEqual(cat.size, 2, 'ACTIVE and TRIAL kept; DEPRECATED and DISCOURAGED skipped');
    assert.deepStrictEqual(cat.lookup(LN, '99001-1'), { system: LN, code: '99001-1', display: 'Synthetic glucose [Mass/volume] in Blood', version: 'loinc-2.99', status: 'verified' });
    assert.strictEqual(cat.lookup(LN, '99002-9'), null, 'deprecated');
    assert.strictEqual(cat.lookup(LN, '99003-7'), null, 'discouraged');
    assert.strictEqual(cat.search('syn gluc bld')[0].code, '99001-1', 'SHORTNAME is searchable');
    assert.strictEqual(cat.search('synthetic glucose')[0].code, '99001-1', 'COMPONENT / long name is searchable');
    assert.strictEqual(cat.lookup('http://loinc.org|99001-1').code, '99001-1', 'system|code form');
    assert.strictEqual(cat.label, 'loinc:loinc-2.99');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('CSV details: quoted commas, doubled quotes, newline inside quotes, CRLF, BOM, columns in any order', async () => {
  assert.deepStrictEqual([...parseCsv('a,"b,c","d ""q"" e","f\ng"\r\nx,y,z,w\r\n')], [['a', 'b,c', 'd "q" e', 'f\ng'], ['x', 'y', 'z', 'w']]);
  const d = tmp();
  try {
    const f = write(d, '"STATUS-first","ACTIVE","Name, with comma and ""quote""","Short"\r\n', 'LOINC_NUM,STATUS,LONG_COMMON_NAME,SHORTNAME\r\n'.replace('LOINC_NUM,STATUS', 'LOINC_NUM,STATUS'), '\n');
    fs.writeFileSync(f, '\uFEFF' + 'STATUS,LOINC_NUM,SHORTNAME,LONG_COMMON_NAME\r\nACTIVE,99010-0,Short,"Name, with comma and ""quote"""\r\n');
    const cat = await loadLoinc(f);
    assert.strictEqual(cat.lookup(LN, '99010-0').display, 'Name, with comma and "quote"');
    assert.strictEqual(cat.search('short')[0].code, '99010-0');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('display falls back to SHORTNAME then COMPONENT; version can be passed in', async () => {
  const d = tmp();
  try {
    const f = write(d, '99020-9,Comp only,,,,ACTIVE\n99021-7,Comp,,,Short only,ACTIVE\n99022-5,,,,,ACTIVE\n', HEAD, '\n', 'x');
    const cat = await loadLoinc(f, { version: 'loinc-test' });
    assert.strictEqual(cat.lookup(LN, '99020-9').display, 'Comp only');
    assert.strictEqual(cat.lookup(LN, '99021-7').display, 'Short only');
    assert.strictEqual(cat.lookup(LN, '99022-5'), null, 'no name at all: skipped');
    assert.strictEqual(cat.lookup(LN, '99020-9').version, 'loinc-test');
    assert.strictEqual((await loadLoinc(f)).lookup(LN, '99020-9').version, 'loinc-unknown');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('clear errors: no path, missing path, no file, missing columns, nothing usable, unclosed quote', async () => {
  await rejects(loadLoinc(), 'loinc-path-missing');
  await rejects(loadLoinc('/no/such/path'), 'loinc-path-missing');
  assert.rejects(loadLoinc('/no/such/path'), /licensed/);
  const d = tmp();
  try {
    await rejects(loadLoinc(d), 'loinc-files-missing');
    await rejects(loadLoinc(write(d, 'a,b\n', 'FOO,BAR\n', '\n', 'a')), 'loinc-columns-missing');
    await rejects(loadLoinc(write(d, '1-1,Old,,,,DEPRECATED\n', HEAD, '\n', 'b')), 'loinc-empty');
    await rejects(loadLoinc(write(d, '1-1,"oops,,,,ACTIVE\n', HEAD, '\n', 'c')), 'loinc-bad-csv');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('a Loinc.csv is found inside a release folder, and no real release is committed', async () => {
  const d = tmp();
  try {
    write(d, '99030-8,Deep,,Deep name,Deep,ACTIVE\n', HEAD, '\n', 'LoincTableCore/deeper');
    assert.strictEqual((await loadLoinc(d)).lookup(LN, '99030-8').display, 'Deep name');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  assert.match(fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8'), /^terminology\/licensed\/$/m);
});
