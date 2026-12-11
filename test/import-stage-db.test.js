'use strict';
// S8.12c3: POST /api/import/stage on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');

const skip = skipReason() || false;
let db, pool, srv, base; const cookies = {};
const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', 'fixtures', f), 'utf8'));
const chart = (f) => { const b = read(f); return { resourceType: 'Bundle', type: 'collection', entry: b.entry.filter((e) => !['Practitioner', 'Organization'].includes(e.resource.resourceType)) }; };
const counts = async () => Object.fromEntries(await Promise.all(['emr.resource', 'emr.current', 'emr.outbox', 'emr.import_batch', 'emr.import_item'].map(async (t) => [t, +(await pool.query(`SELECT count(*) n FROM ${t}`)).rows[0].n])));
const post = (who, body) => fetch(base + '/import/stage', { method: 'POST', headers: { 'content-type': 'application/json', ...(who ? { cookie: cookies[who] } : {}) }, body: JSON.stringify(body) });
const audits = async () => (await pool.query("SELECT role, outcome, patient_id FROM emr.audit_log WHERE action = 'chart.import' ORDER BY id")).rows;

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { importStageRoutes } = require('../src/server/import-stage');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => importStageRoutes(pool)(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ['doctor', 'nurse', 'viewer', 'lab', 'admin']) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

test('a doctor stages a good Bundle: 201, items held, no record created, one audit row', { skip }, async () => {
  const before = await counts(), a0 = (await audits()).length;
  const b = chart('pt-dm2htn-c.json');
  const r = await post('doctor', b);
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  const j = await r.json();
  assert.strictEqual(j.batch.entryCount, b.entry.length);
  const after = await counts();
  assert.strictEqual(after['emr.import_batch'], before['emr.import_batch'] + 1);
  assert.strictEqual(after['emr.import_item'], before['emr.import_item'] + b.entry.length);
  for (const t of ['emr.resource', 'emr.current', 'emr.outbox']) assert.strictEqual(after[t], before[t], t);
  const st = (await pool.query('SELECT staged_by FROM emr.import_batch WHERE id = $1', [j.batch.id])).rows[0];
  assert.strictEqual(st.staged_by, 'u-doctor');
  const a = await audits(); assert.strictEqual(a.length, a0 + 1); assert.deepStrictEqual(a.at(-1), { role: 'doctor', outcome: 'allowed', patient_id: null });
});

test('a bad Bundle is refused with every reason, nothing is stored', { skip }, async () => {
  const before = await counts();
  const b = chart('pt-htn-b.json');
  const i = b.entry.findIndex((e) => e.resource.resourceType === 'Condition');
  b.entry[i].resource.code = { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: 'I10' }] };
  b.entry.push({ resource: { resourceType: 'Practitioner', id: 'x', name: [{ family: 'Y' }] } });
  const r = await post('doctor', b);
  assert.strictEqual(r.status, 400);
  const j = await r.json();
  assert.strictEqual(j.code, 'INVALID');
  assert.ok(j.problems.length >= 2 && j.problems.some((m) => /ICD/.test(m)) && j.problems.some((m) => /Practitioner/.test(m)));
  assert.deepStrictEqual(await counts(), before);
  for (const x of [{}, [], { resourceType: 'Patient' }]) { assert.strictEqual((await post('doctor', x)).status, 400); }
  assert.deepStrictEqual(await counts(), before);
});

test('every other role and nobody signed in is refused, audited, and learns nothing', { skip }, async () => {
  const before = await counts(), a0 = (await audits()).length;
  const b = chart('pt-fever-d.json');
  for (const who of ['nurse', 'viewer', 'lab', 'admin']) {
    const r = await post(who, b); assert.strictEqual(r.status, 403, who);
    assert.strictEqual((await r.json()).problems, undefined);
    assert.strictEqual((await post(who, { bad: true })).status, 403, who + ' with a bad file gets 403, not 400');
  }
  assert.strictEqual((await post(null, b)).status, 401);
  const a = (await audits()).slice(a0);
  assert.strictEqual(a.length, 8); assert.ok(a.every((x) => x.outcome === 'refused'));
  assert.deepStrictEqual(await counts(), before);
});
