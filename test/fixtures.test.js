'use strict';
// S1.05: contracts/fixtures/ holds the synthetic DM2, HTN, DM2+HTN and fever Bundles shared by all repos.
// They must pass the S1.03 coding rules, map cleanly with the vendored mapResource, and agree with integration.md.
// `check` is the same small reference reader used in coding-rules.test.js; the real validator is row S2.05.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { mapResource, DEFS } = require('../vendor/case-map');

const root = path.join(__dirname, '..', 'contracts');
const R = JSON.parse(fs.readFileSync(path.join(root, 'coding-rules.json'), 'utf8'));
const dir = path.join(root, 'fixtures');
const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
const bundles = Object.fromEntries(index.bundles.map(b => [b.patientId, JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8'))]));
const resources = (b) => b.entry.map(e => e.resource);
const all = Object.entries(bundles).flatMap(([pid, b]) => resources(b).map(r => ({ pid, r })));

const isSystem = (key, uri) => { const s = R.systems[key]; return !!s && (s.uri ? uri === s.uri : uri.startsWith(s.uriPrefix)); };
const isForbidden = (uri) => R.forbidden.uriPrefixes.some(p => uri.startsWith(p));
function ruleFor(element, category) {
  const hits = R.rules.filter(r => r.element === element);
  return hits.find(r => r.when && r.when.category === category) || hits.find(r => r.when && r.when.category === 'default') || hits.find(r => !r.when) || null;
}
function check(element, category, codings) {
  if (!codings || !codings.length) return 'no-coding';
  if (codings.some(c => isForbidden(c.system))) return 'forbidden-system';
  const rule = ruleFor(element, category);
  if (!rule) return 'no-rule';
  if (!rule.primary.some(k => isSystem(k, codings[0].system))) return 'wrong-primary';
  for (const c of codings.slice(1)) if (!rule.alsoAllowed.some(k => isSystem(k, c.system))) return 'wrong-additional';
  return 'ok';
}
const catOf = (r) => r.category?.[0]?.coding?.[0]?.code || 'default';
const quantities = (r) => [r.valueQuantity, ...(r.component || []).map(c => c.valueQuantity)].filter(Boolean);

test('index lists four bundles, one per file, with the expected scenarios', () => {
  assert.deepStrictEqual(Object.keys(bundles).sort(), ['pt-dm2-a', 'pt-dm2htn-c', 'pt-fever-d', 'pt-htn-b']);
  for (const [pid, b] of Object.entries(bundles)) {
    assert.strictEqual(b.resourceType, 'Bundle'); assert.strictEqual(b.type, 'collection');
    assert.ok(Buffer.byteLength(JSON.stringify(b)) < 1000000, 'under the VCF 1,000,000 byte limit');
    assert.strictEqual(resources(b).filter(r => r.resourceType === 'Patient').length, 1);
    assert.strictEqual(resources(b).find(r => r.resourceType === 'Patient').id, pid);
  }
  const codes = (pid) => resources(bundles[pid]).filter(r => r.resourceType === 'Condition').map(r => r.code.coding[0].code).sort();
  assert.deepStrictEqual(codes('pt-dm2-a'), ['44054006']);
  assert.deepStrictEqual(codes('pt-htn-b'), ['38341003']);
  assert.deepStrictEqual(codes('pt-dm2htn-c'), ['38341003', '44054006']);
  assert.deepStrictEqual(codes('pt-fever-d'), ['386661006']);
});

test('ids are unique across all files and every reference stays inside its own bundle', () => {
  const ids = all.map(({ r }) => r.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  for (const { pid, r } of all) {
    if (r.resourceType === 'Patient') continue;
    const ref = (r.subject || r.patient || {}).reference;
    assert.strictEqual(ref, 'Patient/' + pid, r.id);
  }
});

test('every resource is tagged synthetic, and no ICD system appears anywhere', () => {
  for (const { r } of all) assert.ok(r.meta.tag.some(t => t.code === 'synthetic'), r.id);
  const text = JSON.stringify(Object.values(bundles));
  for (const p of R.forbidden.uriPrefixes) assert.ok(!text.includes(p), p);
});

test('every coded element passes the S1.03 coding rules', () => {
  let n = 0;
  for (const { r } of all) {
    const t = r.resourceType, run = (el, cat, cc) => { assert.strictEqual(check(el, cat, cc?.coding), 'ok', r.id + ' ' + el); n++; };
    if (t === 'Condition') run('Condition.code', 'default', r.code);
    if (t === 'Observation') run('Observation.code', catOf(r), r.code);
    if (t === 'MedicationStatement') run('medicationCodeableConcept', 'default', r.medicationCodeableConcept);
    if (t === 'AllergyIntolerance') { run('AllergyIntolerance.code', 'default', r.code); run('AllergyIntolerance.reaction.manifestation', 'default', r.reaction[0].manifestation[0]); }
    for (const c of (r.component || [])) run('Observation.code', catOf(r), c.code);
    for (const q of quantities(r)) { assert.strictEqual(check('Quantity.system', 'default', [{ system: q.system }]), 'ok', r.id + ' unit'); n++; }
  }
  assert.ok(n >= 35, 'checked ' + n + ' elements');
});

test('the rules would catch a wrong system in a fixture (planted change)', () => {
  const c = structuredClone(bundles['pt-dm2-a']).entry[1].resource;
  c.code.coding[0].system = 'http://hl7.org/fhir/sid/icd-10';
  assert.strictEqual(check('Condition.code', 'default', c.code.coding), 'forbidden-system');
  c.code.coding[0].system = 'http://loinc.org';
  assert.strictEqual(check('Condition.code', 'default', c.code.coding), 'wrong-primary');
});

test('every resource maps to one feed row for its own patient, with a code', () => {
  for (const { pid, r } of all) {
    const m = mapResource(r, r.id, JSON.stringify(r), 'emr');
    assert.ok(m, r.id + ' maps');
    const row = Object.fromEntries(DEFS[m[0]].cols.map((c, i) => [c, m[1][i]]));
    assert.strictEqual(row.patient_id, pid, r.id);
    if (r.resourceType !== 'Patient' && r.resourceType !== 'Encounter' && r.resourceType !== 'AllergyIntolerance')
      assert.ok(row.code || row.medication_code, r.id + ' has a code');
    if (r.resourceType === 'Encounter') assert.strictEqual(row.encounter_type, 'AMB');
  }
});

test('feed traps are present on purpose: a blood pressure panel has no value, only components do', () => {
  for (const id of ['obs-bp-b-1', 'obs-bp-b-0', 'obs-bp-c-1']) {
    const r = all.find(x => x.r.id === id).r;
    const m = mapResource(r, r.id, '{}', 'emr');
    assert.strictEqual(m[1][DEFS.observation.cols.indexOf('value')], null, id);
    assert.deepStrictEqual(r.component.map(c => c.code.coding[0].code), ['8480-6', '8462-4']);
  }
});

test('the dates are fixed and the data answers the clinical questions the demos ask', () => {
  const a1c = resources(bundles['pt-dm2-a']).filter(r => r.code?.coding?.[0]?.code === '4548-4');
  assert.deepStrictEqual(a1c.map(r => r.valueQuantity.value), [8.2, 8.9]);
  assert.ok(a1c.every(r => /^\d{4}-\d{2}-\d{2}$/.test(r.effectiveDateTime)));
  const temp = resources(bundles['pt-fever-d']).find(r => r.code?.coding?.[0]?.code === '8310-5');
  assert.strictEqual(temp.valueQuantity.value, 38.6); assert.strictEqual(temp.valueQuantity.code, 'Cel');
  for (const { r } of all) for (const k of ['effectiveDateTime', 'onsetDateTime', 'recordedDate']) if (r[k]) assert.ok(r[k] <= '2026-12-08T23:59:59', r.id + ' not after asOf');
});

test('pt-dm2-a holds the same Patient, Condition and A1c Observation as the /suggest example in integration.md', () => {
  const doc = fs.readFileSync(path.join(root, 'integration.md'), 'utf8');
  const ex = JSON.parse(doc.match(/<!-- example: suggest-request -->\n```json\n([\s\S]*?)\n```/)[1]);
  const strip = (r) => { const { meta, ...rest } = r; return rest; };
  for (const { resource } of ex.entry) {
    const mine = resources(bundles['pt-dm2-a']).find(r => r.id === resource.id);
    assert.ok(mine, resource.id);
    assert.deepStrictEqual(strip(mine), resource, resource.id);
  }
});
