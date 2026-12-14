'use strict';
// S20.05e2: the EMR's VCF client asking through CDS Hooks. The real-VCF test is skipped, with the reason, unless env EMR_VCF_DIR names a VCF clone.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createVcfClient, VcfRequestError } = require('../src/vcf/client');
const { startRealVcf, skipReason } = require('./helpers/real-vcf');

const X = 'com.viberounds.recommendation';
const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
const bundle = (id) => JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));

async function mock(status, answer, run) {
  let seen;
  const s = http.createServer((req, res) => {
    let t = ''; req.on('data', (d) => { t += d; });
    req.on('end', () => { seen = { url: req.url, body: JSON.parse(t) }; res.writeHead(status); res.end(JSON.stringify(answer)); });
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  try { return await run(createVcfClient({ baseUrl: `http://127.0.0.1:${s.address().port}` }), () => seen); } finally { s.close(); }
}
const top = { [X]: { status: 'insufficient-context', reason: 'why', asOf: '2026-12-15', demo: false, gaps: [], suppressed: [], skipped: [] } };

test('asks patient-view with the prefetch cut from the Bundle, and keeps insufficient-context', async () => {
  await mock(200, { cards: [], extension: top }, async (client, seen) => {
    const r = await client.suggestByHook(bundle('pt-fever-d'), { patientId: 'pt-fever-d', asOf: '2026-12-15' });
    assert.deepStrictEqual([r.status, r.reason, r.suggestions, r.pathways], ['insufficient-context', 'why', [], []]);
    const { url, body } = seen();
    assert.strictEqual(url.split('?')[0], '/cds-services/vcf-form-suggestions');
    assert.deepStrictEqual([body.hook, body.context.patientId, body.prefetch.patient.id], ['patient-view', 'pt-fever-d', 'pt-fever-d']);
    assert.deepStrictEqual(body.extension[X], { asOf: '2026-12-15' });
    assert.ok(body.prefetch.observations.entry.every((e) => e.resource.resourceType === 'Observation'));
  });
});

test('an answer or a card without the data is unavailable, never a shorter list; 412 too', async () => {
  const card = { extension: { [X]: { kind: 'order', relationshipId: 'r', text: 't', demo: false } } };
  for (const [code, answer] of [[200, { cards: [] }], [200, { cards: [{ summary: 's' }], extension: top }], [200, { cards: [card], extension: top }], [412, { error: {} }]]) {
    await mock(code, answer, async (client) => {
      const r = await client.suggestByHook(bundle('pt-fever-d'), { patientId: 'pt-fever-d' });
      assert.strictEqual(r.status, 'unavailable', JSON.stringify(answer));
    });
  }
});

test('an answer judged on another date than the one sent is unavailable', async () => {
  await mock(200, { cards: [], extension: top }, async (client) => {
    const r = await client.suggestByHook(bundle('pt-fever-d'), { patientId: 'pt-fever-d', asOf: '2026-12-08' });
    assert.deepStrictEqual([r.status, /date/.test(r.reason)], ['unavailable', true]);
  });
});

test('a Bundle without that patient is refused before anything is sent', () => {
  assert.throws(() => createVcfClient().suggestByHook(bundle('pt-fever-d'), { patientId: 'someone-else' }), VcfRequestError);
});

test('a real VCF gives the same result through CDS Hooks as through /suggest', { skip: skipReason() || false }, async () => {
  const vcf = await startRealVcf(process.env.EMR_VCF_DIR);
  try {
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    // VCF's own "fever, no temperature" record: the EMR's fever fixture has a day-old temperature, so it is suppressed there.
    const noTemp = JSON.parse(fs.readFileSync(path.join(process.env.EMR_VCF_DIR, 'fixtures', 'demo', 'demo-1-fever-no-temperature.json'), 'utf8'));
    const cases = [...['pt-fever-d', 'pt-dm2-a', 'pt-htn-b', 'pt-dm2htn-c'].map((id) => [id, bundle(id)]),
      [noTemp.entry.find((e) => e.resource.resourceType === 'Patient').resource.id, noTemp]];
    const forms = [];
    for (const [id, records] of cases) {
      const hook = await client.suggestByHook(records, { patientId: id, asOf: '2026-12-08' });
      assert.notStrictEqual(hook.status, 'unavailable', hook.reason);
      assert.deepStrictEqual(hook, await client.suggest(records, { patientId: id, asOf: hook.asOf }), id);
      forms.push(...hook.suggestions.map((x) => x.formId));
    }
    assert.ok(forms.includes('body-temperature') && forms.includes('hba1c'), 'the compared lists are not empty: ' + forms.join(', '));
  } finally { await vcf.stop(); }
});
