'use strict';
// S2.06a: the RF2 loader reads a tiny SYNTHETIC release (written to a temp folder, never a real one).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadRf2 } = require('../src/terminology/rf2');
const rules = require('../contracts/coding-rules.json');

const SN = rules.systems.snomed.uri, FSN = '900000000000003001', SYN = '900000000000013009';
const CH = 'id\teffectiveTime\tactive\tmoduleId\tdefinitionStatusId\n', DH = 'id\teffectiveTime\tactive\tmoduleId\tconceptId\tlanguageCode\ttypeId\tterm\tcaseSignificanceId\n';
const cRow = (id, active) => `${id}\t20990101\t${active}\t0\t0\n`;
const dRow = (n, active, cid, type, term) => `${n}\t20990101\t${active}\t0\t${cid}\ten\t${type}\t${term}\t0\n`;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'emr-rf2-'));
function release(dir, { concepts, descs, kind = 'Snapshot', date = '20990101', nl = '\n' }) {
  const t = path.join(dir, 'SnomedCT_Synthetic', kind, 'Terminology'); fs.mkdirSync(t, { recursive: true });
  fs.writeFileSync(path.join(t, `sct2_Concept_${kind}_INT_${date}.txt`), (CH + concepts).replace(/\n/g, nl));
  fs.writeFileSync(path.join(t, `sct2_Description_${kind}-en_INT_${date}.txt`), (DH + descs).replace(/\n/g, nl));
}
const rejects = (p, code) => assert.rejects(p, e => e.name === 'TerminologyError' && e.code === code);

test('a synthetic Snapshot loads: active concepts only, display, synonyms, version, status', async () => {
  const d = tmp();
  try {
    release(d, {
      concepts: cRow(1000001, 1) + cRow(1000002, 0) + cRow(1000003, 1) + cRow(1000004, 1),
      descs: dRow(1, 1, 1000001, FSN, 'Synthetic widget (finding)') + dRow(2, 1, 1000001, SYN, 'Synthetic widget') + dRow(3, 1, 1000001, SYN, 'Widget thing') +
        dRow(4, 1, 1000002, SYN, 'Inactive concept') + dRow(5, 0, 1000003, SYN, 'Inactive description') + dRow(6, 1, 1000004, FSN, 'Only an FSN (disorder)'),
    });
    const cat = await loadRf2(d);
    assert.strictEqual(cat.size, 2);
    assert.deepStrictEqual(cat.lookup(SN, '1000001'), { system: SN, code: '1000001', display: 'Synthetic widget', version: 'rf2-20990101', status: 'verified' });
    assert.strictEqual(cat.lookup(SN, '1000002'), null, 'inactive concept');
    assert.strictEqual(cat.lookup(SN, '1000003'), null, 'only an inactive description');
    assert.strictEqual(cat.lookup(SN, '1000004').display, 'Only an FSN', 'FSN without its semantic tag');
    assert.strictEqual(cat.search('widget thing')[0].code, '1000001', 'second synonym');
    assert.strictEqual(cat.search('widget finding')[0].code, '1000001', 'FSN is a search term');
    assert.strictEqual(cat.label, 'snomed-rf2:rf2-20990101');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('Windows line endings and several description files load', async () => {
  const d = tmp();
  try {
    release(d, { concepts: cRow(7, 1) + cRow(8, 1), descs: dRow(1, 1, 7, SYN, 'Seven'), nl: '\r\n' });
    const t = path.join(d, 'SnomedCT_Synthetic', 'Snapshot', 'Terminology');
    fs.writeFileSync(path.join(t, 'sct2_Description_Snapshot-fr_INT_20990101.txt'), DH + dRow(2, 1, 8, SYN, 'Huit'));
    const cat = await loadRf2(d);
    assert.strictEqual(cat.lookup(SN, '7').display, 'Seven');
    assert.strictEqual(cat.lookup(SN, '8').display, 'Huit');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('clear errors: no path, missing folder, no files, Delta or Full only, nothing active', async () => {
  await rejects(loadRf2(), 'rf2-path-missing');
  await rejects(loadRf2('/no/such/folder'), 'rf2-path-missing');
  assert.rejects(loadRf2('/no/such/folder'), /licensed/);
  const d = tmp();
  try {
    await rejects(loadRf2(d), 'rf2-files-missing');
    release(d, { concepts: cRow(1, 1), descs: dRow(1, 1, 1, SYN, 'x'), kind: 'Full' });
    await assert.rejects(loadRf2(d), e => e.code === 'rf2-files-missing' && /Snapshot/.test(e.message));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const e = tmp();
  try {
    release(e, { concepts: cRow(1, 0), descs: dRow(1, 1, 1, SYN, 'x') });
    await rejects(loadRf2(e), 'rf2-empty');
  } finally { fs.rmSync(e, { recursive: true, force: true }); }
});

test('the newest release in a folder is used, and no real release is committed', async () => {
  const d = tmp();
  try {
    release(d, { concepts: cRow(5, 1), descs: dRow(1, 1, 5, SYN, 'Old name'), date: '20980101' });
    const t = path.join(d, 'SnomedCT_Synthetic', 'Snapshot', 'Terminology');
    fs.writeFileSync(path.join(t, 'sct2_Concept_Snapshot_INT_20990601.txt'), CH + cRow(5, 1));
    fs.writeFileSync(path.join(t, 'sct2_Description_Snapshot-en_INT_20990601.txt'), DH + dRow(1, 1, 5, SYN, 'New name'));
    const cat = await loadRf2(d);
    assert.strictEqual(cat.label, 'snomed-rf2:rf2-20990601');
    assert.strictEqual(cat.lookup(SN, '5').display, 'New name');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const ignore = fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8');
  assert.match(ignore, /^terminology\/licensed\/$/m);
});
