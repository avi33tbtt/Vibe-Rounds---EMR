'use strict';
// S2.06d: a loaded terminology release kept in PostgreSQL (schema terminology) finds the same codes as the in-memory catalog.
// Three SYNTHETIC releases are written to a temp folder and loaded with the three loaders. Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { migrate } = require('../src/db/migrate');
const { makeCatalog } = require('../src/terminology/index');
const { loadRf2 } = require('../src/terminology/rf2');
const { loadLoinc } = require('../src/terminology/loinc');
const { loadRxnorm } = require('../src/terminology/rxnorm');
const S = require('../src/terminology/store');
const rules = require('../contracts/coding-rules.json');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const SN = rules.systems.snomed.uri, LN = rules.systems.loinc.uri, RX = rules.systems.rxnorm.uri;
const FSN = '900000000000003001', SYN = '900000000000013009';
let admin, c, dbName, dir, snomed, loinc, rxnorm;
const urlFor = (name) => { const u = new URL(ADMIN); u.pathname = '/' + name; return u.toString(); };
const mk = (...p) => { const d = path.join(dir, ...p); fs.mkdirSync(d, { recursive: true }); return d; };

function writeRf2(root, date, names) {
  const t = mk(root, 'Snapshot', 'Terminology');
  const ids = Object.keys(names);
  fs.writeFileSync(path.join(t, `sct2_Concept_Snapshot_INT_${date}.txt`),
    'id\teffectiveTime\tactive\tmoduleId\tdefinitionStatusId\n' + ids.map(i => `${i}\t${date}\t1\t0\t0\n`).join(''));
  let n = 0;
  fs.writeFileSync(path.join(t, `sct2_Description_Snapshot-en_INT_${date}.txt`),
    'id\teffectiveTime\tactive\tmoduleId\tconceptId\tlanguageCode\ttypeId\tterm\tcaseSignificanceId\n' +
    ids.map(i => `${++n}\t${date}\t1\t0\t${i}\ten\t${SYN}\t${names[i]}\t0\n`).join(''));
  return path.join(dir, root);
}
const cui = (id, tty, str) => `${id}|ENG|P|L1|PF|S1|Y|A${id}||${id}||RXNORM|${tty}|${id}|${str}|0|N||`;

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-termstore-'));
  const names = { 1000001: 'Synthetic widget', 1000002: 'Widget thing', 1000003: 'Diabetes mellitus type 2', 1000004: 'Hypertension', 1000005: 'Widget' };
  snomed = await loadRf2(writeRf2('snomed', '20990101', names));
  const lf = path.join(mk('Loinc_2.99', 'LoincTable'), 'Loinc.csv');
  fs.writeFileSync(lf, 'LOINC_NUM,COMPONENT,LONG_COMMON_NAME,SHORTNAME,STATUS\n' + [
    '99001-1,Synthetic glucose,"Synthetic glucose [Mass/volume] in Blood",Syn Gluc Bld,ACTIVE',
    '99004-5,Synthetic widget count,Widget count [#/volume],Wid Cnt,ACTIVE',
    '99002-9,Old,Old thing,Old,DEPRECATED'].join('\n') + '\n');
  loinc = await loadLoinc(path.join(dir, 'Loinc_2.99'));
  const rf = path.join(mk('RxNorm_full_01012099', 'rrf'), 'RXNCONSO.RRF');
  fs.writeFileSync(rf, [cui(990001, 'IN', 'Synthetic ingredient'), cui(990002, 'SCD', 'Synthetic ingredient 500 MG Oral Tablet'),
    cui(990003, 'SBD', 'Synthetic ingredient 500 MG Oral Tablet [Brandex]'), cui(990004, 'IN', 'Widget ingredient')].join('\n') + '\n');
  rxnorm = await loadRxnorm(path.join(dir, 'RxNorm_full_01012099'));
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c);
});
test.after(async () => {
  fs.rmSync(dir, { recursive: true, force: true });
  if (skip) return;
  await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end();
});

test('loaded releases are stored and listed; saving again replaces, it does not add', { skip }, async () => {
  for (const cat of [snomed, loinc, rxnorm]) await S.saveRelease(c, cat);
  const rel = await S.releases(c);
  assert.deepStrictEqual(rel.map(r => [r.system, r.release, r.count]).sort(), [[SN, 'rf2-20990101', 5], [LN, 'loinc-2.99', 2], [RX, 'rxnorm-01012099', 4]].sort());
  const again = await S.saveRelease(c, snomed);
  assert.deepStrictEqual(again, [{ system: SN, release: 'rf2-20990101', count: 5 }]);
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM terminology.concept WHERE system = $1", [SN])).rows[0].n, 5);
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM terminology.concept')).rows[0].n, 11);
});

test('the database finds the same codes, in the same order, as the in-memory catalogs', { skip }, async () => {
  const queries = ['synthetic widget', 'widget', 'widget thing', 'glucose', 'syn gluc', 'gluc bld', 'ingredient 500', 'ingredient', 'diabetes', 'diab mell', 'type 2', 'hypertension', 'brandex', 'zzz nothing', '99001-1', '990002', '1000003', 'mass volume'];
  const eachSystem = { [SN]: snomed, [LN]: loinc, [RX]: rxnorm };
  for (const [sys, cat] of Object.entries(eachSystem)) {
    for (const q of queries) {
      const mem = cat.search(q).map(x => x.code), db = (await S.search(c, q, { system: sys })).map(x => x.code);
      assert.deepStrictEqual(db, mem, `${sys} "${q}"`);
    }
    for (const x of cat.all()) assert.deepStrictEqual(await S.lookup(c, sys, x.code), cat.lookup(sys, x.code), `${sys} ${x.code}`);
    assert.strictEqual((await S.search(c, 'widget', { system: sys, limit: 1 })).length, cat.search('widget', { limit: 1 }).length);
  }
  // no system filter: every system answers; "widget" is in all three
  assert.deepStrictEqual((await S.search(c, 'widget', { system: SN })).map(x => x.code), ['1000005', '1000002', '1000001'], 'exact, then prefix, then all-words-as-prefixes (not alphabetical)');
  const across = await S.search(c, 'widget');
  assert.deepStrictEqual(new Set(across.map(x => x.system)), new Set([SN, LN, RX]));
  assert.strictEqual((await S.lookup(c, `${LN}|99001-1`)).display, 'Synthetic glucose [Mass/volume] in Blood');
  assert.strictEqual(await S.lookup(c, LN, '99002-9'), null, 'deprecated code was never loaded');
  assert.strictEqual(await S.lookup(c, SN, 'nope'), null);
  assert.deepStrictEqual(await S.search(c, ''), []);
});

test('two releases of one system: the newest loaded answers, the older one by name, and a release can be removed', { skip }, async () => {
  const older = await loadRf2(writeRf2('snomed-old', '20980101', { 1000001: 'Older name for widget' }));
  await S.saveRelease(c, older);                         // loaded last, so it is the current one
  assert.strictEqual((await S.lookup(c, SN, '1000001')).display, 'Older name for widget');
  assert.strictEqual((await S.lookup(c, SN, '1000001', { release: 'rf2-20990101' })).display, 'Synthetic widget');
  assert.strictEqual((await S.search(c, 'older name', { system: SN })).length, 1);
  assert.strictEqual((await S.search(c, 'older name', { system: SN, release: 'rf2-20990101' })).length, 0);
  assert.strictEqual(await S.removeRelease(c, SN, 'rf2-20980101'), 1);
  assert.strictEqual((await S.lookup(c, SN, '1000001')).display, 'Synthetic widget', 'back to the remaining release');
  assert.strictEqual(await S.removeRelease(c, SN, 'rf2-20980101'), 0);
});

test('ICD and unknown systems are refused, the table refuses them too, and a failed save changes nothing', { skip }, async () => {
  const ICD = 'http://hl7.org/fhir/sid/icd-10';
  await assert.rejects(S.search(c, 'x', { system: ICD }), e => e.code === 'forbidden-system');
  await assert.rejects(S.lookup(c, ICD, 'E11'), e => e.code === 'forbidden-system');
  await assert.rejects(S.lookup(c, 'http://example.org/other', '1'), e => e.code === 'unknown-system');
  await assert.rejects(S.removeRelease(c, ICD, 'r'), e => e.code === 'forbidden-system');
  await assert.rejects(c.query("INSERT INTO terminology.concept (system, code, release, display, display_norm, terms, version, status) VALUES ($1,'E11','r','x','x','{x}','r','verified')", [ICD]), e => e.code === '23514');
  const before = +(await c.query('SELECT count(*) n FROM terminology.concept')).rows[0].n;
  const bad = makeCatalog([{ system: RX, code: '990001', display: 'Replacement', version: 'rxnorm-01012099', status: 'verified' }, { system: RX, code: '990009', display: 'Bad status', version: 'rxnorm-01012099', status: 'maybe' }], 'bad');
  await assert.rejects(S.saveRelease(c, bad), e => e.code === '23514');
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM terminology.concept')).rows[0].n, before);
  assert.strictEqual((await S.lookup(c, RX, '990001')).display, 'Synthetic ingredient', 'the old release is still there after the failed replacement');
  await assert.rejects(S.saveRelease(c, {}), e => e.code === 'bad-catalog');
  await assert.rejects(S.saveRelease(c, makeCatalog([], 'e')), e => e.code === 'empty-catalog');
});
