'use strict';
// S8.12d3 (E7.1): the round trip on a real PostgreSQL. Export a chart (S8.12a), stage it (S8.12c), accept every item (S8.12d) into a NEW patient, export that,
// and compare: the same records apart from ids, references and the version stamp, one import Provenance for each. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { newId } = require('../src/store/import-staging');

const skip = skipReason() || false;
let db, pool, srv, base, doctor;
test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { fhirExportRoutes } = require('../src/server/fhir-export');
  const { importStageRoutes } = require('../src/server/import-stage');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => { fhirExportRoutes(pool)(api); importStageRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
  doctor = l.headers.get('set-cookie').split(';')[0];
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const get = async (url) => { const r = await fetch(base + url, { headers: { cookie: doctor } }); assert.strictEqual(r.status, 200, url); return r.json(); };
const post = async (url, body) => fetch(base + url, { method: 'POST', headers: { cookie: doctor, 'content-type': 'application/json' }, body: body === undefined ? '{}' : JSON.stringify(body) });
const clone = (o) => JSON.parse(JSON.stringify(o));
const key = (r) => `${r.resourceType}/${r.id}`;

// ids and references through the map, and without the version stamp, so two charts can be compared
function normal(r, map) {
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'reference' && typeof x === 'string' ? (map.get(x) || x) : walk(x)]));
  };
  const out = walk(r);
  out.id = map.get(key(r)) ? map.get(key(r)).split('/')[1] : r.id;
  if (out.meta) { delete out.meta.versionId; if (!Object.keys(out.meta).length) delete out.meta; }
  return out;
}

for (const source of ['pt-dm2htn-c', 'pt-fever-d']) {
  test(`round trip of ${source}: export, stage, accept all into a new patient, export, compare`, { skip }, async () => {
    const sourceBefore = await get(`/patients/${source}/fhir-export`);
    assert.ok(sourceBefore.entry.length >= 3);
    // stage
    const st = await post('/import/stage', sourceBefore);
    assert.strictEqual(st.status, 201);
    const batchId = (await st.json()).batch.id;
    // accept every item; an item that needs another one first is retried after the others (Patient comes first by itself)
    let todo = (await get(`/import/batches/${batchId}/items`)).items.map((x) => x.entry);
    while (todo.length) {
      const wait = [];
      for (const e of todo) { const r = await post(`/import/batches/${batchId}/items/${e}/accept`); if (r.status === 409) wait.push(e); else assert.strictEqual(r.status, 200, `entry ${e}`); }
      assert.ok(wait.length < todo.length, 'every round must make progress: ' + wait.join());
      todo = wait;
    }
    const b = (await get('/import/batches')).batches.find((x) => x.id === batchId);
    assert.ok(b.accepted === sourceBefore.entry.length && b.staged === 0 && b.rejected === 0);
    // the new patient's chart
    const newPid = newId(batchId, 'Patient', source);
    const after = await get(`/patients/${newPid}/fhir-export`);
    const map = new Map(sourceBefore.entry.map((e) => [key(e.resource), `${e.resource.resourceType}/${newId(batchId, e.resource.resourceType, e.resource.id)}`]));
    const importProv = new Set(sourceBefore.entry.map((e) => newId(batchId, e.resource.resourceType, e.resource.id, 'provenance')));
    const got = after.entry.map((e) => e.resource), copies = got.filter((r) => !(r.resourceType === 'Provenance' && importProv.has(r.id)));
    // 1. the same records, apart from ids, references and the version stamp
    assert.strictEqual(copies.length, sourceBefore.entry.length);
    const byKey = new Map(copies.map((r) => [key(r), r]));
    for (const e of sourceBefore.entry) {
      const want = normal(e.resource, map), have = byKey.get(map.get(key(e.resource)));
      assert.ok(have, `${key(e.resource)} came across`);
      assert.deepStrictEqual(normal(have, new Map()), want, key(e.resource));
    }
    // 2. exactly one import Provenance for each, naming the new patient first and the record second
    const provs = got.filter((r) => r.resourceType === 'Provenance' && importProv.has(r.id));
    assert.strictEqual(provs.length, sourceBefore.entry.length);
    for (const p of provs) { assert.strictEqual(p.target[0].reference, 'Patient/' + newPid); assert.strictEqual(p.agent[0].who.display, 'u-doctor'); assert.match(p.entity[0].what.display, new RegExp(`^import batch ${batchId}, entry `)); }
    // 3. nothing of the new chart points at the source patient, and the source chart is unchanged
    const left = got.filter((r) => JSON.stringify(r).includes(`"reference":"Patient/${source}"`)).map(key); assert.deepStrictEqual(left, [], 'no reference to the source patient (a display text may name it)');
    const sourceAfter = await get(`/patients/${source}/fhir-export`);
    assert.deepStrictEqual(sourceAfter, sourceBefore);
  });
}
