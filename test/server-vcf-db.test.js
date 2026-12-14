'use strict';
// S5.06c: POST /api/patients/:id/suggest and /prefill on a real PostgreSQL with a fake VCF. Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');
const { createVcfClient } = require('../src/vcf/client');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
const doc = fs.readFileSync(path.join(__dirname, '..', 'contracts', 'integration.md'), 'utf8');
const ex = Object.fromEntries([...doc.matchAll(/<!-- example: ([\w-]+) -->\n```json\n([\s\S]*?)\n```/g)].map((m) => [m[1], JSON.parse(m[2])]));
const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
const fixtures = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).bundles.map((b) => JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')));
// The /suggest example as VCF's CDS Hooks answer: what a card list carries for the same result.
const X = 'com.viberounds.recommendation';
const asCards = (r, asOf) => ({ cards: (r.suggestions || []).map(({ format, ...data }) => ({ extension: { [X]: { kind: 'form', ...data } } })),
  extension: { [X]: { status: r.status, ...(r.reason === undefined ? {} : { reason: r.reason }), asOf, demo: r.demo, gaps: r.gaps || [], suppressed: r.suppressed || [], skipped: r.skipped || [] } } });
const expected = () => ({ ...ex['suggest-response'], asOf: '2026-12-09', pathways: [] });
let admin, pool, srv, base, dbName, fake, answer, seen; const cookies = {};

test.before(async () => {
  if (skip) return;
  const { Client, Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  const u = new URL(ADMIN); u.pathname = '/' + dbName;
  pool = new Pool({ connectionString: u.toString() });
  const c = await pool.connect(); await migrate(c); c.release();
  for (const role of ROLES) await A.createUser(pool, { username: role, password: PW, role });
  const doctor = (await A.login(pool, 'doctor', PW)).user;
  for (const b of fixtures) for (const e of b.entry) await S.create(pool, doctor, e.resource);
  fake = http.createServer((req, res) => {
    const chunks = []; req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const q = new URL(req.url, 'http://x');
      seen.push({ path: q.pathname, query: Object.fromEntries(q.searchParams), body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
      if (answer === 'hang') return;
      res.writeHead(answer.code || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(answer.body));
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const client = createVcfClient({ baseUrl: 'http://127.0.0.1:' + fake.address().port, timeoutMs: 1500, now: () => new Date('2026-12-08T20:00:00Z'), env: {} });
  const { vcfRoutes } = require('../src/server/vcf');
  srv = createApp({ pool, routes: (api) => vcfRoutes(pool, { client })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ROLES) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); fake.closeAllConnections(); fake.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });
test.beforeEach(() => { seen = []; answer = { body: asCards(ex['suggest-response'], '2026-12-09') }; });

const call = async (who, url) => {
  const r = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', ...(who ? { cookie: cookies[who] } : {}) } });
  return { status: r.status, body: await r.json() };
};
const count = async () => Number((await pool.query('SELECT count(*) FROM emr.resource')).rows[0].count);
const audits = async () => (await pool.query("SELECT username, action, resource_type, outcome FROM emr.audit_log WHERE action = 'read' ORDER BY id")).rows;

test('suggest: the patient\'s records go to VCF as a patient-view call with the clinic date; the answer comes back in the /suggest shape; nothing is stored', { skip }, async () => {
  const before = await count();
  const r = await call('doctor', '/patients/pt-dm2-a/suggest');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body, expected());                                   // demo and reviewState as VCF wrote them
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].path, '/cds-services/vcf-form-suggestions');
  const { context, extension, prefetch } = seen[0].body;
  assert.deepStrictEqual([context.patientId, extension[X].asOf, prefetch.patient.id], ['pt-dm2-a', '2026-12-09', 'pt-dm2-a']);
  assert.ok(prefetch.conditions.entry.length && prefetch.observations.entry.length);
  assert.strictEqual(prefetch.responses.entry.length, 0);                       // that patient's fixture has no QuestionnaireResponse
  const sent = [...prefetch.conditions.entry, ...prefetch.observations.entry];
  assert.ok(sent.every((e) => e.resource.subject.reference === 'Patient/pt-dm2-a'));
  assert.strictEqual(await count(), before);
});

test('prefill: formId and version go to VCF; the answer comes back unchanged', { skip }, async () => {
  answer = { body: ex['prefill-response'] };
  const r = await call('nurse', '/patients/pt-dm2-a/prefill?formId=hba1c&version=1');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body, ex['prefill-response']);
  assert.strictEqual(seen[0].path, '/prefill');
  assert.deepStrictEqual(seen[0].query, { formId: 'hba1c', version: '1', asOf: '2026-12-09', patientId: 'pt-dm2-a' });
});

test('roles: doctor, nurse and viewer ask; lab and admin get 403 and nothing is sent; signed out is 401', { skip }, async () => {
  for (const who of ['doctor', 'nurse', 'viewer']) assert.strictEqual((await call(who, '/patients/pt-htn-b/suggest')).status, 200, who);
  const n = seen.length;
  for (const who of ['lab', 'admin']) {
    assert.strictEqual((await call(who, '/patients/pt-htn-b/suggest')).status, 403, who);
    assert.strictEqual((await call(who, '/patients/pt-htn-b/prefill?formId=hba1c&version=1')).status, 403, who);
  }
  assert.strictEqual((await call(null, '/patients/pt-htn-b/suggest')).status, 401);
  assert.strictEqual(seen.length, n);
  const refused = (await audits()).filter((a) => a.outcome === 'refused' && ['lab', 'admin'].includes(a.username));
  assert.ok(refused.length >= 4);
});

test('VCF unavailable: still 200, status unavailable with a reason, never an empty result', { skip }, async () => {
  for (const a of [{ code: 500, body: { error: 'boom' } }, { code: 200, body: { suggestions: [] } }, 'hang']) {
    answer = a;
    const r = await call('doctor', '/patients/pt-dm2-a/suggest');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(Object.keys(r.body).sort(), ['reason', 'status']);
    assert.strictEqual(r.body.status, 'unavailable');
    assert.ok(r.body.reason.length > 5);
  }
  answer = { body: asCards({ status: 'insufficient-context', reason: 'no valid date', demo: true }, '2026-12-09') };
  const thin = (await call('doctor', '/patients/pt-fever-d/suggest')).body;       // passes through, not "unavailable"
  assert.deepStrictEqual([thin.status, thin.reason, thin.suggestions], ['insufficient-context', 'no valid date', []]);
});

test('bad input: unknown, bad or entered-in-error patient, and a bad form id or version, send nothing', { skip }, async () => {
  assert.strictEqual((await call('doctor', '/patients/nobody/suggest')).status, 404);
  assert.strictEqual((await call('doctor', '/patients/a%20b/suggest')).status, 400);
  for (const q of ['', '?formId=hba1c', '?version=1', '?formId=a/b&version=1', '?formId=hba1c&version=0', '?formId=hba1c&version=1.5', '?formId=hba1c&version=x', '?formId=hba1c&version=1&version=2', '?formId[]=x&version=1']) {
    assert.strictEqual((await call('doctor', '/patients/pt-dm2-a/prefill' + q)).status, 400, q);
  }
  const doctor = (await A.login(pool, 'doctor', PW)).user;
  const p = { resourceType: 'Patient', id: 'pt-gone', gender: 'female', birthDate: '1980-01-01' };
  await S.create(pool, doctor, p); await S.markEnteredInError(pool, doctor, 'Patient', 'pt-gone', { expectedVersion: 1 });
  assert.strictEqual((await call('doctor', '/patients/pt-gone/suggest')).status, 404);
  assert.strictEqual(seen.length, 0);
});

test('a Bundle over 1,000,000 bytes is 413 and nothing is sent', { skip }, async () => {
  const doctor = (await A.login(pool, 'doctor', PW)).user;
  const pid = 'pt-big';
  await S.create(pool, doctor, { resourceType: 'Patient', id: pid, gender: 'male', birthDate: '1970-01-01' });
  const code = { coding: [{ system: 'http://snomed.info/sct', code: '44054006', display: 'Diabetes mellitus type 2' }], text: 'x'.repeat(9000) };
  for (let i = 0; i < 120; i++) {
    await S.create(pool, doctor, { resourceType: 'Condition', id: 'big-' + i, clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] }, code, subject: { reference: 'Patient/' + pid } });
  }
  const r = await call('doctor', '/patients/' + pid + '/suggest');
  assert.strictEqual(r.status, 413);
  assert.strictEqual(r.body.code, 'VCF_BODY_TOO_LARGE');
  assert.match(r.body.error, /nothing was cut/i);
  assert.strictEqual(seen.length, 0);
});
