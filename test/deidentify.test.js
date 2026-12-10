'use strict';
// S3.03a (E3.2, part a): the pure de-identifier. No database. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { deidentify, pseudonym, SHAPE } = require('../src/feed/deidentify');
const { mapResource, safeJson } = require('../vendor/case-map');

const KEY = 'test-feed-key-0123456789';
const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
const fixtures = fs.readdirSync(dir).filter((f) => f !== 'index.json').flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f))).entry.map((e) => e.resource));
const feedTypes = Object.keys(SHAPE);
const feedFixtures = fixtures.filter((r) => feedTypes.includes(r.resourceType));
const PLANT = 'ZZPLANTED';

// every kind of identifier, planted in a place the allow-list does not name AND in places it does (wrong shape)
const planted = (r) => {
  const c = JSON.parse(JSON.stringify(r));
  Object.assign(c, {
    name: [{ family: PLANT + 'FAMILY', given: [PLANT + 'GIVEN'] }], identifier: [{ system: 'urn:mrn', value: PLANT + 'MRN123' }],
    telecom: [{ system: 'phone', value: PLANT + '555-0100' }], address: [{ line: [PLANT + ' Street 1'], city: PLANT + 'City', postalCode: '99999' }],
    text: { status: 'generated', div: '<div>' + PLANT + 'NARRATIVE</div>' }, note: [{ text: PLANT + 'NOTE' }], contained: [{ id: PLANT }],
    participant: [{ individual: { reference: 'Practitioner/' + PLANT, display: PLANT + 'DOCTOR' } }], performer: [{ display: PLANT + 'PERFORMER' }],
    recorder: { display: PLANT + 'RECORDER' }, photo: [{ data: PLANT }], dosage: [{ text: PLANT + 'DOSAGE' }], valueString: PLANT + 'VALUESTRING',
    occurrenceString: PLANT + 'OCC', reasonCode: [{ text: PLANT + 'REASON' }], extension: [{ url: 'urn:x', valueString: PLANT + 'EXT' }],
  });
  if (c.code) c.code.text = PLANT + 'CODETEXT';
  if (c.medicationCodeableConcept) c.medicationCodeableConcept.text = PLANT + 'MEDTEXT';
  if (c.reaction) c.reaction[0].description = PLANT + 'REACTION';
  return c;
};

test('every fixture of the nine feed types is de-identified and nothing planted survives', () => {
  assert.ok(feedFixtures.length >= 20);
  for (const r of feedFixtures) {
    const out = JSON.stringify(deidentify(planted(r), { key: KEY }));
    assert.ok(!out.includes(PLANT), r.resourceType + ' ' + r.id + ' leaked a planted value: ' + out);
    assert.ok(!out.includes('99999'));
  }
});

test('ids and the patient reference become keyed pseudonyms; the same input gives the same output', () => {
  for (const r of feedFixtures) {
    const a = deidentify(r, { key: KEY }), b = deidentify(r, { key: KEY });
    assert.deepStrictEqual(a, b);
    assert.notStrictEqual(a.id, r.id);
    assert.match(a.id, /^[a-z]+-[0-9a-f]{24}$/);
    const ref = a.subject || a.patient;
    if (r.resourceType !== 'Patient' && r.resourceType !== 'Organization') {
      const orig = (r.subject || r.patient).reference.replace('Patient/', '');
      assert.strictEqual(ref.reference, 'Patient/' + pseudonym(KEY, 'Patient', orig));
      assert.ok(!JSON.stringify(a).includes(orig));
    }
  }
  const p = fixtures.find((r) => r.resourceType === 'Patient');
  assert.strictEqual(deidentify(p, { key: KEY }).id, pseudonym(KEY, 'Patient', p.id));     // a patient's id equals the reference to it
  assert.notStrictEqual(deidentify(p, { key: KEY }).id, deidentify(p, { key: KEY + 'x' }).id);   // a different key gives a different pseudonym
});

test('a time with Z or an offset is kept (it was dropped before S5.04b3), a time that is not a time is still dropped', () => {
  const obs = (t) => ({ resourceType: 'Observation', id: 'o1', status: 'final', code: { coding: [{ system: 'http://loinc.org', code: '8310-5' }] }, subject: { reference: 'Patient/p1' }, effectiveDateTime: t, valueQuantity: { value: 38.6, unit: 'Cel' } });
  for (const t of ['2026-12-07T14:20:00+05:45', '2026-12-07T14:20:00Z', '2026-12-07T14:20:00.123-08:00', '2026-12-07T14:20:00', '2026-12-07']) assert.strictEqual(deidentify(obs(t), { key: KEY }).effectiveDateTime, t, t);
  for (const t of ['2026-12-07T14:20:00+5:45', '2026-12-07T14:20:00 Z', 'ZZPLANTED', '2026-12-07T14:20:00+05:45 Dr Rai']) assert.strictEqual(deidentify(obs(t), { key: KEY }).effectiveDateTime, undefined, t);
});

test('birth date is cut to the year; gender stays; a bad date is dropped', () => {
  const p = fixtures.find((r) => r.resourceType === 'Patient');
  const o = deidentify(p, { key: KEY });
  assert.strictEqual(o.birthDate, p.birthDate.slice(0, 4) + '-01-01');
  assert.strictEqual(o.gender, p.gender);
  assert.strictEqual(deidentify({ ...p, birthDate: 'Alice 1968' }, { key: KEY }).birthDate, undefined);
  assert.strictEqual(deidentify({ resourceType: 'Condition', id: 'c1', onsetDateTime: 'last week at Alice\'s', subject: { reference: 'Patient/x' } }, { key: KEY }).onsetDateTime, undefined);
});

test('wrong-shape values in allowed fields are dropped (a name in a status, a code with spaces)', () => {
  const o = deidentify({ resourceType: 'Observation', id: 'o1', status: 'Alice Smith', subject: { reference: 'Patient/x' },
    code: { coding: [{ system: 'http://loinc.org', code: 'Alice Smith', display: 'ok' }] }, valueQuantity: { value: 'high', unit: 'mg' } }, { key: KEY });
  assert.strictEqual(o.status, undefined);
  assert.strictEqual(o.code.coding[0].code, undefined);
  assert.strictEqual(o.valueQuantity.value, undefined);
});

test('what analytics needs is kept: codes, values, dates, components, reactions', () => {
  const kept = (r) => deidentify(r, { key: KEY });
  const a1c = fixtures.find((r) => r.id === 'obs-a1c-latest'); const k = kept(a1c);
  assert.deepStrictEqual(k.code, a1c.code); assert.deepStrictEqual(k.valueQuantity, a1c.valueQuantity); assert.strictEqual(k.effectiveDateTime, a1c.effectiveDateTime);
  const bp = fixtures.find((r) => r.resourceType === 'Observation' && r.component); assert.deepStrictEqual(kept(bp).component, bp.component);
  const alg = fixtures.find((r) => r.resourceType === 'AllergyIntolerance'); assert.deepStrictEqual(kept(alg).reaction, alg.reaction); assert.deepStrictEqual(kept(alg).code, alg.code);
  const enc = fixtures.find((r) => r.resourceType === 'Encounter'); assert.deepStrictEqual(kept(enc).class, enc.class); assert.deepStrictEqual(kept(enc).period, enc.period);
  const med = fixtures.find((r) => r.resourceType === 'MedicationStatement'); assert.deepStrictEqual(kept(med).medicationCodeableConcept, med.medicationCodeableConcept);
  assert.ok(kept(med).meta.tag.some((t) => t.code === 'synthetic'));
});

test('the vendored mapResource still maps every de-identified fixture, to the pseudonymous patient, with the same codes', () => {
  for (const r of feedFixtures) {
    const d = deidentify(r, { key: KEY });
    const before = mapResource(r, r.id, safeJson(r), 'emr'), after = mapResource(d, d.id, safeJson(d), 'emr');
    assert.ok(after, r.resourceType);
    assert.strictEqual(after[0], before[0]);
    assert.strictEqual(after[1][0], d.id);
    if (before[0] !== 'patient' && before[0] !== 'organization') assert.strictEqual(after[1][2], d.subject ? d.subject.reference.slice(8) : d.patient.reference.slice(8));
    if (before[0] === 'observation') { assert.strictEqual(after[1][3], before[1][3]); assert.strictEqual(after[1][5], before[1][5]); }
    if (before[0] === 'diagnosis') assert.strictEqual(after[1][3], before[1][3]);
  }
});

test('no key, a short key, an unknown type, and a missing id are refused; the input is never changed', () => {
  const p = fixtures.find((r) => r.resourceType === 'Patient'); const copy = JSON.stringify(p);
  assert.throws(() => deidentify(p, {}), (e) => e.code === 'feed-key-missing');
  assert.throws(() => deidentify(p, { key: 'short' }), (e) => e.code === 'feed-key-missing');
  assert.throws(() => deidentify(p), (e) => e.code === 'feed-key-missing');
  assert.throws(() => deidentify({ resourceType: 'Practitioner', id: 'x' }, { key: KEY }), /no feed table/);
  assert.throws(() => deidentify({ resourceType: 'Patient' }, { key: KEY }), /no id/);
  assert.throws(() => pseudonym(KEY, 'Patient', ''), /id/);
  deidentify(planted(p), { key: KEY }); assert.strictEqual(JSON.stringify(p), copy);
});

test('the allow-list never names a free-text or identifying field', () => {
  const banned = new Set(['text', 'name', 'identifier', 'telecom', 'address', 'note', 'div', 'description', 'dosage', 'valueString', 'occurrenceString', 'photo', 'attachment', 'performer', 'participant', 'recorder', 'asserter', 'contained', 'extension', 'medicationReference', 'managingOrganization', 'birthDate']);
  const walk = (s, p) => { if (typeof s === 'string') return; if (Array.isArray(s)) return walk(s[0], p); for (const k of Object.keys(s)) { assert.ok(!banned.has(k), p + '.' + k + ' is on the allow-list'); walk(s[k], p + '.' + k); } };
  for (const t of Object.keys(SHAPE)) walk(SHAPE[t], t);
});

// S4.08c: a complaint (Observation, category complaint) keeps its category and shows its onset as the one feed date; nothing free is kept.
test('a complaint keeps its category, uses the onset as its date, and is never a Condition', () => {
  const complaint = { resourceType: 'Observation', id: 'c1', status: 'final', subject: { reference: 'Patient/p1' }, issued: '2026-12-10T09:00:00Z', valueBoolean: true,
    category: [{ coding: [{ system: 'urn:vibe-rounds:local:observation-category', code: 'complaint' }], text: PLANT + 'CATTEXT' }],
    code: { coding: [{ system: 'http://snomed.info/sct', code: '49727002', display: 'Cough' }], text: PLANT + 'CODETEXT' },
    effectivePeriod: { start: '2026-12-07' }, note: [{ text: PLANT + 'NOTE' }] };
  const out = deidentify(complaint, { key: KEY });
  assert.strictEqual(out.resourceType, 'Observation');
  assert.strictEqual(out.category[0].coding[0].code, 'complaint');
  assert.strictEqual(out.effectiveDateTime, '2026-12-07');
  assert.strictEqual(out.effectivePeriod, undefined);
  assert.ok(!JSON.stringify(out).includes(PLANT));
  assert.strictEqual(mapResource(out, out.id, safeJson(out), 'emr')[0], 'observation');           // the observation table, not diagnosis
  assert.strictEqual(mapResource(out, out.id, safeJson(out), 'emr')[1][7], '2026-12-07');           // effective_date is the onset
  // without an onset: the reported time stays; a bad onset is dropped, not copied
  const reported = deidentify({ ...complaint, effectivePeriod: undefined, effectiveDateTime: '2026-12-09T08:00:00Z' }, { key: KEY });
  assert.strictEqual(reported.effectiveDateTime, '2026-12-09T08:00:00Z');
  assert.strictEqual(deidentify({ ...complaint, effectivePeriod: { start: PLANT + 'NAME' } }, { key: KEY }).effectiveDateTime, undefined);
});
