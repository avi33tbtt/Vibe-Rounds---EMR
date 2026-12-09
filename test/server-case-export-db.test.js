'use strict';
// S5.08a: GET /api/patients/:id/export on a real PostgreSQL (no VCF needed). Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { buildPatientBundle } = require('../src/vcf/bundle');

const skip = skipReason() || false;
let db, pool, srv, base; const cookies = {};

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { vcfRoutes } = require('../src/server/vcf');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => vcfRoutes(pool, { client: {} })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ['doctor', 'nurse', 'viewer', 'lab', 'admin']) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const get = (who, id) => fetch(`${base}/patients/${id}/export`, { headers: who ? { cookie: cookies[who] } : {} });
const audits = async (action) => (await pool.query('SELECT role, outcome, patient_id FROM emr.audit_log WHERE action = $1 ORDER BY id', [action])).rows;

test('doctor and nurse get the same Bundle that /suggest sends, as a file, with one audit row each', { skip }, async () => {
  for (const who of ['doctor', 'nurse']) {
    const r = await get(who, 'pt-fever-d');
    assert.strictEqual(r.status, 200);
    assert.match(r.headers.get('content-type'), /^application\/fhir\+json/);
    assert.strictEqual(r.headers.get('content-disposition'), 'attachment; filename="case-pt-fever-d.json"');
    assert.strictEqual(r.headers.get('cache-control'), 'no-store');
    const body = await r.json();
    assert.deepStrictEqual(body, await buildPatientBundle(pool, db.users[who], 'pt-fever-d'));
    assert.strictEqual(body.resourceType, 'Bundle');
    assert.strictEqual(body.entry[0].resource.resourceType, 'Patient');
    // planted fault: another patient's Bundle must not equal it
    assert.notDeepStrictEqual(body, await buildPatientBundle(pool, db.users[who], 'pt-dm2-a'));
  }
  const rows = (await audits('case.export')).filter((x) => x.outcome === 'allowed');
  assert.deepStrictEqual(rows.map((x) => [x.role, x.patient_id]), [['doctor', 'pt-fever-d'], ['nurse', 'pt-fever-d']]);
});

test('other roles and signed-out callers get nothing, and the refusals are audited', { skip }, async () => {
  for (const who of ['viewer', 'lab', 'admin']) {
    const r = await get(who, 'pt-fever-d');
    assert.strictEqual(r.status, 403, who);
    assert.ok(!/Bundle|entry|resource/.test(await r.text()), who + ': no record in the refusal');
  }
  assert.strictEqual((await get(null, 'pt-fever-d')).status, 401);
  const refused = (await audits('case.export')).filter((x) => x.outcome === 'refused').map((x) => x.role);
  assert.deepStrictEqual(refused, ['viewer', 'lab', 'admin']);
});

test('an unknown patient is 404 and a bad id is 400', { skip }, async () => {
  assert.strictEqual((await get('doctor', 'pt-nobody')).status, 404);
  assert.strictEqual((await get('doctor', 'bad%20id')).status, 400);
});

test('S5.08a: skipped, with its reason, when the database variable is unset', () => {
  assert.match(skipReason({}), /EMR_TEST_ADMIN_URL/);
});
