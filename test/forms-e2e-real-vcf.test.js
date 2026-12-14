'use strict';
// S5.07g: the whole forms path through the EMR's own HTTP routes against a REAL VCF (--demo) and a real PostgreSQL.
// Fever suggests body-temperature, DM2 suggests hba1c; each form is opened, filled, extracted, reviewed and saved, and the next /suggest no longer offers it.
// Skipped, with the reason, unless both EMR_VCF_DIR and EMR_TEST_ADMIN_URL are set (see contracts/integration.md section 2.2).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { createVcfClient } = require('../src/vcf/client');
const S = require('../src/store/resources');
const { startRealVcf, skipReason: vcfSkip } = require('./helpers/real-vcf');
const { makeFixtureStore, skipReason: dbSkip, PW } = require('./helpers/fixture-store');

const skip = vcfSkip() || dbSkip() || false;
const ASOF = '2026-12-08';   // the fixtures' own date; the clinic clock would say today
const AUTHORED = '2026-12-08T09:30:00+05:45';

async function setup() {
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { vcfRoutes } = require('../src/server/vcf');
  const db = await makeFixtureStore();
  const vcf = await startRealVcf(process.env.EMR_VCF_DIR).catch(async (e) => { await db.close(); throw e; });
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  const pool = new Pool({ connectionString: u.toString() });
  const real = createVcfClient({ baseUrl: vcf.baseUrl });
  const client = {   // the real client, with the fixtures' date
    suggestByHook: (b, o) => real.suggestByHook(b, { ...o, asOf: ASOF }),
    prefill: (b, o) => real.prefill(b, { ...o, asOf: ASOF }),
    extract: (r, o) => real.extract(r, o),
    questionnaire: (o) => real.questionnaire(o),
  };
  const srv = createApp({ pool, routes: (api) => vcfRoutes(pool, { client })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}/api`;
  const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
  const cookie = l.headers.get('set-cookie').split(';')[0];
  const call = async (path, body) => {
    const r = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const close = async () => { srv.close(); await pool.end(); await vcf.stop(); await db.close(); };
  return { db, pool, call, close };
}

const firstQuestion = (items) => { for (const i of items || []) { if (i.type !== 'group' && i.type !== 'display') return i; const f = firstQuestion(i.item); if (f) return f; } return null; };

// suggest, open, fill, extract, review, save: returns what each step said
async function fillAndSave(call, patientId, formId, typed) {
  const sug = (await call(`/patients/${patientId}/suggest`, {})).body;
  assert.strictEqual(sug.status, 'ok');
  const s = sug.suggestions.find((x) => x.formId === formId);
  assert.ok(s, `${formId} is suggested for ${patientId}`);
  const q = `?formId=${formId}&version=${s.formVersion}`;
  const form = (await call(`/patients/${patientId}/questionnaire${q}`)).body;
  assert.strictEqual(form.status, 'ok');
  const item = firstQuestion(form.questionnaire.item);
  const response = { resourceType: 'QuestionnaireResponse', questionnaire: `urn:vcf:questionnaire:${formId}|${s.formVersion}`, status: 'completed',
    subject: { reference: 'Patient/' + patientId }, authored: AUTHORED, item: [{ linkId: item.linkId, answer: [{ valueDecimal: typed }] }] };
  const ext = await call(`/patients/${patientId}/extract${q}`, response);
  assert.strictEqual(ext.status, 200, JSON.stringify(ext.body));
  assert.strictEqual(ext.body.status, 'ok');
  assert.strictEqual(ext.body.observations.length, 1);
  assert.strictEqual(ext.body.observations[0].value, typed);
  return { s, response, ext: ext.body, q, save: (reviewed) => call(`/patients/${patientId}/forms/save`, { formId, version: s.formVersion, response, reviewed }) };
}

test('S5.07g: fever to body-temperature works end to end and is not suggested twice', { skip }, async () => {
  const t = await setup();
  try {
    // the fixture already holds a recent temperature, which suppresses the form: take it out through the store, as a doctor would
    await S.markEnteredInError(t.db.client, t.db.users.doctor, 'Observation', 'obs-temp-d-1');
    const f = await fillAndSave(t.call, 'pt-fever-d', 'body-temperature', 38.6);
    assert.strictEqual(f.ext.observations[0].concept, 'http://loinc.org|8310-5');
    const before = (await t.pool.query('SELECT count(*)::int n FROM emr.resource')).rows[0].n;
    assert.strictEqual((await f.save([])).status, 400, 'nothing kept: refused');
    assert.strictEqual((await f.save(['vcf-not-in-this-extract'])).status, 409, 'an id VCF did not give: refused');
    assert.strictEqual((await t.pool.query('SELECT count(*)::int n FROM emr.resource')).rows[0].n, before, 'nothing stored by the refusals');
    const saved = await f.save([f.ext.observations[0].id]);
    assert.strictEqual(saved.status, 201, JSON.stringify(saved.body));
    assert.strictEqual((await t.pool.query('SELECT count(*)::int n FROM emr.resource')).rows[0].n, before + 3, 'response, one observation, one provenance');
    const obs = (await t.pool.query('SELECT json FROM emr.resource WHERE type = $1 AND id = $2', ['Observation', saved.body.observationIds[0]])).rows[0].json;
    assert.strictEqual(obs.valueQuantity.value, 38.6);
    const next = (await t.call('/patients/pt-fever-d/suggest', {})).body;
    assert.strictEqual(next.status, 'ok');
    assert.ok(!next.suggestions.some((x) => x.formId === 'body-temperature'), 'not suggested a second time');
    assert.ok(next.suppressed.some((x) => x.formId === 'body-temperature'), 'suppressed by the saved result');
  } finally { await t.close(); }
});

test('S5.07g: DM2 to HbA1c works the same way', { skip }, async () => {
  const t = await setup();
  try {
    const f = await fillAndSave(t.call, 'pt-dm2-a', 'hba1c', 7.6);
    assert.strictEqual(f.ext.observations[0].concept, 'http://loinc.org|4548-4');
    const saved = await f.save([f.ext.observations[0].id]);
    assert.strictEqual(saved.status, 201, JSON.stringify(saved.body));
    const next = (await t.call('/patients/pt-dm2-a/suggest', {})).body;
    assert.ok(!next.suggestions.some((x) => x.formId === 'hba1c'), 'not suggested a second time');
    assert.ok(next.suppressed.some((x) => x.formId === 'hba1c'));
  } finally { await t.close(); }
});

test('S5.07g: skipped, with its reason, when either variable is unset', () => {
  assert.match(vcfSkip({}), /EMR_VCF_DIR/);
  assert.match(dbSkip({}), /EMR_TEST_ADMIN_URL/);
});
