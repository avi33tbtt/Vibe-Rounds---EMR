'use strict';
// S8.12c1 (E7.1): checks a FHIR Bundle that someone wants to import. Pure: no database, no network, nothing stored. PROTOTYPE. Synthetic data only. Not for clinical use.
// checkBundle(bundle) -> { ok, problems: [{ entry, resource, message }], resources: [{ entry, type, id }], unmapped: [{ entry, resource, path }] }
// ok is true only when there are no problems. Rules (the same ones the store applies on create, with the import coding rules):
//   - a `collection` Bundle (what the export makes), 1 to MAX_ENTRIES entries, each with a resource
//   - only the clinical types of the permission matrix (no Practitioner or Organization); each type and id appears once
//   - exactly one Patient; every other resource refers to that Patient
//   - each resource passes validate.js and the coding rules with onImport (ICD refused, wrong systems refused)
//   - a coded place with text only is listed in `unmapped`; it is a problem only where validate.js requires a real coding (for example Condition.code), as on create
// Every problem is reported, not only the first, so the sender can fix the file once.
const { validate } = require('../store/validate');
const { validateResourceCodings } = require('../store/coding');
const { TYPES } = require('../auth/permissions');

const MAX_ENTRIES = 2000;
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const CHART_TYPES = new Set(TYPES.filter((t) => t !== 'Practitioner' && t !== 'Organization'));
const ref = (v) => { const m = /^Patient\/([A-Za-z0-9.-]{1,64})$/.exec((v && v.reference) || ''); return m ? m[1] : null; };
const patientOf = (r) => ref(r.subject) || ref(r.patient) || (r.resourceType === 'Provenance' && Array.isArray(r.target) ? ref(r.target[0]) : null);

function checkBundle(bundle) {
  const problems = [], resources = [], unmapped = [];
  const bad = (entry, resource, message) => problems.push({ entry, resource, message });
  const out = () => ({ ok: problems.length === 0, problems, resources, unmapped });
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle) || bundle.resourceType !== 'Bundle') { bad(null, null, 'the file must be a FHIR Bundle'); return out(); }
  if (bundle.type !== 'collection') { bad(null, null, 'the Bundle type must be "collection"'); return out(); }
  if (!Array.isArray(bundle.entry) || !bundle.entry.length) { bad(null, null, 'the Bundle has no entries'); return out(); }
  if (bundle.entry.length > MAX_ENTRIES) { bad(null, null, `the Bundle has more than ${MAX_ENTRIES} entries`); return out(); }

  const seen = new Set(), patients = [];
  bundle.entry.forEach((e, i) => {
    const r = e && e.resource;
    if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.resourceType !== 'string') return bad(i, null, 'entry has no resource');
    const name = `${r.resourceType}/${typeof r.id === 'string' ? r.id : '?'}`;
    if (!CHART_TYPES.has(r.resourceType)) return bad(i, name, `${r.resourceType} is not a chart resource type this import accepts`);
    if (typeof r.id !== 'string' || !ID.test(r.id)) return bad(i, name, 'id must be 1 to 64 letters, digits, "-" or "."');
    if (seen.has(name)) return bad(i, name, 'appears more than once');
    seen.add(name);
    resources.push({ entry: i, type: r.resourceType, id: r.id });
    if (r.resourceType === 'Patient') patients.push(r.id);
    else if (!patientOf(r)) bad(i, name, 'must refer to its patient (subject or patient as "Patient/<id>")');
    for (const m of validate(r)) bad(i, name, m);
    const c = validateResourceCodings(r, { onImport: true });
    for (const p of c.problems) bad(i, name, p.message);
    for (const path of c.unmapped) unmapped.push({ entry: i, resource: name, path });
  });

  if (patients.length !== 1) bad(null, null, `the Bundle must hold exactly one Patient (it holds ${patients.length})`);
  else bundle.entry.forEach((e, i) => {
    const r = e && e.resource;
    if (!r || r.resourceType === 'Patient' || !CHART_TYPES.has(r.resourceType)) return;
    const p = patientOf(r);
    if (p && p !== patients[0]) bad(i, `${r.resourceType}/${r.id}`, `refers to Patient/${p}, which is not the Patient in the Bundle`);
  });
  return out();
}

module.exports = { checkBundle, MAX_ENTRIES, CHART_TYPES };
