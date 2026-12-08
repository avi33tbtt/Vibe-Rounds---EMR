'use strict';
// S2.04a: terminology/demo-subset.json is the demo data for the search module (S2.04b).
// It must be well formed, use only the systems of contracts/coding-rules.json (never ICD), and hold every
// SNOMED CT, LOINC and RxNorm coding that the synthetic fixtures use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const demo = JSON.parse(fs.readFileSync(path.join(root, 'terminology', 'demo-subset.json'), 'utf8'));
const rules = JSON.parse(fs.readFileSync(path.join(root, 'contracts', 'coding-rules.json'), 'utf8'));
const fixDir = path.join(root, 'contracts', 'fixtures');
const index = JSON.parse(fs.readFileSync(path.join(fixDir, 'index.json'), 'utf8'));

const TERMINOLOGY_SYSTEMS = [rules.systems.snomed.uri, rules.systems.loinc.uri, rules.systems.rxnorm.uri];

function fixtureCodings() {
  const found = new Map();
  (function walk(o) {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      if (typeof o.system === 'string' && typeof o.code === 'string' && TERMINOLOGY_SYSTEMS.includes(o.system)) found.set(`${o.system}|${o.code}`, o);
      Object.values(o).forEach(walk);
    }
  })(index.bundles.map(b => JSON.parse(fs.readFileSync(path.join(fixDir, b.file), 'utf8'))));
  return found;
}

test('file has the expected header and a banner', () => {
  assert.strictEqual(demo.format, 'emr/terminology-demo/1');
  assert.strictEqual(demo.version, 'demo-subset');
  assert.match(demo.banner, /PROTOTYPE\. Synthetic data only\. Not for clinical use\./);
  assert.match(demo.note, /unverified/);
  assert.ok(Array.isArray(demo.concepts) && demo.concepts.length > 0);
});

test('every concept has system, code, display and string synonyms; no duplicate system|code', () => {
  const ids = new Set();
  for (const c of demo.concepts) {
    assert.ok(c.system && typeof c.code === 'string' && c.code, 'system and code ' + JSON.stringify(c));
    assert.ok(typeof c.display === 'string' && c.display.trim(), 'display ' + c.code);
    assert.ok(Array.isArray(c.synonyms) && c.synonyms.every(s => typeof s === 'string' && s.trim()), 'synonyms ' + c.code);
    const id = `${c.system}|${c.code}`;
    assert.ok(!ids.has(id), 'duplicate ' + id);
    ids.add(id);
  }
});

test('only SNOMED CT, LOINC and RxNorm are used, and no ICD in any field', () => {
  for (const c of demo.concepts) assert.ok(TERMINOLOGY_SYSTEMS.includes(c.system), 'system ' + c.system);
  assert.ok(!rules.forbidden.uriPrefixes.some(p => demo.concepts.some(c => c.system.startsWith(p))));
  assert.ok(!/icd/i.test(JSON.stringify(demo.concepts.map(c => c.system))));
});

test('every SNOMED CT, LOINC and RxNorm coding in the fixtures is in the demo subset', () => {
  const have = new Set(demo.concepts.map(c => `${c.system}|${c.code}`));
  const need = fixtureCodings();
  assert.ok(need.size >= 14, 'fixtures should use at least 14 distinct codings, saw ' + need.size);
  for (const id of need.keys()) assert.ok(have.has(id), 'missing from demo subset: ' + id);
});

test('the system and code shapes fit their systems', () => {
  for (const c of demo.concepts) {
    if (c.system === rules.systems.snomed.uri) assert.match(c.code, /^\d{6,18}$/, c.code);
    if (c.system === rules.systems.loinc.uri) assert.match(c.code, /^\d{1,7}-\d$/, c.code);
    if (c.system === rules.systems.rxnorm.uri) assert.match(c.code, /^\d{1,9}$/, c.code);
  }
});

test('the three demonstrators of the programme (DM2, HTN, fever) are searchable by name or synonym', () => {
  const terms = id => { const c = demo.concepts.find(x => `${x.system}|${x.code}` === id); return [c.display, ...c.synonyms].map(s => s.toLowerCase()); };
  assert.ok(terms('http://snomed.info/sct|44054006').includes('dm2'));
  assert.ok(terms('http://snomed.info/sct|38341003').includes('hypertension'));
  assert.ok(terms('http://snomed.info/sct|386661006').includes('pyrexia'));
});
