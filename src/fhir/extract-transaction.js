'use strict';
// S20.04d1 (W19): checks the transaction Bundle that VCF `$extract` returns (VCF S20.04c) before our EMR writes anything. Pure: no database, no network, nothing stored.
// PROTOTYPE. Synthetic data only. Not for clinical use.
//   checkExtractTransaction(bundle) -> { ok, problems: [{ entry, resource, message }], patientId, observations: [{ entry, id, system, code, value, unit, effective, status }] }
// ok is true only when there are no problems. Every problem is reported, not only the first. Rules (the shape VCF makes, contracts/fixtures/vcf-extract-transaction.json):
//   - a `transaction` Bundle, 1 to MAX_ENTRIES entries; nothing else is accepted (no batch, no other type, no POST/DELETE)
//   - each entry: an Observation with `request` PUT `Observation/<id>`, the id equal to the resource id (so a second send is the same record, not a new one)
//   - one patient for the whole Bundle (`subject` "Patient/<id>"), each id once
//   - status final or amended; one LOINC coding; valueQuantity with a number and a unit; effectiveDateTime a date or date-time
//   - the store's own validation and coding rules (the same ones as create)
// Not here (S20.04d2): which element the code belongs to, the encounter, the role, the write.
const { validate } = require('../store/validate');
const { validateResourceCodings } = require('../store/coding');

const MAX_ENTRIES = 50;
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const LOINC = 'http://loinc.org';
const WHEN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const patientOf = (r) => { const m = /^Patient\/([A-Za-z0-9.-]{1,64})$/.exec(isObj(r.subject) ? r.subject.reference : ''); return m ? m[1] : null; };

function checkExtractTransaction(bundle) {
  const problems = [], observations = [];
  const bad = (entry, resource, message) => problems.push({ entry, resource, message });
  const out = (patientId = null) => ({ ok: problems.length === 0, problems, patientId, observations });
  if (!isObj(bundle) || bundle.resourceType !== 'Bundle') { bad(null, null, 'the body must be a FHIR Bundle'); return out(); }
  if (bundle.type !== 'transaction') { bad(null, null, 'the Bundle type must be "transaction"'); return out(); }
  if (!Array.isArray(bundle.entry) || !bundle.entry.length) { bad(null, null, 'the Bundle has no entries'); return out(); }
  if (bundle.entry.length > MAX_ENTRIES) { bad(null, null, `the Bundle has more than ${MAX_ENTRIES} entries`); return out(); }

  const seen = new Set(), patients = new Set();
  bundle.entry.forEach((e, i) => {
    const r = isObj(e) ? e.resource : null;
    if (!isObj(r) || typeof r.resourceType !== 'string') return bad(i, null, 'entry has no resource');
    const name = `${r.resourceType}/${typeof r.id === 'string' ? r.id : '?'}`;
    if (r.resourceType !== 'Observation') return bad(i, name, `${r.resourceType} is not accepted here; only Observation`);
    if (typeof r.id !== 'string' || !ID.test(r.id)) return bad(i, name, 'id must be 1 to 64 letters, digits, "-" or "."');
    if (seen.has(r.id)) return bad(i, name, 'appears more than once');
    seen.add(r.id);
    const rq = e.request;
    if (!isObj(rq) || rq.method !== 'PUT') bad(i, name, 'request.method must be "PUT"');
    else if (rq.url !== `Observation/${r.id}`) bad(i, name, `request.url must be "Observation/${r.id}"`);
    const pid = patientOf(r);
    if (!pid) bad(i, name, 'subject must be "Patient/<id>"'); else patients.add(pid);
    if (r.status !== 'final' && r.status !== 'amended') bad(i, name, 'status must be "final" or "amended"');
    const codings = isObj(r.code) && Array.isArray(r.code.coding) ? r.code.coding : [];
    const loinc = codings.length === 1 && isObj(codings[0]) && codings[0].system === LOINC && typeof codings[0].code === 'string' && codings[0].code ? codings[0] : null;
    if (!loinc) bad(i, name, 'code must hold exactly one LOINC coding');
    const q = r.valueQuantity;
    if (!isObj(q) || typeof q.value !== 'number' || !Number.isFinite(q.value) || typeof q.unit !== 'string' || !q.unit) bad(i, name, 'valueQuantity needs a number and a unit');
    if (typeof r.effectiveDateTime !== 'string' || !WHEN.test(r.effectiveDateTime) || Number.isNaN(Date.parse(r.effectiveDateTime))) bad(i, name, 'effectiveDateTime must be a date or a date-time');
    for (const m of validate(r)) bad(i, name, m);
    for (const p of validateResourceCodings(r, { onImport: true }).problems) bad(i, name, p.message);
    if (loinc && isObj(q)) observations.push({ entry: i, id: r.id, system: loinc.system, code: loinc.code, value: q.value, unit: q.unit, effective: r.effectiveDateTime, status: r.status });
  });
  if (patients.size > 1) bad(null, null, `the Bundle refers to ${patients.size} patients; one transaction is for one patient`);
  return out(patients.size === 1 ? [...patients][0] : null);
}

module.exports = { checkExtractTransaction, MAX_ENTRIES };
