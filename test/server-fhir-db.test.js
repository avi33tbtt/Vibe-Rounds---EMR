'use strict';
// S19.03a, S19.03b (W09): GET /api/fhir/metadata and /api/fhir/:Type/:id on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const S = require('../src/store/resources');

const skip = skipReason() || false;
let db, pool, srv, base; const cookies = {}; let allergyId, wrongId;
const SNOMED = 'http://snomed.info/sct';
const allergy = (pid, display) => ({ resourceType: 'AllergyIntolerance', id: crypto.randomUUID(), patient: { reference: 'Patient/' + pid }, code: { coding: [{ system: SNOMED, code: '91936005', display }] } });

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { fhirRoutes } = require('../src/server/fhir');
  db = await makeFixtureStore();
  const a = allergy('pt-fever-d', 'Penicillin allergy'), w = allergy('pt-fever-d', 'Wrong entry');
  await S.create(db.client, db.users.doctor, a); await S.create(db.client, db.users.doctor, w);
  await S.markEnteredInError(db.client, db.users.doctor, 'AllergyIntolerance', w.id, { expectedVersion: 1 });
  allergyId = a.id; wrongId = w.id;
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => fhirRoutes(pool)(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api/fhir`;
  for (const role of ['doctor', 'nurse', 'viewer', 'lab', 'admin']) {
    const l = await fetch(`http://127.0.0.1:${srv.address().port}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const get = (who, p) => fetch(base + p, { headers: who ? { cookie: cookies[who] } : {} });
const reads = async () => (await pool.query("SELECT role, outcome, resource_type, resource_id FROM emr.audit_log WHERE action = 'read' ORDER BY id")).rows;

test('metadata: a signed-in user gets the statement; nobody signed in gets 401', { skip }, async () => {
  const r = await get('viewer', '/metadata');
  assert.strictEqual(r.status, 200); assert.match(r.headers.get('content-type'), /^application\/fhir\+json/);
  assert.strictEqual((await r.json()).resourceType, 'CapabilityStatement');
  assert.strictEqual((await get(null, '/metadata')).status, 401);
});

test('read: the latest version, as FHIR JSON, with ETag and no-store; one audit row', { skip }, async () => {
  const before = (await reads()).length;
  const r = await get('doctor', '/Patient/pt-fever-d');
  assert.strictEqual(r.status, 200); assert.match(r.headers.get('content-type'), /^application\/fhir\+json/);
  assert.strictEqual(r.headers.get('cache-control'), 'no-store'); assert.match(r.headers.get('etag'), /^W\/"\d+"$/);
  const p = await r.json(); assert.strictEqual(p.resourceType, 'Patient'); assert.strictEqual(p.id, 'pt-fever-d');
  const rows = await reads(); assert.strictEqual(rows.length, before + 1);
  assert.deepStrictEqual(rows[rows.length - 1], { role: 'doctor', outcome: 'allowed', resource_type: 'Patient', resource_id: 'pt-fever-d' });
  assert.strictEqual((await (await get('nurse', '/AllergyIntolerance/' + allergyId)).json()).id, allergyId);
});

test('permissions come first: a lab reads Patient but not Condition; a refusal is audited and says nothing about existence', { skip }, async () => {
  assert.strictEqual((await get('lab', '/Patient/pt-fever-d')).status, 200);
  const known = await get('lab', '/AllergyIntolerance/' + allergyId), unknown = await get('lab', '/AllergyIntolerance/no-such-id');
  assert.strictEqual(known.status, 403); assert.strictEqual(unknown.status, 403);
  assert.deepStrictEqual(await known.json(), (await get('lab', '/AllergyIntolerance/no-such-id').then((x) => x.json())));
  assert.strictEqual((await get('admin', '/Patient/pt-fever-d')).status, 403);
  assert.ok((await reads()).some((x) => x.role === 'lab' && x.outcome === 'refused' && x.resource_type === 'AllergyIntolerance'));
});

test('errors are OperationOutcome: unknown id 404, bad id 400, a type not served 404, entered in error 410', { skip }, async () => {
  const nf = await get('doctor', '/Patient/no-such-id'); assert.strictEqual(nf.status, 404);
  assert.strictEqual((await nf.json()).resourceType, 'OperationOutcome');
  assert.strictEqual((await get('doctor', '/Patient/bad%20id')).status, 400);
  const ns = await get('doctor', '/Procedure/x'); assert.strictEqual(ns.status, 404); assert.strictEqual((await ns.json()).issue[0].code, 'not-supported');
  const gone = await get('doctor', '/AllergyIntolerance/' + wrongId); assert.strictEqual(gone.status, 410);
  assert.strictEqual((await gone.json()).issue[0].code, 'deleted');
  assert.strictEqual((await get(null, '/Patient/pt-fever-d')).status, 401);
});

const search = (who, p) => get(who, p);
const names = (b) => b.entry.map((e) => e.resource);

test('search: patient filter returns that patient only, a searchset with a total; entered in error is left out', { skip }, async () => {
  const r = await search('doctor', '/AllergyIntolerance?patient=pt-fever-d');
  assert.strictEqual(r.status, 200); assert.match(r.headers.get('content-type'), /^application\/fhir\+json/); assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  const b = await r.json(); assert.strictEqual(b.resourceType, 'Bundle'); assert.strictEqual(b.type, 'searchset');
  assert.deepStrictEqual(names(b).map((x) => x.id), [allergyId]); assert.strictEqual(b.total, 1);   // the wrong entry is not in
  assert.ok(!names(b).some((x) => x.id === wrongId));
  assert.deepStrictEqual(b.entry[0].search, { mode: 'match' }); assert.strictEqual(b.entry[0].fullUrl, 'AllergyIntolerance/' + allergyId);
  const none = await (await search('doctor', '/AllergyIntolerance?patient=pt-dm2-a')).json(); assert.ok(names(none).every((x) => x.patient.reference === 'Patient/pt-dm2-a') && !names(none).some((x) => x.id === allergyId), 'no record of another patient');
  const pref = await (await search('doctor', '/AllergyIntolerance?patient=Patient/pt-fever-d')).json(); assert.strictEqual(pref.total, 1);
});

test('search: code (any system, system|code, wrong system), Patient by _id', { skip }, async () => {
  const hit = async (q) => (await (await search('doctor', '/AllergyIntolerance?patient=pt-fever-d&code=' + encodeURIComponent(q))).json()).total;
  assert.strictEqual(await hit('91936005'), 1); assert.strictEqual(await hit(SNOMED + '|91936005'), 1);
  assert.strictEqual(await hit('http://loinc.org|91936005'), 0, 'right code, wrong system'); assert.strictEqual(await hit('|91936005'), 0, 'the code has a system'); assert.strictEqual(await hit('1'), 0);
  const p = await (await search('doctor', '/Patient?_id=pt-fever-d')).json(); assert.deepStrictEqual(names(p).map((x) => x.id), ['pt-fever-d']);
});

test('search: paging with _count and the next link; an unknown or repeated parameter is refused in words', { skip }, async () => {
  const all = await (await search('doctor', '/Patient?_count=100')).json(); assert.ok(all.total >= 4);
  const first = await (await search('doctor', '/Patient?_count=2')).json();
  assert.strictEqual(first.entry.length, 2); assert.strictEqual(first.total, all.total);
  const next = first.link.find((l) => l.relation === 'next'); assert.ok(next, 'next link'); assert.match(next.url, /^Patient\?_count=2&_offset=2$/);
  const second = await (await search('doctor', '/' + next.url)).json();
  assert.deepStrictEqual([...names(first), ...names(second)].map((x) => x.id), names(all).slice(0, names(first).length + names(second).length).map((x) => x.id), 'pages follow the same order');
  const last = await (await search('doctor', `/Patient?_count=100&_offset=${all.total - 1}`)).json(); assert.ok(!last.link.some((l) => l.relation === 'next'));
  for (const q of ['/Patient?name=x', '/Condition?_count=0', '/Condition?patient=a&patient=b', '/Condition?patient=bad%20id']) {
    const x = await search('doctor', q); assert.strictEqual(x.status, 400, q); const o = await x.json(); assert.strictEqual(o.resourceType, 'OperationOutcome'); assert.ok(o.issue[0].diagnostics.length > 5);
  }
  assert.strictEqual((await search('doctor', '/Procedure?patient=x')).status, 404);
});

test('search: permission first and audited; lab may search Patient but not Condition; nobody signed in gets 401', { skip }, async () => {
  assert.strictEqual((await search('lab', '/Patient?_id=pt-fever-d')).status, 200);
  const x = await search('lab', '/Condition?patient=pt-fever-d'); assert.strictEqual(x.status, 403);
  assert.strictEqual((await search('admin', '/Patient')).status, 403);
  assert.strictEqual((await search(null, '/Patient')).status, 401);
  const rows = await reads();
  assert.ok(rows.some((r) => r.role === 'lab' && r.outcome === 'refused' && r.resource_type === 'Condition'));
  assert.ok(rows.some((r) => r.role === 'doctor' && r.outcome === 'allowed' && r.resource_type === 'AllergyIntolerance'));
});
