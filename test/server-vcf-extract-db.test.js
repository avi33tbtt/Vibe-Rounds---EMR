'use strict';
// S5.07b: POST /api/patients/:id/extract on a real PostgreSQL with a fake VCF. Needs EMR_TEST_ADMIN_URL.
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
test.beforeEach(() => { seen = []; answer = { body: ex['extract-response'] }; });

const Q = '?formId=hba1c&version=1';
const call = async (who, url, body) => {
  const r = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', ...(who ? { cookie: cookies[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const count = async () => Number((await pool.query('SELECT count(*) FROM emr.resource')).rows[0].count);
const REQ = ex['extract-request'];

test('extract: the response goes to VCF with formId, version and subject; VCF\'s answer comes back unchanged; nothing is stored', { skip }, async () => {
  const before = await count();
  const r = await call('doctor', '/patients/pt-dm2-a/extract' + Q, REQ);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body, ex['extract-response']);                     // demo, form, observations, skipped and bundle as VCF wrote them
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].path, '/extract');
  assert.deepStrictEqual(seen[0].query, { formId: 'hba1c', version: '1', subject: 'Patient/pt-dm2-a' });
  assert.deepStrictEqual(seen[0].body, REQ);
  assert.strictEqual(await count(), before);
});

test('extract: nothing-to-extract passes through; a refusal VCF means keeps its HTTP status and body (422 not-final)', { skip }, async () => {
  answer = { body: { demo: true, status: 'nothing-to-extract', form: { id: 'hba1c', version: 1 }, observations: [], skipped: [] } };
  const a = await call('nurse', '/patients/pt-dm2-a/extract' + Q, REQ);
  assert.strictEqual(a.status, 200);
  assert.deepStrictEqual(a.body, answer.body);
  assert.strictEqual('bundle' in a.body, false);
  answer = { code: 422, body: ex['extract-refused'] };
  const b = await call('doctor', '/patients/pt-dm2-a/extract' + Q, { ...REQ, status: 'in-progress' });
  assert.strictEqual(b.status, 422);
  assert.deepStrictEqual(b.body, ex['extract-refused']);
  answer = { code: 404, body: { error: { code: 'unknown-form', message: 'no such form' } } };
  const c = await call('doctor', '/patients/pt-dm2-a/extract?formId=nope&version=1', REQ);
  assert.strictEqual(c.status, 404);
  assert.strictEqual(c.body.error.code, 'unknown-form');
});

test('roles: doctor, nurse and viewer extract; lab and admin get 403 before the body is judged and nothing is sent; signed out is 401', { skip }, async () => {
  for (const who of ['doctor', 'nurse', 'viewer']) assert.strictEqual((await call(who, '/patients/pt-dm2-a/extract' + Q, REQ)).status, 200, who);
  const n = seen.length;
  for (const who of ['lab', 'admin']) {
    assert.strictEqual((await call(who, '/patients/pt-dm2-a/extract' + Q, REQ)).status, 403, who);
    assert.strictEqual((await call(who, '/patients/pt-dm2-a/extract' + Q, { rubbish: true })).status, 403, who);   // bad body: still 403, not 400
  }
  assert.strictEqual((await call(null, '/patients/pt-dm2-a/extract' + Q, REQ)).status, 401);
  assert.strictEqual(seen.length, n);
  const refused = (await pool.query("SELECT username FROM emr.audit_log WHERE action = 'read' AND outcome = 'refused' AND username IN ('lab','admin')")).rows;
  assert.ok(refused.length >= 4);
});

test('VCF unavailable: still 200, status unavailable with a reason, never an empty result', { skip }, async () => {
  for (const a of [{ code: 500, body: { error: 'boom' } }, { code: 200, body: { observations: [] } }, { code: 422, body: 'not an error object' }, 'hang']) {
    answer = a;
    const r = await call('doctor', '/patients/pt-dm2-a/extract' + Q, REQ);
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(Object.keys(r.body).sort(), ['reason', 'status']);
    assert.strictEqual(r.body.status, 'unavailable');
    assert.ok(r.body.reason.length > 5);
  }
});

test('bad input: unknown or entered-in-error patient, a bad query, a response about another patient or not a QuestionnaireResponse: nothing is sent', { skip }, async () => {
  assert.strictEqual((await call('doctor', '/patients/nobody/extract' + Q, REQ)).status, 404);
  assert.strictEqual((await call('doctor', '/patients/a%20b/extract' + Q, REQ)).status, 400);
  for (const q of ['', '?formId=hba1c', '?version=1', '?formId=a/b&version=1', '?formId=hba1c&version=0', '?formId=hba1c&version=1.5', '?formId=hba1c&version=1&version=2', '?formId[]=x&version=1']) {
    assert.strictEqual((await call('doctor', '/patients/pt-dm2-a/extract' + q, REQ)).status, 400, q);
  }
  const other = { ...REQ, subject: { reference: 'Patient/pt-htn-b' } };
  const r = await call('doctor', '/patients/pt-dm2-a/extract' + Q, other);                  // another patient's answers cannot be extracted here
  assert.strictEqual(r.status, 400); assert.match(r.body.error, /pt-dm2-a/);
  for (const bad of [{}, { resourceType: 'Observation' }, { ...REQ, subject: undefined }, [REQ]]) assert.strictEqual((await call('doctor', '/patients/pt-dm2-a/extract' + Q, bad)).status, 400, JSON.stringify(bad).slice(0, 40));
  const doctor = (await A.login(pool, 'doctor', PW)).user;
  await S.create(pool, doctor, { resourceType: 'Patient', id: 'pt-gone', gender: 'female', birthDate: '1980-01-01' });
  await S.markEnteredInError(pool, doctor, 'Patient', 'pt-gone', { expectedVersion: 1 });
  assert.strictEqual((await call('doctor', '/patients/pt-gone/extract' + Q, { ...REQ, subject: { reference: 'Patient/pt-gone' } })).status, 404);
  assert.strictEqual(seen.length, 0);
});

test('a response over 1,000,000 bytes is 413 VCF_BODY_TOO_LARGE and nothing is sent', { skip }, async () => {
  const big = { ...REQ, item: [{ linkId: 'note', answer: [{ valueString: 'x'.repeat(1010000) }] }] };
  const r = await call('doctor', '/patients/pt-dm2-a/extract' + Q, big);
  assert.strictEqual(r.status, 413);
  assert.strictEqual(r.body.code, 'VCF_BODY_TOO_LARGE');
  assert.match(r.body.error, /nothing was cut/i);
  assert.strictEqual(seen.length, 0);
});
