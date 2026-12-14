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
