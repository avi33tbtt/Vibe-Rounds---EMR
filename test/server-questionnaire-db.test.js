'use strict';
// S5.07e2a: GET /api/patients/:id/questionnaire with the real client and a fake VCF. Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { createVcfClient } = require('../src/vcf/client');

const skip = skipReason() || false;
const FORM = { resourceType: 'Questionnaire', url: 'urn:vcf:questionnaire:hba1c', version: '1', item: [{ linkId: 'hba1c', type: 'decimal' }] };
let db, pool, srv, fake, base, answer, seen; const cookies = {};

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { vcfRoutes } = require('../src/server/vcf');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  fake = http.createServer((req, res) => {
    seen.push(`${req.method} ${req.url} ${req.headers['content-length'] || 0}`);
    res.writeHead(answer.code || 200, { 'Content-Type': 'application/json', 'X-VCF-Status': 'draft (demo)' }); res.end(JSON.stringify(answer.body));
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const client = createVcfClient({ baseUrl: 'http://127.0.0.1:' + fake.address().port, env: {} });
  srv = createApp({ pool, routes: (api) => vcfRoutes(pool, { client })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ['doctor', 'nurse', 'lab']) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); fake.closeAllConnections(); fake.close(); await pool.end(); await db.close(); });
test.beforeEach(() => { seen = []; answer = { body: FORM }; });

const get = async (who, url = '/patients/pt-dm2-a/questionnaire?formId=hba1c&version=1') => {
  const r = await fetch(base + url, { headers: { cookie: cookies[who] } });
  return { status: r.status, body: await r.json() };
};

test('doctor and nurse get the form and its status; VCF gets no body', { skip }, async () => {
  for (const who of ['doctor', 'nurse']) assert.deepStrictEqual(await get(who), { status: 200, body: { status: 'ok', formStatus: 'draft (demo)', questionnaire: FORM } });
  assert.deepStrictEqual(seen, Array(2).fill('GET /forms/hba1c/questionnaire?version=1 0'));
});

test('refused role, unknown patient and bad query send nothing', { skip }, async () => {
  assert.strictEqual((await get('lab')).status, 403);
  assert.strictEqual((await get('doctor', '/patients/nobody/questionnaire?formId=hba1c&version=1')).status, 404);
  for (const q of ['', '?formId=hba1c', '?formId=a/b&version=1', '?formId=hba1c&version=0']) {
    assert.strictEqual((await get('doctor', '/patients/pt-dm2-a/questionnaire' + q)).status, 400, q);
  }
  assert.deepStrictEqual(seen, []);
});

test('a VCF refusal keeps its status; anything else wrong is unavailable, never an empty form', { skip }, async () => {
  answer = { code: 404, body: { error: { code: 'unknown-form', message: 'no such form' } } };
  assert.deepStrictEqual(await get('doctor'), { status: 404, body: answer.body });
  for (const a of [{ code: 500, body: {} }, { body: {} }, { body: { status: 'ok' } }]) {
    answer = a;
    const r = await get('doctor');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.status, 'unavailable');
    assert.strictEqual('questionnaire' in r.body, false);
  }
});
