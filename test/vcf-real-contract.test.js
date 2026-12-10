'use strict';
// S5.06d1: the EMR's VCF client against a REAL VCF started with --demo. Skipped, with the reason, unless env EMR_VCF_DIR names a VCF clone.
// Run: EMR_VCF_DIR=/path/to/VCF node --test test/vcf-real-contract.test.js
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { createVcfClient } = require('../src/vcf/client');
const { startRealVcf, skipReason, RealVcfError } = require('./helpers/real-vcf');

const skip = skipReason() || false;
const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
const bundle = (id) => JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
const closed = (port) => new Promise((resolve) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); resolve(false); }); s.once('error', () => resolve(true)); });

test('a folder that is not a VCF clone gives a plain message (needs no VCF)', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'not-vcf-'));
  await assert.rejects(startRealVcf(d), (e) => e instanceof RealVcfError && /does not look like a VCF clone/.test(e.message));
  await assert.rejects(startRealVcf(path.join(d, 'missing')), (e) => e instanceof RealVcfError && /not a folder/.test(e.message));
  fs.writeFileSync(path.join(d, 'package.json'), '{}');
  fs.mkdirSync(path.join(d, 'src', 'server'), { recursive: true });
  fs.writeFileSync(path.join(d, 'src', 'server', 'app.js'), 'process.exit(3);');
  await assert.rejects(startRealVcf(d), (e) => e instanceof RealVcfError && /stopped at start-up \(exit 3\)/.test(e.message));
});

test('skip reason names the variable', () => {
  assert.match(skipReason({}), /EMR_VCF_DIR is not set/);
  assert.strictEqual(skipReason({ EMR_VCF_DIR: '/x' }), null);
});

test('a real VCF --demo starts on loopback, answers the EMR client, and is gone afterwards', { skip }, async () => {
  const vcf = await startRealVcf(process.env.EMR_VCF_DIR);
  let stopped = false;
  try {
    assert.match(vcf.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    const r = await client.suggest(bundle('pt-dm2-a'), { patientId: 'pt-dm2-a', asOf: '2026-12-08' });
    assert.notStrictEqual(r.status, 'unavailable', r.reason);
    assert.strictEqual(r.status, 'ok');
    assert.strictEqual(r.demo, true);
    assert.strictEqual(r.asOf, '2026-12-08');
  } finally { await vcf.stop(); stopped = true; }
  assert.ok(stopped);
  assert.strictEqual(await closed(vcf.port), true, 'the port is still open after stop');
  const after = await createVcfClient({ baseUrl: vcf.baseUrl, timeoutMs: 2000 }).suggest(bundle('pt-dm2-a'), { patientId: 'pt-dm2-a', asOf: '2026-12-08' });
  assert.strictEqual(after.status, 'unavailable');
});

// ---- S5.06d2a: suggest against the real VCF, Bundles built from the store (needs EMR_VCF_DIR and EMR_TEST_ADMIN_URL) ----
const http = require('node:http');
const { makeFixtureStore, skipReason: dbSkip } = require('./helpers/fixture-store');
const { buildPatientBundle } = require('../src/vcf/bundle');
const skip2 = skipReason() || dbSkip() || false;
const ASOF = '2026-12-08';
const PATIENTS = ['pt-dm2-a', 'pt-htn-b', 'pt-dm2htn-c', 'pt-fever-d'];

// A direct call to VCF, not through the EMR client: what VCF itself wrote.
const direct = (baseUrl, body, asOf, patientId) => new Promise((resolve, reject) => {
  const data = JSON.stringify(body);
  const req = http.request(baseUrl + `/suggest?asOf=${asOf}&patientId=${patientId}`, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, (res) => {
    let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => resolve({ code: res.statusCode, body: JSON.parse(t) }));
  });
  req.on('error', reject); req.end(data);
});
const ids = (r) => (r.suggestions || []).map((s) => s.formId);

test('S5.06d2a: DM2 suggests hba1c, HTN nothing, demo and reviewState as VCF wrote them', { skip: skip2 }, async () => {
  const db = await makeFixtureStore();
  let vcf = null;
  try {
    vcf = await startRealVcf(process.env.EMR_VCF_DIR);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    const answers = {};
    for (const id of PATIENTS) {
      const b = await buildPatientBundle(db.client, db.users.doctor, id);
      const r = await client.suggest(b, { patientId: id, asOf: ASOF });
      assert.strictEqual(r.status, 'ok', id + ': ' + (r.reason || ''));
      assert.strictEqual(r.asOf, ASOF);
      const d = await direct(vcf.baseUrl, b, ASOF, id);
      assert.strictEqual(d.code, 200);
      assert.deepStrictEqual(r, d.body, id + ': the EMR client changed VCF\'s answer');   // pass-through, including demo and reviewState
      answers[id] = r;
    }
    assert.deepStrictEqual(ids(answers['pt-dm2-a']), ['hba1c']);
    const s = answers['pt-dm2-a'].suggestions[0];
    assert.strictEqual(s.relationshipId, 'type-2-diabetes-signals-hba1c');
    assert.strictEqual(answers['pt-dm2-a'].demo, true);
    assert.strictEqual(s.demo, true);
    assert.strictEqual(typeof s.reviewState, 'string');
    assert.notStrictEqual(s.reviewState, 'reviewed', 'a demo relationship must not look reviewed');
    assert.deepStrictEqual(ids(answers['pt-htn-b']), [], 'no HTN to blood pressure draft exists (S5.02)');
    assert.strictEqual(answers['pt-htn-b'].status, 'ok');

    // planted fault: a different asOf changes the DM2 answer (the 2026-08-20 result is "recent" at a close date)
    const b = await buildPatientBundle(db.client, db.users.doctor, 'pt-dm2-a');
    const near = await client.suggest(b, { patientId: 'pt-dm2-a', asOf: '2026-08-25' });
    assert.notDeepStrictEqual(ids(near), ids(answers['pt-dm2-a']), 'a different asOf must change the answer');
  } finally { if (vcf) await vcf.stop(); await db.close(); }
});

test('S5.06d2a: the helper drops its database', { skip: dbSkip() || false }, async () => {
  const { Client } = require('pg');
  const db = await makeFixtureStore();
  const name = db.dbName;
  await db.close();
  const a = new Client({ connectionString: process.env.EMR_TEST_ADMIN_URL }); await a.connect();
  try { assert.strictEqual((await a.query('SELECT 1 FROM pg_database WHERE datname=$1', [name])).rowCount, 0); } finally { await a.end(); }
});

// ---- S5.06d2b: suppression by a recent result ----
const noObs = (b) => ({ ...b, entry: b.entry.filter((e) => e.resource.resourceType !== 'Observation') });
const sup = (r) => (r.suppressed || []).map((s) => s.formId);
const recency = (s) => (s.trace || []).find((t) => t.op === 'recency');

test('S5.06d2b: a recent result suppresses the suggestion, and the reason is VCF\'s own', { skip: skip2 }, async () => {
  const db = await makeFixtureStore();
  let vcf = null;
  try {
    vcf = await startRealVcf(process.env.EMR_VCF_DIR);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    const cases = [
      { id: 'pt-dm2htn-c', form: 'hba1c', rel: 'type-2-diabetes-signals-hba1c', concept: 'http://loinc.org|4548-4', days: 64 },
      { id: 'pt-fever-d', form: 'body-temperature', rel: 'fever-signals-body-temperature', concept: 'http://loinc.org|8310-5', days: 1 },
    ];
    for (const c of cases) {
      const b = await buildPatientBundle(db.client, db.users.doctor, c.id);
      const r = await client.suggest(b, { patientId: c.id, asOf: ASOF });
      assert.strictEqual(r.status, 'ok', c.id);
      assert.deepStrictEqual(ids(r), [], c.id + ': nothing is suggested');
      assert.deepStrictEqual(sup(r), [c.form], c.id + ': the form is suppressed');
      const s = r.suppressed[0];
      assert.strictEqual(s.relationshipId, c.rel);
      assert.strictEqual(s.code, 'when-false');
      const rc = recency(s);
      assert.ok(rc && rc.result === true, 'the recent result is the reason');
      assert.strictEqual(rc.concept, c.concept);
      assert.match(rc.detail, new RegExp('latest record ' + c.days + ' day'));
      assert.deepStrictEqual(r, (await direct(vcf.baseUrl, b, ASOF, c.id)).body, c.id + ': passed through unchanged');
      // planted fault: the Observation dropped from the Bundle makes the suggestion appear again
      const r2 = await client.suggest(noObs(b), { patientId: c.id, asOf: ASOF });
      assert.deepStrictEqual(ids(r2), [c.form], c.id + ': without the result the form is suggested');
      assert.deepStrictEqual(sup(r2), []);
      // planted fault: a far later asOf makes the result old, so it is no longer suppressed
      const r3 = await client.suggest(b, { patientId: c.id, asOf: '2027-12-08' });
      assert.deepStrictEqual(ids(r3), [c.form], c.id + ': an old result does not suppress');
    }
  } finally { if (vcf) await vcf.stop(); await db.close(); }
});

// ---- S5.06d2c: removal brings the suggestion back, through the store ----
const S = require('../src/store/resources');

test('S5.06d2c: marking the fever temperature entered in error brings body-temperature back', { skip: skip2 }, async () => {
  const db = await makeFixtureStore();
  let vcf = null;
  try {
    vcf = await startRealVcf(process.env.EMR_VCF_DIR);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    const ask = async (id) => client.suggest(await buildPatientBundle(db.client, db.users.doctor, id), { patientId: id, asOf: ASOF });
    const others = PATIENTS.filter((p) => p !== 'pt-fever-d');

    // before: the recent temperature suppresses the suggestion
    const beforeFever = await ask('pt-fever-d');
    assert.strictEqual(beforeFever.status, 'ok');
    assert.deepStrictEqual(ids(beforeFever), []);
    assert.deepStrictEqual(sup(beforeFever), ['body-temperature']);
    const beforeOthers = {};
    for (const id of others) beforeOthers[id] = await ask(id);
    const staleBundle = await buildPatientBundle(db.client, db.users.doctor, 'pt-fever-d');   // still holds the temperature

    // the removal goes through the store, with its own audit row
    await S.markEnteredInError(db.client, db.users.doctor, 'Observation', 'obs-temp-d-1');

    // after: a new Bundle leaves the record out, so VCF suggests the form again
    const fresh = await buildPatientBundle(db.client, db.users.doctor, 'pt-fever-d');
    assert.ok(!fresh.entry.some((e) => e.resource.id === 'obs-temp-d-1'), 'the entered-in-error record is not in the Bundle');
    assert.ok(fresh.entry.some((e) => e.resource.id === 'obs-hr-d-1'), 'the other Observation stays');
    const after = await client.suggest(fresh, { patientId: 'pt-fever-d', asOf: ASOF });
    assert.strictEqual(after.status, 'ok');
    assert.deepStrictEqual(ids(after), ['body-temperature']);
    assert.deepStrictEqual(sup(after), []);
    assert.deepStrictEqual(after, (await direct(vcf.baseUrl, fresh, ASOF, 'pt-fever-d')).body, 'passed through unchanged');
    assert.strictEqual(after.suggestions[0].relationshipId, 'fever-signals-body-temperature');

    // the other patients' answers do not change
    for (const id of others) assert.deepStrictEqual(await ask(id), beforeOthers[id], id + ': answer changed by an unrelated removal');

    // planted fault: a Bundle that kept the entered-in-error record would still suppress the form (so the test above would fail)
    const kept = await client.suggest(staleBundle, { patientId: 'pt-fever-d', asOf: ASOF });
    assert.deepStrictEqual(ids(kept), [], 'a Bundle that kept the record must not suggest the form');
    assert.deepStrictEqual(sup(kept), ['body-temperature']);
  } finally { if (vcf) await vcf.stop(); await db.close(); }
});

test('S5.06d2c: all of d2 is skipped, with its reason, when either variable is unset', () => {
  const reason = (env) => skipReason(env) || dbSkip(env);
  assert.match(reason({}), /EMR_VCF_DIR is not set/);
  assert.match(reason({ EMR_VCF_DIR: '/x' }), /EMR_TEST_ADMIN_URL is not set/);
  assert.match(reason({ EMR_TEST_ADMIN_URL: 'postgres://x' }), /EMR_VCF_DIR is not set/);
  assert.strictEqual(reason({ EMR_VCF_DIR: '/x', EMR_TEST_ADMIN_URL: 'postgres://x' }), null);
});

// ---- S5.06d3: prefill against the real VCF, compared with the examples in contracts/integration.md section 2.2 ----
const contractDoc = fs.readFileSync(path.join(__dirname, '..', 'contracts', 'integration.md'), 'utf8');
const example = (name) => JSON.parse(contractDoc.match(new RegExp('<!-- example: ' + name + ' -->\\n```json\\n([\\s\\S]*?)\\n```'))[1]);
// `response.authored` is the time VCF made the answer, so it is the one field that cannot be compared.
const noAuthored = (r) => { const c = JSON.parse(JSON.stringify(r)); if (c.response) c.response.authored = '<time>'; return c; };
const directPrefill = (baseUrl, body, formId, asOf, patientId) => new Promise((resolve, reject) => {
  const data = JSON.stringify(body);
  const req = http.request(baseUrl + `/prefill?formId=${formId}&version=1&asOf=${asOf}&patientId=${patientId}`, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, (res) => {
    let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => resolve({ code: res.statusCode, body: JSON.parse(t) }));
  });
  req.on('error', reject); req.end(data);
});
const PREFILL = [
  { patient: 'pt-dm2-a', form: 'hba1c', example: 'prefill-response', values: { hba1c: 8.2 }, obs: 'obs-a1c-latest', date: '2026-08-20' },
  { patient: 'pt-htn-b', form: 'blood-pressure', example: 'prefill-bp-response', values: { systolic: 148, diastolic: 92 }, obs: 'obs-bp-b-1', date: '2026-09-10T10:15:00+05:45' },
  { patient: 'pt-fever-d', form: 'body-temperature', example: 'prefill-temp-response', values: { 'body-temperature': 38.6 }, obs: 'obs-temp-d-1', date: '2026-12-07T14:20:00+05:45' },
];

test('S5.06d3: prefill answers equal the contract examples, with their sources', { skip: skip2 }, async () => {
  const db = await makeFixtureStore();
  let vcf = null;
  try {
    vcf = await startRealVcf(process.env.EMR_VCF_DIR);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    for (const c of PREFILL) {
      const b = await buildPatientBundle(db.client, db.users.doctor, c.patient);
      const r = await client.prefill(b, { patientId: c.patient, formId: c.form, version: 1, asOf: ASOF });
      assert.strictEqual(r.status, 'ok', c.patient + ': ' + (r.reason || ''));
      assert.deepStrictEqual(Object.fromEntries(r.prefilled.map((p) => [p.linkId, p.value])), c.values, c.form + ': values');
      for (const p of r.prefilled) {
        assert.strictEqual(p.source.observationId, c.obs);
        assert.strictEqual(p.source.date, c.date);
        assert.ok(Number.isInteger(p.source.ageDays), 'ageDays is shown with every value');
      }
      assert.deepStrictEqual(r.leftEmpty, []);
      assert.strictEqual(r.response.status, 'in-progress');
      assert.deepStrictEqual(noAuthored(r), noAuthored(example(c.example)), c.form + ': the real answer differs from the contract example (fix the contract, name the VCF commit)');
      const d = await directPrefill(vcf.baseUrl, b, c.form, ASOF, c.patient);
      assert.strictEqual(d.code, 200);
      assert.deepStrictEqual(noAuthored(r), noAuthored(d.body), c.form + ': the EMR client changed VCF\'s answer');
    }
  } finally { if (vcf) await vcf.stop(); await db.close(); }
});

test('S5.06d3: insufficient-context and left-empty pass through unchanged', { skip: skip2 }, async () => {
  const db = await makeFixtureStore();
  let vcf = null;
  try {
    vcf = await startRealVcf(process.env.EMR_VCF_DIR);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    const b = await buildPatientBundle(db.client, db.users.doctor, 'pt-dm2-a');
    // the patientId does not match the Bundle's Patient: VCF cannot judge
    const r = await client.prefill(b, { patientId: 'nobody', formId: 'hba1c', version: 1, asOf: ASOF });
    assert.strictEqual(r.status, 'insufficient-context');
    assert.ok(r.reason, 'VCF gives a reason');
    assert.deepStrictEqual(r.prefilled, []);
    assert.deepStrictEqual(r, (await directPrefill(vcf.baseUrl, b, 'hba1c', ASOF, 'nobody')).body);
    // no usable Observation: status ok, nothing prefilled, the gap named, no response
    const h = await buildPatientBundle(db.client, db.users.doctor, 'pt-htn-b');
    const e = await client.prefill(h, { patientId: 'pt-htn-b', formId: 'hba1c', version: 1, asOf: ASOF });
    assert.strictEqual(e.status, 'ok');
    assert.deepStrictEqual(e.prefilled, []);
    assert.deepStrictEqual(e.leftEmpty.map((x) => [x.linkId, x.reason]), [['hba1c', 'no-observation']]);
    assert.strictEqual(e.response, null);
    assert.deepStrictEqual(noAuthored(e), noAuthored((await directPrefill(vcf.baseUrl, h, 'hba1c', ASOF, 'pt-htn-b')).body));
  } finally { if (vcf) await vcf.stop(); await db.close(); }
});

test('S5.06d3: a changed fixture value, amended through the store, changes the answer', { skip: skip2 }, async () => {
  const db = await makeFixtureStore();
  let vcf = null;
  try {
    vcf = await startRealVcf(process.env.EMR_VCF_DIR);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    const ask = async () => client.prefill(await buildPatientBundle(db.client, db.users.doctor, 'pt-dm2-a'), { patientId: 'pt-dm2-a', formId: 'hba1c', version: 1, asOf: ASOF });
    const before = await ask();
    assert.strictEqual(before.prefilled[0].value, 8.2);
    const bundle = await buildPatientBundle(db.client, db.users.doctor, 'pt-dm2-a');
    const obs = JSON.parse(JSON.stringify(bundle.entry.find((e) => e.resource.id === 'obs-a1c-latest').resource));
    obs.valueQuantity.value = 9.1;
    await S.amend(db.client, db.users.doctor, obs);
    const after = await ask();
    assert.strictEqual(after.prefilled[0].value, 9.1, 'the amended value is prefilled');
    assert.strictEqual(after.response.item[0].answer[0].valueDecimal, 9.1);
    assert.notDeepStrictEqual(noAuthored(after), noAuthored(example('prefill-response')), 'an amended value no longer equals the contract example');
  } finally { if (vcf) await vcf.stop(); await db.close(); }
});

test('S5.06d3: the run instructions are in the contract and the README', () => {
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  for (const text of [contractDoc, readme]) {
    assert.match(text, /EMR_VCF_DIR=\S+/);
    assert.match(text, /EMR_TEST_ADMIN_URL=\S+/);
  }
  assert.match(contractDoc, /9778812/, 'the VCF commit is named');
});
