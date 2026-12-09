'use strict';
// S2.05a: coding-rule validator (E2.3). PROTOTYPE. Synthetic data only. Not for clinical use.
// Reads contracts/coding-rules.json (PLAN section 3, decisions E-03 to E-06). Pure: no database, never throws on bad data.
//   checkCodings({ element, category?, onImport?, codings }) -> { ok: true } | { ok: false, problem }
//       problem: no-coding | forbidden-system | no-system | no-rule | wrong-primary | wrong-additional
//   validateResourceCodings(resource, { onImport? })           -> { problems: [{ path, problem, message }], unmapped: [path] }
// Only the code SYSTEM is checked, never the code itself (terminology release checks are S2.06 and later).
// A CodeableConcept with text and no coding is not an error: it is listed in `unmapped` for the Needs coding queue.
// Not decided here (left open in S1.03, E-05): whether an allergy substance is a drug (RxNorm) or not (SNOMED CT); either is accepted first.
const R = require('../../contracts/coding-rules.json');

const isSystem = (key, uri) => { const s = R.systems[key]; return !!s && typeof uri === 'string' && (s.uri ? uri === s.uri : uri.startsWith(s.uriPrefix)); };
const isForbidden = (uri) => typeof uri === 'string' && R.forbidden.uriPrefixes.some(p => uri.startsWith(p));
const ruleFor = (element, category) => {
  const hits = R.rules.filter(r => r.element === element || (r.paths || []).includes(element) || (r.appliesTo || []).includes(element));
  return hits.find(r => r.when && r.when.category === category) || hits.find(r => r.when && r.when.category === 'default') || hits.find(r => !r.when) || null;
};

function checkCodings({ element, category, onImport, codings } = {}) {
  if (!Array.isArray(codings) || !codings.length) return { ok: false, problem: 'no-coding' };
  if (codings.some(c => c && isForbidden(c.system))) return { ok: false, problem: 'forbidden-system' };
  if (codings.some(c => !c || typeof c.system !== 'string' || !c.system)) return { ok: false, problem: 'no-system' };
  const rule = ruleFor(element, category || 'default');
  if (!rule) return { ok: false, problem: 'no-rule' };
  if (!rule.primary.some(k => isSystem(k, codings[0].system))) return { ok: false, problem: 'wrong-primary' };
  const extra = rule.alsoAllowed.filter(k => onImport || !(rule.alsoAllowedOnlyOnImport || []).includes(k));
  for (const c of codings.slice(1)) if (!extra.some(k => isSystem(k, c.system))) return { ok: false, problem: 'wrong-additional' };
  return { ok: true };
}

const arr = (v) => Array.isArray(v) ? v : [];
const catCodes = (r) => arr(r.category).flatMap(c => arr(c && c.coding).map(k => k && k.code));
const category = (r) => { const c = catCodes(r); return c.includes('laboratory') ? 'laboratory' : c.includes('vital-signs') ? 'vital-signs' : 'default'; };

// The coded places of each resource type: [path, element name in the rules, CodeableConcept or Quantity, category]
function places(r) {
  const out = [], t = r.resourceType, cat = category(r);
  const cc = (path, element, v, c) => { if (v !== undefined) out.push({ path, element, cc: v, category: c }); };
  const ccs = (path, element, v, c) => arr(v).forEach((x, i) => cc(`${path}[${i}]`, element, x, c));
  const qty = (path, q) => { if (q && typeof q === 'object' && q.system !== undefined) out.push({ path: path + '.system', element: 'Quantity.system', cc: { coding: [{ system: q.system }] } }); };
  if (t === 'Condition') cc('code', 'Condition.code', r.code);
  if (t === 'Observation') {
    cc('code', 'Observation.code', r.code, cat); cc('valueCodeableConcept', 'Observation.valueCodeableConcept', r.valueCodeableConcept); qty('valueQuantity', r.valueQuantity);
    arr(r.component).forEach((c, i) => { if (c) { cc(`component[${i}].code`, 'Observation.code', c.code, cat); qty(`component[${i}].valueQuantity`, c.valueQuantity); } });
  }
  if (t === 'ServiceRequest') cc('code', 'ServiceRequest.code', r.code, cat);
  if (t === 'DiagnosticReport') cc('code', 'DiagnosticReport.code', r.code);
  if (t === 'Procedure') { cc('code', 'Procedure.code', r.code); ccs('bodySite', 'Procedure.bodySite', r.bodySite); }
  if (t === 'Specimen') { cc('type', 'Specimen.type', r.type); cc('collection.bodySite', 'Specimen.collection.bodySite', r.collection && r.collection.bodySite); }
  if (t === 'Immunization') cc('vaccineCode', 'Immunization.vaccineCode', r.vaccineCode);
  if (t === 'AllergyIntolerance') {
    cc('code', 'AllergyIntolerance.code', r.code);
    arr(r.reaction).forEach((x, i) => ccs(`reaction[${i}].manifestation`, 'AllergyIntolerance.reaction.manifestation', x && x.manifestation));
  }
  if (['MedicationStatement', 'MedicationRequest', 'MedicationAdministration'].includes(t)) {
    cc('medicationCodeableConcept', t, r.medicationCodeableConcept);
    const key = t === 'MedicationRequest' ? 'dosageInstruction' : 'dosage';
    for (const k of ['route', 'site']) arr(r[key]).forEach((d, i) => cc(`${key}[${i}].${k}`, `${t}.${key}.${k}`, d && d[k]));
  }
  return out;
}

// Every Coding in the record, wherever it sits: ICD is never stored (E-06)
function icdPaths(v, path, out) {
  if (Array.isArray(v)) v.forEach((x, i) => icdPaths(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') {
    if (isForbidden(v.system)) out.push(path);
    for (const k of Object.keys(v)) icdPaths(v[k], path ? `${path}.${k}` : k, out);
  }
  return out;
}

function validateResourceCodings(resource, { onImport } = {}) {
  const problems = [], unmapped = [];
  if (!resource || typeof resource !== 'object') return { problems, unmapped };
  const icd = icdPaths(resource, '', []);
  for (const p of icd) problems.push({ path: p, problem: 'forbidden-system', message: `${p}: ICD is never entered or stored (E-06)` });
  for (const pl of places(resource)) {
    if (icd.some(p => p.startsWith(pl.path + '.') || p === pl.path)) continue;          // already reported
    const codings = pl.cc && pl.cc.coding;
    if (!(Array.isArray(codings) && codings.length) && pl.cc && pl.cc.text) { unmapped.push(pl.path); continue; }
    const res = checkCodings({ element: pl.element, category: pl.category, onImport, codings });
    if (!res.ok) problems.push({ path: pl.path, problem: res.problem, message: `${pl.path}: ${res.problem} (element ${pl.element})` });
  }
  return { problems, unmapped };
}

module.exports = { checkCodings, validateResourceCodings, isForbidden, ruleFor, places };
