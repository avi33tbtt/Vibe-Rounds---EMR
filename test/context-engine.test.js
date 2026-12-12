'use strict';
// S14.06: engine. Needs EMR_MARKET_DIR (a Marketplace clone); the parity test also EMR_VCF_DIR. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { installContent, loadInstalled } = require('../src/context/content');
const { buildContext } = require('../src/context/builder');
const { evaluate } = require('../src/context/engine');

const market = process.env.EMR_MARKET_DIR, vcf = process.env.EMR_VCF_DIR;
const noMarket = market ? false : 'EMR_MARKET_DIR is not set: no Marketplace content';
const SN = 'http://snomed.info/sct', LN = 'http://loinc.org';
let content, tmp;
test.before(() => {
  if (!market) return;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-engine-'));
  installContent(market, path.join(tmp, 'installed'));
  content = loadInstalled(path.join(tmp, 'installed'));
});
test.after(() => { if (tmp) fs.rmSync(tmp, { recursive: true }); });

const context = (triggers, observations = {}) => ({ status: 'ok', asOf: '2026-12-13', triggers, observations, responses: [] });
const temperature = (date) => ({ [LN + '|8310-5']: { date, value: 38.6 } });
const ids = (list) => list.map((x) => x.id);

test('fever asks for a temperature and the fever pathway', { skip: noMarket }, () => {
  const r = evaluate(context([SN + '|386661006']), content, { demo: true });
  assert.deepStrictEqual(ids(r.elements), ['core.body-temperature']);
  assert.strictEqual(r.elements[0].field.input, 'number');
  assert.deepStrictEqual(r.elements[0].because, ['core.fever']);
  assert.deepStrictEqual(ids(r.pathways), ['core.fever-trajectory']);
  assert.strictEqual(r.elements[0].draft, true);
});

test('a recent temperature is not asked again; drafts are hidden outside demo mode; no trigger, nothing', { skip: noMarket }, () => {
  const recent = evaluate(context([SN + '|386661006'], temperature('2026-12-12T10:00:00+05:45')), content, { demo: true });
  assert.deepStrictEqual(ids(recent.elements), []);
  assert.deepStrictEqual(recent.suppressed.map((x) => x.target), ['element:core.body-temperature']);
  const off = evaluate(context([SN + '|386661006']), content);
  assert.deepStrictEqual([off.elements, off.pathways], [[], []]);
  const none = evaluate(context([], temperature('2026-01-01')), content, { demo: true });
  assert.deepStrictEqual([none.elements, none.pathways], [[], []]);
  assert.strictEqual(evaluate(context([]), [], { demo: true }).status, 'unavailable');
});

// Every pack's generated cases: the engine must answer as the case says.
const packs = () => fs.readdirSync(path.join(market, 'packs'));
function* cases() {
  for (const pack of packs()) {
    const dir = path.join(market, 'packs', pack, 'cases', 'generated');
    const sets = (JSON.parse(fs.readFileSync(path.join(market, 'packs', pack, 'pack.json'), 'utf8')).parts.relations || []).map((r) => r.id);
    const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
    for (const c of index.cases) {
      const bundle = JSON.parse(fs.readFileSync(path.join(dir, c.file), 'utf8'));
      const patientId = bundle.entry.find((e) => e.resource.resourceType === 'Patient').resource.id;
      yield { pack, name: c.file, expected: c.expected, sets, context: buildContext(bundle, { patientId, asOf: index.asOf }) };
    }
  }
}
const relationsOf = (r) => [...r.elements, ...r.pathways].flatMap((x) => x.relations).sort();

test('the generated cases of every pack', { skip: noMarket }, () => {
  let n = 0;
  for (const c of cases()) {
    // A case is about its own pack's relation sets. A pack without one (CKD and HTN today) cannot suggest anything.
    const own = content.filter((e) => e.type !== 'relation-set' || c.sets.includes(e.id));
    const r = evaluate(c.context, own, { demo: true });
    const suggests = c.sets.length > 0 && c.expected === 'suggested';
    // "not-suggested" is about the measurement: it is recent. A pathway relation has no recency rule and may still show.
    if (c.expected === 'not-suggested') assert.deepStrictEqual(ids(r.elements), [], c.name);
    else assert.strictEqual(relationsOf(r).length > 0, suggests, c.name + ' ' + JSON.stringify(relationsOf(r)));
    n++;
  }
  assert.strictEqual(n, packs().length * 4);
});

test('parity: the same answers as VCF on those cases', { skip: noMarket || (vcf ? false : 'EMR_VCF_DIR is not set') }, () => {
  const load = (f) => require(path.resolve(vcf, f));
  const { relationSetToSlice } = load('src/market/to-slice');
  const { loadSlices, INSTALLED } = load('src/slices/source');
  const { suggestFromSlices } = load('src/slices/suggest');
  const of = (type) => content.filter((e) => e.type === type);
  const elements = Object.fromEntries(of('encyclopedia-element').map((e) => [e.id, e.json]));
  const pathways = Object.fromEntries([...of('pathway'), ...of('trajectory-definition')].map((p) => [p.id, { version: p.version, name: p.id }]));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-parity-'));
  try {
    const slices = of('relation-set').map((s) => relationSetToSlice(s.json, elements, pathways).slice);
    slices.forEach((s) => fs.writeFileSync(path.join(dir, s.id + '.slice.json'), JSON.stringify(s)));
    fs.writeFileSync(path.join(dir, 'installed.json'), JSON.stringify({ format: INSTALLED, slices: slices.map((s) => s.id),
      activated: slices.flatMap((s) => s.relations.filter((r) => r.relationType === 'signals').map((r) => r.id)) }));
    // one stand-in form per element that has one, so VCF can name what it would ask for
    const concepts = (id) => (elements[id].anchor.codes || []).map((c) => `${c.system}|${c.code}`);
    const forms = slices.flatMap((s) => s.relations).filter((r) => r.relationType === 'signals' && r.to.kind === 'element')
      .map((r) => r.to.id).filter((id, i, all) => all.indexOf(id) === i).map((id) => ({ id: id.replace(/\./g, '-'), version: 1, status: 'draft', contextConcepts: concepts(id) }));
    const loaded = loadSlices({ dir, forms, demo: true });
    let compared = 0;
    for (const c of cases()) {
      const theirs = suggestFromSlices(c.context, loaded, { forms, demo: true });
      const expected = [...theirs.suggestions, ...theirs.pathways].map((x) => x.relationshipId).sort();
      assert.deepStrictEqual(relationsOf(evaluate(c.context, content, { demo: true })), expected, c.name);
      compared += expected.length;
    }
    assert.ok(compared > 0, 'VCF suggested something to compare');
  } finally { fs.rmSync(dir, { recursive: true }); }
});
