'use strict';
// S6.12b: POST /api/patients/:id/signals on a real PostgreSQL with a fake VCC. Needs EMR_TEST_ADMIN_URL.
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
const { createVccClient } = require('../src/vcc/client');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
const good = { format: 'vcc-fhir/signals-response/1', demo: true, signals: [{ ruleId: 'r1', ruleStatus: 'draft' }], explanations: { r1: 'Draft rule' }, insufficient: [], readOnly: true };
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
  const client = createVccClient({ baseUrl: 'http://127.0.0.1:' + fake.address().port, timeoutMs: 1500, now: () => new Date('2026-12-08T20:00:00Z'), env: {} });
  const { vccRoutes } = require('../src/server/vcc');
  srv = createApp({ pool, routes: (api) => vccRoutes(pool, { client })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ROLES) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); fake.closeAllConnections(); fake.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });
test.beforeEach(() => { seen = []; answer = { body: good }; });

const call = async (who, url) => {
  const r = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', ...(who ? { cookie: cookies[who] } : {}) } });
  return { status: r.status, body: await r.json() };
};
const count = async () => Number((await pool.query('SELECT count(*) FROM emr.resource')).rows[0].count);
const audits = async () => (await pool.query("SELECT username, action, resource_type, outcome FROM emr.audit_log WHERE action = 'read' ORDER BY id")).rows;

test('the Bundle with the medicines goes to VCC; the answer comes back unchanged; nothing is stored', { skip }, async () => {
  const doctor = (await A.login(pool, 'doctor', PW)).user;
  const med = (id) => ({ resourceType: 'MedicationStatement', id, status: 'active', subject: { reference: 'Patient/pt-dm2-a' },
    medicationCodeableConcept: { coding: [{ system: 'http://www.nlm.nih.gov/research/umls/rxnorm', code: '6809', display: 'metformin' }] } });
  await S.create(pool, doctor, med('med-kept'));
  await S.create(pool, doctor, med('med-wrong'));
  await S.markEnteredInError(pool, doctor, 'MedicationStatement', 'med-wrong', { expectedVersion: 1 });
  const before = await count();
  const r = await call('doctor', '/patients/pt-dm2-a/signals');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body, { status: 'ok', answer: good });
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].path, '/signals');
  assert.deepStrictEqual(seen[0].query, { asOf: '2026-12-09' });
  const meds = seen[0].body.entry.map((e) => e.resource).filter((x) => x.resourceType === 'MedicationStatement');
  assert.deepStrictEqual(meds.map((x) => x.id), ['med-kept', 'med-metformin-a']);   // the fixture's own, and not the one entered in error
  assert.ok(seen[0].body.entry.every((e) => e.resource.id === 'pt-dm2-a' || JSON.stringify(e.resource).includes('Patient/pt-dm2-a')));
  assert.strictEqual(await count(), before);
});

test('roles as suggest: lab and admin get 403 and nothing is sent; signed out is 401; unknown patient is 404', { skip }, async () => {
  for (const who of ['doctor', 'nurse', 'viewer']) assert.strictEqual((await call(who, '/patients/pt-htn-b/signals')).status, 200, who);
  const n = seen.length;
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, '/patients/pt-htn-b/signals')).status, 403, who);
  assert.strictEqual((await call(null, '/patients/pt-htn-b/signals')).status, 401);
  assert.strictEqual((await call('doctor', '/patients/nobody/signals')).status, 404);
  assert.strictEqual(seen.length, n);
});

test('VCC unavailable: 200 unavailable with a reason, never an empty signal list', { skip }, async () => {
  for (const a of [{ code: 500, body: { error: 'setup-damaged' } }, { body: { signals: [] } }, 'hang']) {
    answer = a;
    const r = await call('doctor', '/patients/pt-dm2-a/signals');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(Object.keys(r.body).sort(), ['reason', 'status']);
    assert.strictEqual(r.body.status, 'unavailable');
  }
});
