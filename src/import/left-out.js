'use strict';
// S12.18: what an import leaves out, reported and never dropped silently. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
//   splitLeftOut(bundle) -> { bundle, leftOut: { total, byType: { Type: n }, items: [{ resource: 'Type/id', reason }] (at most 200) } }
// Runs on the converted `collection` Bundle, before checkBundle. A resource is left out (not staged, not written) when
//   - its type is not a chart type of this import (Practitioner and Organization are directory records kept by the admin; Claim, ExplanationOfBenefit and the rest are not stored), or
//   - a Coding anywhere in it uses ICD (decision E-06: ICD is never stored). The whole resource is left out; no code is changed or removed. A Patient is never left out
//     for this: checkBundle refuses the file and says why.
// Text-only codes are not left out: they stay and checkBundle lists them as `unmapped`.
const { CHART_TYPES } = require('./check-bundle');
const { validateResourceCodings } = require('../store/coding');

const SHOWN = 200;
const DIRECTORY = new Set(['Practitioner', 'Organization']);

function reasonFor(r) {
  const t = r.resourceType;
  if (DIRECTORY.has(t)) return `${t} is a directory record kept by the admin; this import does not take it`;
  if (!CHART_TYPES.has(t)) return `${t} is not a chart resource type this import takes`;
  if (t === 'Patient') return null;
  const icd = validateResourceCodings(r, { onImport: true }).problems.filter((p) => p.problem === 'forbidden-system').map((p) => p.path);
  if (!icd.length) return null;
  return `ICD coding at ${icd.slice(0, 3).join(', ')}${icd.length > 3 ? ` and ${icd.length - 3} more` : ''}: ICD is never stored (E-06)`;
}

function splitLeftOut(bundle) {
  const kept = [], items = [], byType = {};
  for (const e of bundle && Array.isArray(bundle.entry) ? bundle.entry : []) {
    const r = e && e.resource;
    const why = r && typeof r === 'object' && typeof r.resourceType === 'string' ? reasonFor(r) : null;
    if (!why) { kept.push(e); continue; }
    byType[r.resourceType] = (byType[r.resourceType] || 0) + 1;
    items.push({ resource: `${r.resourceType}/${typeof r.id === 'string' ? r.id : '?'}`, reason: why });
  }
  return { bundle: { ...bundle, entry: kept }, leftOut: { total: items.length, byType, items: items.slice(0, SHOWN) } };
}

module.exports = { splitLeftOut, LEFT_OUT_SHOWN: SHOWN };
