'use strict';
// S5.08c: the parallel test channel. The file the EMR exports, posted straight to a REAL VCF (--demo) as the VCF fill page posts a chosen file,
// gives the same answer as the EMR's own /suggest, for all four S1.05 fixtures. Skipped, with the reason, unless EMR_VCF_DIR and EMR_TEST_ADMIN_URL are set.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { createVcfClient } = require('../src/vcf/client');
const { startRealVcf, skipReason: vcfSkip } = require('./helpers/real-vcf');
const { makeFixtureStore, skipReason: dbSkip, PW } = require('./helpers/fixture-store');

const skip = vcfSkip() || dbSkip() || false;
const ASOF = '2026-12-08';   // the fixtures' own date
const PATIENTS = ['pt-dm2-a', 'pt-htn-b', 'pt-dm2htn-c', 'pt-fever-d'];

// what the fill page does: the file's own text as the body of POST /suggest (asOf and patientId added so the date is the fixtures' own)
const post = (baseUrl, text, query = '') => new Promise((resolve, reject) => {
  const req = http.request(baseUrl + '/suggest' + query, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } }, (res) => {
    let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => resolve({ code: res.statusCode, body: JSON.parse(t) }));
  });
  req.on('error', reject); req.end(text);
});

test('S5.08c: the exported file, posted straight to VCF, gives the EMR\'s own /suggest answer for all four fixtures', { skip }, async () => {
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { vcfRoutes } = require('../src/server/vcf');
  const db = await makeFixtureStore();
  let vcf = null, pool = null, srv = null;
  try {
    vcf = await startRealVcf(process.env.EMR_VCF_DIR);
    const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
    pool = new Pool({ connectionString: u.toString() });
    const real = createVcfClient({ baseUrl: vcf.baseUrl });
    const client = { suggestByHook: (b, o) => real.suggestByHook(b, { ...o, asOf: ASOF }) };
    srv = createApp({ pool, routes: (api) => vcfRoutes(pool, { client })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
    await new Promise((r) => srv.once('listening', r));
    const base = `http://127.0.0.1:${srv.address().port}/api`;
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
    const cookie = l.headers.get('set-cookie').split(';')[0];
    const answers = {};
    for (const id of PATIENTS) {
      const file = await (await fetch(`${base}/patients/${id}/export`, { headers: { cookie } })).text();         // the downloaded file, as text
      const emr = await (await fetch(`${base}/patients/${id}/suggest`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: '{}' })).json();
      const viaFile = await post(vcf.baseUrl, file, `?asOf=${ASOF}&patientId=${id}`);
      assert.strictEqual(viaFile.code, 200, id);
      assert.strictEqual(emr.status, 'ok', id);
      assert.deepStrictEqual(viaFile.body, emr, id + ': the file and the EMR channel gave different answers');
      answers[id] = { file, emr };
      // the page's own call, with no query, is accepted too (VCF then uses its own date, so only the status is compared)
      const plain = await post(vcf.baseUrl, file);
      assert.strictEqual(plain.code, 200, id + ': the fill page\'s plain call');
      assert.strictEqual(plain.body.status, 'ok', id);
    }
    // the answers are not empty in general: DM2 suggests hba1c, so the equality above is not two empty answers
    assert.deepStrictEqual(answers['pt-dm2-a'].emr.suggestions.map((s) => s.formId), ['hba1c']);
    // planted fault: a file with the recent temperature taken out must NOT give the EMR's answer for the fever patient
    const cut = JSON.parse(answers['pt-fever-d'].file);
    cut.entry = cut.entry.filter((e) => e.resource.id !== 'obs-temp-d-1');
    const differ = await post(vcf.baseUrl, JSON.stringify(cut), `?asOf=${ASOF}&patientId=pt-fever-d`);
    assert.notDeepStrictEqual(differ.body, answers['pt-fever-d'].emr, 'a changed file must give a different answer');
    assert.deepStrictEqual(differ.body.suggestions.map((s) => s.formId), ['body-temperature']);
  } finally {
    if (srv) srv.close();
    if (pool) await pool.end();
    if (vcf) await vcf.stop();
    await db.close();
  }
});

test('S5.08c: skipped, with its reason, when either variable is unset', () => {
  assert.match(vcfSkip({}), /EMR_VCF_DIR/);
  assert.match(dbSkip({}), /EMR_TEST_ADMIN_URL/);
});
