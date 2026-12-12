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

test('S12.18: an ICD-coded resource and a Practitioner are left out and listed; the rest is staged', { skip }, async () => {
  const b = chart('pt-htn-b.json');
  const i = b.entry.findIndex((e) => e.resource.resourceType === 'Condition');
  b.entry[i].resource.code = { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: 'I10' }] };
  b.entry.push({ resource: { resourceType: 'Practitioner', id: 'x', name: [{ family: 'Y' }] } });
  const r = await post('doctor', b);
  assert.strictEqual(r.status, 201);
  const j = await r.json();
  assert.strictEqual(j.leftOut.total, 2);
  assert.ok(j.leftOut.items.some((m) => /ICD/.test(m.reason)) && j.leftOut.items.some((m) => /Practitioner/.test(m.resource)));
  assert.strictEqual(j.batch.entryCount, b.entry.length - 2, 'the left-out items are not staged');
});

test('a bad Bundle is refused with every reason, nothing is stored', { skip }, async () => {
  const before = await counts();
  const b = chart('pt-htn-b.json');
  const o = b.entry.find((e) => e.resource.resourceType === 'Condition');
  b.entry.push(JSON.parse(JSON.stringify(o)));                                                          // the same Condition twice
  const w = b.entry.find((e) => e.resource.resourceType === 'Observation') || b.entry.find((e) => e.resource.resourceType === 'Encounter');
  w.resource.subject = { reference: 'Patient/someone-else' };                                           // refers to another patient
  const r = await post('doctor', b);
  assert.strictEqual(r.status, 400);
  const j = await r.json();
  assert.strictEqual(j.code, 'INVALID');
  assert.ok(j.problems.length >= 2 && j.problems.some((m) => /more than once/.test(m)) && j.problems.some((m) => /not the Patient in the Bundle/.test(m)), JSON.stringify(j.problems));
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

// ---- S8.12d2: list, accept, reject through HTTP ----
const call = (who, method, url) => fetch(base + url, { method, headers: { ...(who ? { cookie: cookies[who] } : {}), ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) }, body: method === 'POST' ? '{}' : undefined });

test('a doctor lists batches and items, accepts and rejects through HTTP; records appear only after accept', { skip }, async () => {
  const b = chart('pt-htn-b.json');
  const batchId = (await (await post('doctor', b)).json()).batch.id;
  const list = await (await call('doctor', 'GET', '/import/batches')).json();
  const mine = list.batches.find((x) => x.id === batchId);
  assert.ok(mine && mine.staged === b.entry.length && mine.accepted === 0 && mine.rejected === 0);
  assert.strictEqual(list.batches[0].id, batchId, 'newest first');
  const items = (await (await call('doctor', 'GET', `/import/batches/${batchId}/items`)).json()).items;
  assert.strictEqual(items.length, b.entry.length);
  const pat = items.find((x) => x.type === 'Patient'), other = items.find((x) => x.type !== 'Patient');
  const before = await counts();
  assert.strictEqual((await call('doctor', 'POST', `/import/batches/${batchId}/items/${other.entry}/accept`)).status, 409);   // Patient first
  assert.deepStrictEqual(await counts(), before);
  const a = await call('doctor', 'POST', `/import/batches/${batchId}/items/${pat.entry}/accept`);
  assert.strictEqual(a.status, 200);
  const aj = await a.json(); assert.ok(aj.id.startsWith('imp-') && aj.type === 'Patient');
  assert.strictEqual((await pool.query("SELECT count(*) n FROM emr.current WHERE type = 'Patient' AND id = $1", [aj.id])).rows[0].n, '1');
  assert.strictEqual((await call('doctor', 'POST', `/import/batches/${batchId}/items/${pat.entry}/accept`)).status, 409);   // once
  const rj = await call('doctor', 'POST', `/import/batches/${batchId}/items/${other.entry}/reject`);
  assert.strictEqual(rj.status, 200); assert.strictEqual((await rj.json()).id, other.id);
  assert.strictEqual((await call('doctor', 'POST', `/import/batches/${batchId}/items/${other.entry}/accept`)).status, 409);
  const after = (await (await call('doctor', 'GET', '/import/batches')).json()).batches.find((x) => x.id === batchId);
  assert.ok(after.accepted === 1 && after.rejected === 1 && after.staged === b.entry.length - 2);
  assert.strictEqual((await call('doctor', 'GET', '/import/batches/999999/items')).status, 404);
  assert.strictEqual((await call('doctor', 'POST', `/import/batches/${batchId}/items/9999/accept`)).status, 404);
  assert.strictEqual((await call('doctor', 'GET', '/import/batches/abc/items')).status, 400);
  assert.strictEqual((await call('doctor', 'POST', `/import/batches/${batchId}/items/x/accept`)).status, 400);
});

test('other roles and nobody signed in cannot list, read, accept or reject; each refusal is audited', { skip }, async () => {
  const batchId = (await (await post('doctor', chart('pt-fever-d.json'))).json()).batch.id;
  const before = await counts(), a0 = (await audits()).length;
  const urls = [['GET', '/import/batches'], ['GET', `/import/batches/${batchId}/items`], ['POST', `/import/batches/${batchId}/items/0/accept`], ['POST', `/import/batches/${batchId}/items/0/reject`]];
  for (const who of ['nurse', 'viewer', 'lab', 'admin']) for (const [m, u] of urls) assert.strictEqual((await call(who, m, u)).status, 403, who + ' ' + m + ' ' + u);
  for (const [m, u] of urls) assert.strictEqual((await call(null, m, u)).status, 401);
  const a = (await audits()).slice(a0);
  assert.strictEqual(a.length, 16); assert.ok(a.every((x) => x.outcome === 'refused'));
  assert.deepStrictEqual(await counts(), before);
});
