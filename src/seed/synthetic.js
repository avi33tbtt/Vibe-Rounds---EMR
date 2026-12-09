'use strict';
// S3.01 (E3.0): seeded SYNTHETIC diabetes and hypertension patients, written through the resource store.
// PROTOTYPE. Synthetic data only. Not for clinical use. Nothing here is a real person: no names, no addresses, every resource tagged synthetic.
//   generatePatients({ seed, count }) -> [{ id, profile, resources: [...] }]   pure: the same seed gives byte-for-byte the same records
//   seedStore(client, user, { seed, count }) -> { patients, resources }         writes each record with store.create (permission, audit, validation, coding rules)
// Dates are computed from a fixed reference date (REF), never from today's date, so a seed is repeatable on any day.
// The cohort app's synthetic.js was not read (another repo); this generator is written for the EMR resource shapes of contracts/fixtures/.
const S = require('../store/resources');

const REF = Date.UTC(2026, 11, 1);                       // 2026-12-01
const TAG = { system: 'urn:vcf:tag', code: 'synthetic', display: 'Synthetic test data, not a real patient' };
const SNOMED = 'http://snomed.info/sct', LOINC = 'http://loinc.org', RX = 'http://www.nlm.nih.gov/research/umls/rxnorm', UCUM = 'http://unitsofmeasure.org';
const CS = 'http://terminology.hl7.org/CodeSystem/';
const PROFILES = ['dm2', 'htn', 'dm2htn'];

// mulberry32: small, fast, and the same on every machine for the same integer seed
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const daysBefore = (n) => REF - n * 86400000;
const coding = (system, code, display) => ({ coding: [display === undefined ? { system, code } : { system, code, display }] });
const quantity = (value, unit) => ({ value, unit, system: UCUM, code: unit });
const tagged = (r) => ({ ...r, meta: { tag: [TAG] } });

function generatePatients({ seed = 1, count = 10 } = {}) {
  if (!Number.isInteger(seed) || seed < 0) throw new Error('seed must be a whole number, 0 or more');
  if (!Number.isInteger(count) || count < 1 || count > 1000) throw new Error('count must be a whole number from 1 to 1000');
  const out = [];
  for (let i = 0; i < count; i++) {
    const r = rng(seed * 1000003 + i + 1);
    const pick = (a, b) => a + Math.floor(r() * (b - a + 1));
    const profile = PROFILES[pick(0, 2)];
    const pid = `syn-${seed}-${String(i + 1).padStart(3, '0')}`, ref = { reference: `Patient/${pid}` };
    const dm = profile !== 'htn', htn = profile !== 'dm2';
    const res = [tagged({ resourceType: 'Patient', id: pid, gender: r() < 0.5 ? 'female' : 'male', birthDate: day(daysBefore(pick(40, 80) * 365 + pick(0, 364))) })];
    const onset = daysBefore(pick(400, 3000));
    const cond = (key, code, display) => res.push(tagged({ resourceType: 'Condition', id: `${pid}-cond-${key}`,
      clinicalStatus: coding(CS + 'condition-clinical', 'active'), verificationStatus: coding(CS + 'condition-ver-status', 'confirmed'),
      code: coding(SNOMED, code, display), subject: ref, onsetDateTime: day(onset) }));
    const med = (key, code, display, dose) => res.push(tagged({ resourceType: 'MedicationStatement', id: `${pid}-med-${key}`, status: 'active',
      medicationCodeableConcept: coding(RX, code, display), subject: ref, effectiveDateTime: day(onset), dosage: [{ text: dose }] }));
    if (dm) { cond('dm2', '44054006', 'Diabetes mellitus type 2'); med('metformin', '6809', 'metformin', '1000 mg by mouth twice a day'); }
    if (htn) { cond('htn', '38341003', 'Hypertensive disorder, systemic arterial'); med('lisinopril', '29046', 'lisinopril', '20 mg by mouth once a day'); }
    const visits = pick(2, 4);
    for (let v = 0; v < visits; v++) {
      const at = daysBefore((visits - 1 - v) * pick(80, 110) + pick(5, 40)), d = day(at), n = v + 1;
      res.push(tagged({ resourceType: 'Encounter', id: `${pid}-enc-${n}`, status: 'finished', class: { system: CS + 'v3-ActCode', code: 'AMB', display: 'ambulatory' },
        subject: ref, period: { start: `${d}T08:30:00+05:45`, end: `${d}T09:15:00+05:45` } }));
      if (dm) res.push(tagged({ resourceType: 'Observation', id: `${pid}-a1c-${n}`, status: 'final', category: [coding(CS + 'observation-category', 'laboratory')],
        code: coding(LOINC, '4548-4', 'Hemoglobin A1c/Hemoglobin.total in Blood'), subject: ref, effectiveDateTime: d, valueQuantity: quantity(Math.round((6.2 + r() * 4.3) * 10) / 10, '%') }));
      const sys = htn ? pick(132, 172) : pick(108, 134), dia = htn ? pick(80, 102) : pick(64, 84);
      res.push(tagged({ resourceType: 'Observation', id: `${pid}-bp-${n}`, status: 'final', category: [coding(CS + 'observation-category', 'vital-signs')],
        code: coding(LOINC, '85354-9', 'Blood pressure panel'), subject: ref, effectiveDateTime: `${d}T08:40:00+05:45`, component: [
          { code: coding(LOINC, '8480-6', 'Systolic blood pressure'), valueQuantity: quantity(sys, 'mm[Hg]') },
          { code: coding(LOINC, '8462-4', 'Diastolic blood pressure'), valueQuantity: quantity(dia, 'mm[Hg]') }] }));
    }
    out.push({ id: pid, profile, resources: res });
  }
  return out;
}

async function seedStore(client, user, opts = {}) {
  const patients = generatePatients(opts);
  let resources = 0;
  for (const p of patients) for (const r of p.resources) { await S.create(client, user, r); resources++; }   // Patient is first, so each record finds its patient
  return { patients: patients.length, resources };
}

module.exports = { generatePatients, seedStore, PROFILES, REF };
