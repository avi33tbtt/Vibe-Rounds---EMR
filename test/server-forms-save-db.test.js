'use strict';
// S5.07d2: POST /api/patients/:id/forms/save on a real PostgreSQL with a fake VCF client. Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');

const skip = skipReason() || false;
const doc = fs.readFileSync(path.join(__dirname, '..', 'contracts', 'integration.md'), 'utf8');
const ex = Object.fromEntries([...doc.matchAll(/<!-- example: ([\w-]+) -->\n```json\n([\s\S]*?)\n```/g)].map((m) => [m[1], JSON.parse(m[2])]));
const REQ = ex['extract-request'], OUT = ex['extract-response'];
const KEPT = OUT.observations[0].id;
// the contract example with a second observation, which the doctor drops
const first = OUT.bundle.entry[0].resource;
const TWO = { ...OUT, bundle: { ...OUT.bundle, entry: [...OUT.bundle.entry, { resource: { ...first, id: 'vcf-dropped', valueQuantity: { ...first.valueQuantity, value: 99 } } }] } };
let db, pool, srv, base, answer; const cookies = {};

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { vcfRoutes } = require('../src/server/vcf');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  const client = { extract: async () => answer };
  srv = createApp({ pool, routes: (api) => vcfRoutes(pool, { client })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ['doctor', 'nurse', 'viewer']) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });
test.beforeEach(() => { answer = TWO; });

const body = (extra) => ({ formId: 'hba1c', version: 1, response: REQ, reviewed: [KEPT], ...extra });
const save = async (who, b) => {
  const r = await fetch(base + '/patients/pt-dm2-a/forms/save', { method: 'POST', headers: { 'content-type': 'application/json', cookie: cookies[who] }, body: JSON.stringify(b) });
  return { status: r.status, body: await r.json() };
};
const totals = async () => (await pool.query('SELECT (SELECT count(*) FROM emr.resource)::int r, (SELECT count(*) FROM emr.form_capture)::int f')).rows[0];
const stored = async (type, id) => (await pool.query('SELECT json FROM emr.resource WHERE type = $1 AND id = $2', [type, id])).rows[0].json;

test('only the kept observation is saved, with the response, one Provenance and the capture', { skip }, async () => {
  const before = await totals();
  const r = await save('doctor', body());
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  assert.deepStrictEqual(await totals(), { r: before.r + 3, f: before.f + 1 });
  assert.strictEqual(r.body.observationIds.length, 1);
  const obs = await stored('Observation', r.body.observationIds[0]);
  assert.notStrictEqual(obs.id, KEPT);
  assert.strictEqual(obs.valueQuantity.value, 7.6);
  assert.deepStrictEqual(obs.derivedFrom, [{ reference: 'QuestionnaireResponse/' + r.body.responseId }]);
  const prov = await stored('Provenance', r.body.provenanceId);
  assert.deepStrictEqual(prov.target.map((t) => t.reference), ['Patient/pt-dm2-a', 'Observation/' + obs.id]);
});

test('nothing is stored on a refused, unreviewed or failed save', { skip }, async () => {
  const before = await totals();
  assert.strictEqual((await save('nurse', body())).status, 403);
  assert.strictEqual((await save('viewer', body())).status, 403);
  for (const bad of [{ reviewed: [] }, { reviewed: undefined }, { reviewed: [KEPT, KEPT] }, { version: '1' }, { observations: [] }]) {
    assert.strictEqual((await save('doctor', body(bad))).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual((await save('doctor', body({ reviewed: ['vcf-unknown'] }))).status, 409);
  // an uncoded second observation breaks the coding rules: the response and the good observation are not written either
  answer = { ...TWO, bundle: { ...TWO.bundle, entry: [TWO.bundle.entry[0], { resource: { ...first, id: 'vcf-bad', code: { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: 'E11' }] } } }] } };
  assert.strictEqual((await save('doctor', body({ reviewed: [KEPT, 'vcf-bad'] }))).status, 400);
  for (const a of [{ status: 'unavailable', reason: 'VCF did not answer' }, { status: 'nothing-to-extract' }]) {
    answer = a;
    assert.deepStrictEqual(await save('doctor', body()), { status: 200, body: a });
  }
  answer = { status: 'refused', httpStatus: 422, error: ex['extract-refused'].error };
  assert.strictEqual((await save('doctor', body())).status, 422);
  assert.deepStrictEqual(await totals(), before);
});
