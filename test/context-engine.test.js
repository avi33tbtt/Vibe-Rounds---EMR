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

// S14.09a: the suggested pathway carries its steps, and they make the same Questionnaire the VCF route makes.
const { enginePathwayInput } = require('../src/pathways/engine-steps');
const { pathwayQuestionnaire } = require('../src/pathways/questionnaire');

test('S14.09a: the fever pathway carries its steps, with the element each records', { skip: noMarket }, () => {
  const p = evaluate(context([SN + '|386661006']), content, { demo: true }).pathways[0];
  assert.deepStrictEqual(p.steps.map((s) => s.id), ['measure', 'recheck']);
  assert.strictEqual(p.steps[1].dueWithinHours, 6);
  assert.deepStrictEqual(p.steps[1].elements.map((e) => [e.id, e.field.input]), [['core.body-temperature', 'number']]);
  assert.deepStrictEqual(p.steps[0].forms, ['core.vitals-form']);
  const q = pathwayQuestionnaire(enginePathwayInput(p));
  assert.strictEqual(q.item.length, 2);
  assert.match(q.title, /draft/i);
});

test('S14.09a: an unknown step element is listed without a field; no steps give no form', () => {
  const none = enginePathwayInput({ id: 'x', version: '0.1.0', name: 'X', draft: true, steps: null });
  assert.deepStrictEqual(none.steps, []);
  assert.throws(() => pathwayQuestionnaire(none), /no steps/);
  const one = enginePathwayInput({ id: 'x', version: '0.1.0', draft: false, steps: [{ id: 'a', label: 'A', elements: [{ id: 'gone', field: null }] }] });
  assert.deepStrictEqual([one.reviewState, one.steps], ['reviewed', [{ id: 'a', label: 'A' }]]);
});

// S25.03 (W74): the engine is publisher-aware. Content is judged one publisher at a time; results carry the publisher.
const { pick } = require('../src/context/engine');
const as = (items, publisher) => items.map((c) => ({ ...c, publisher }));
const FEVER = [SN + '|386661006'];

test('content with no publisher gives the answer it always gave (no publisher key anywhere)', { skip: noMarket }, () => {
  const r = evaluate(context(FEVER), content, { demo: true });
  assert.ok(r.elements.length > 0);
  assert.ok([...r.elements, ...r.pathways, ...r.suppressed, ...r.gaps].every((x) => !('publisher' in x)));
});

test('the same content from one named publisher gives the same suggestions, each carrying the publisher', { skip: noMarket }, () => {
  const plain = evaluate(context(FEVER), content, { demo: true });
  const named = evaluate(context(FEVER), as(content, 'lab-a'), { demo: true });
  assert.deepStrictEqual(ids(named.elements), ids(plain.elements));
  assert.deepStrictEqual(ids(named.pathways), ids(plain.pathways));
  assert.ok([...named.elements, ...named.pathways].every((x) => x.publisher === 'lab-a'));
});

test('two publishers with the same ids: two results per suggestion, never merged, never a conflict', { skip: noMarket }, () => {
  const one = evaluate(context(FEVER), content, { demo: true });
  const two = evaluate(context(FEVER), [...as(content, 'lab-a'), ...as(content, 'lab-b')], { demo: true });
  assert.strictEqual(two.status, 'ok');
  assert.deepStrictEqual(two.elements.map((x) => `${x.publisher}:${x.id}`).sort(), [...one.elements.map((x) => `lab-a:${x.id}`), ...one.elements.map((x) => `lab-b:${x.id}`)].sort());
  assert.deepStrictEqual(two.pathways.map((x) => `${x.publisher}:${x.id}`).sort(), [...one.pathways.map((x) => `lab-a:${x.id}`), ...one.pathways.map((x) => `lab-b:${x.id}`)].sort());
  assert.ok(!two.leftOut.some((x) => x.reason === 'conflict'));
  const mixed = evaluate(context(FEVER), [...content, ...as(content, 'lab-b')], { demo: true });   // unknown and lab-b side by side
  assert.strictEqual(mixed.elements.length, one.elements.length * 2);
});

test('a publisher never borrows another publisher\'s elements; its unusable content is left out in words and does not stop the others', { skip: noMarket }, () => {
  const relationsOnly = as(content.filter((c) => c.type === 'relation-set'), 'lab-a');
  const elementsOnly = content.filter((c) => c.type !== 'relation-set');
  const r = evaluate(context(FEVER), [...elementsOnly, ...relationsOnly], { demo: true });
  assert.ok(r.leftOut.some((x) => x.publisher === 'lab-a' && x.reason === 'unusable-content' && /not given/.test(x.message)));
  assert.ok(!r.elements.some((x) => x.publisher === 'lab-a'));
  // the unknown group has no relation content here, so nothing is suggested; with a good publisher beside the broken one, the good one answers
  const good = evaluate(context(FEVER), [...elementsOnly, ...relationsOnly, ...as(content, 'lab-b')], { demo: true });
  assert.strictEqual(good.status, 'ok');
  assert.ok(good.elements.length > 0 && good.elements.every((x) => x.publisher === 'lab-b'));
  assert.ok(good.leftOut.some((x) => x.publisher === 'lab-a'));
  // every group broken: the error is raised, as for one group before
  assert.throws(() => evaluate(context(FEVER), [...relationsOnly, ...as(relationsOnly, 'lab-c')], { demo: true }), /not given/);
});

test('pick: one result by id; two publishers of the same id need the publisher named, nothing is guessed', () => {
  const list = [{ id: 'a', publisher: 'lab-a' }, { id: 'a', publisher: 'lab-b' }, { id: 'b' }];
  assert.deepStrictEqual(pick(list, 'a'), { ambiguous: true, publishers: ['lab-a', 'lab-b'] });
  assert.deepStrictEqual(pick(list, 'a', 'lab-b'), { item: list[1] });
  assert.deepStrictEqual(pick(list, 'b'), { item: list[2] });
  assert.deepStrictEqual(pick(list, 'b', 'unknown'), { item: list[2] });
  assert.deepStrictEqual(pick(list, 'zzz'), { item: undefined });
  assert.deepStrictEqual(pick(list, 'a', 'lab-c'), { item: undefined });
});
