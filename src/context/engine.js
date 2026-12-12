'use strict';
// S14.06: what to capture and which pathway to suggest. Pure: content and context are given. PROTOTYPE. Synthetic data only. Not for clinical use.
//   evaluate(context, content, { demo }) -> { status, reason?, asOf, demo, elements, pathways, suppressed, gaps, leftOut }
//     context  buildContext(...); content  loadInstalled(...)
// S14.09a: a suggested pathway also carries its `steps` (from the installed trajectory definition): id, label, dueWithinHours, code, the elements the
//   step records (each with its input field) and the forms it names. Nothing is filled or saved here.
// The relation-set converter, matcher and `when` rules are VCF's own (vendor/vcf/, unchanged). As in VCF, a relation fires only on an
// active condition or complaint, and draft relations count only in demo mode (D-14d). A suggestion is never an order or a diagnosis.
const { relationSetToSlice } = require('../../vendor/vcf/src/market/to-slice');
const { mergeSlices } = require('../../vendor/vcf/vendor/vcc/slice');
const { match } = require('../../vendor/vcf/vendor/vcc/matcher');
const { evaluateWhen } = require('../../vendor/vcf/vendor/vcc/when');
const { fieldFor } = require('./field');

const byId = (list) => new Map(list.map((e) => [e.id, e]));

function prepare(content) {
  const of = (type) => content.filter((e) => e.type === type);
  const elements = byId(of('encyclopedia-element'));
  const pathways = byId([...of('pathway'), ...of('trajectory-definition')]);
  const trajectories = byId(of('trajectory-definition'));
  const named = Object.fromEntries([...pathways.values()].map((p) => [p.id, { version: p.version, name: p.json.name || p.json.title || p.title || p.id }]));
  const docs = Object.fromEntries([...elements.values()].map((e) => [e.id, e.json]));
  const converted = of('relation-set').map((s) => relationSetToSlice(s.json, docs, named));
  return { elements, trajectories, named, merged: mergeSlices(converted.map((c) => c.slice)), leftOut: converted.flatMap((c) => c.leftOut) };
}

// The steps of a trajectory definition, as the screen and the form need them. A step names elements and forms by id; an element not installed is
// listed with no field, never dropped, so the gap shows. An older-format pathway has no steps: null, never an empty list (D-14f).
function stepsOf(item, elements) {
  const list = item && item.json && Array.isArray(item.json.steps) ? item.json.steps : null;
  if (!list) return null;
  return list.map((st) => ({
    id: st.id, label: st.label,
    ...(Number.isInteger(st.dueWithinHours) ? { dueWithinHours: st.dueWithinHours } : {}),
    ...(st.code ? { code: st.code } : {}),
    elements: (st.elements || []).map((id) => { const e = elements.get(id); return e ? { id, name: e.json.name, field: fieldFor(e.json) } : { id, name: id, field: null }; }),
    forms: [...(st.forms || [])]
  }));
}

function evaluate(context, content, { demo = false } = {}) {
  const res = { status: 'ok', asOf: (context && context.asOf) || null, demo, elements: [], pathways: [], suppressed: [], gaps: [], leftOut: [] };
  if (!context || context.status !== 'ok') return { ...res, status: 'insufficient-context', reason: (context && context.reason) || 'the record could not be read' };
  const { elements, trajectories, named, merged, leftOut } = prepare(content);
  if (!merged.relations.length) return { ...res, status: 'unavailable', reason: 'no relation content is installed' };
  res.leftOut = [...leftOut, ...merged.conflicts.map((c) => ({ id: c.id || c.kind, reason: 'conflict' }))];

  const items = [...context.triggers.map((id) => ({ type: 'Condition', concepts: [id] })),
    ...Object.entries(context.observations).map(([id, o]) => ({ type: 'Observation', concepts: [id], date: o.date }))];
  const found = match(merged, items, { demo, asOf: context.asOf, responses: context.responses });

  const codes = new Map(merged.concepts.map((c) => [c.element, c.codes.map((x) => `${x.system}|${x.code}`)]));
  const relations = byId(merged.relations);
  const fired = (id) => (codes.get(relations.get(id).from.id) || []).some((c) => context.triggers.includes(c));
  const why = (ids) => ({ relations: ids, because: [...new Set(ids.map((id) => relations.get(id).from.id))].sort(),
    draft: ids.some((id) => relations.get(id).reviewStatus !== 'reviewed') });

  for (const result of found.results.filter((r) => r.kind === 'suggested')) {
    const ids = result.relations.filter(fired);
    if (!ids.length) continue;
    const [kind, id] = result.target.split(':');
    const missing = new Set();
    for (const rel of ids.map((x) => relations.get(x)).filter((x) => x.when)) {
      for (const t of evaluateWhen(rel.when, { asOf: context.asOf, observations: context.observations, responses: context.responses }).trace) {
        if (t.concept && !context.observations[t.concept]) missing.add(t.concept);
      }
    }
    if (kind === 'element') {
      const e = elements.get(id);
      res.elements.push({ id, version: e.version, name: e.json.name, field: fieldFor(e.json), missing: [...missing].sort(), ...why(ids) });
    } else if (kind === 'pathway') res.pathways.push({ id, ...named[id], steps: stepsOf(trajectories.get(id), elements), missing: [...missing].sort(), ...why(ids) });
  }
  const own = (x) => fired(x.relation);
  res.suppressed = found.suppressed.filter(own).map((x) => ({ relation: x.relation, target: x.target, trace: x.trace }));
  res.gaps = found.gaps.filter(own).map((x) => ({ relation: x.relation, target: x.target, trace: x.trace }));
  return res;
}

module.exports = { evaluate };
