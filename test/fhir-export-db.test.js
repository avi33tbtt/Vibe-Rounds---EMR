'use strict';
// S8.12a (E7.1): GET /api/patients/:id/fhir-export on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const S = require('../src/store/resources');
const { CHART_TYPES } = require('../src/server/fhir-export');

const skip = skipReason() || false;
let db, pool, srv, base; const cookies = {}; let keptId, wrongId;
const SNOMED = 'http://snomed.info/sct';
const allergy = (pid, display) => ({ resourceType: 'AllergyIntolerance', id: crypto.randomUUID(), patient: { reference: 'Patient/' + pid }, code: { coding: [{ system: SNOMED, code: '91936005', display }] } });
const immunization = (pid) => ({ resourceType: 'Immunization', id: crypto.randomUUID(), status: 'completed', patient: { reference: 'Patient/' + pid }, vaccineCode: { coding: [{ system: SNOMED, code: '871875004', display: 'Vaccine' }] }, occurrenceDateTime: '2026-01-01' });

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { fhirExportRoutes } = require('../src/server/fhir-export');
  db = await makeFixtureStore();
  const a = allergy('pt-fever-d', 'Penicillin allergy'), w = allergy('pt-fever-d', 'Wrong entry'), i = immunization('pt-fever-d');
  await S.create(db.client, db.users.doctor, a); await S.create(db.client, db.users.doctor, i); await S.create(db.client, db.users.doctor, w);
  await S.markEnteredInError(db.client, db.users.doctor, 'AllergyIntolerance', w.id, { expectedVersion: 1 });
  keptId = a.id; wrongId = w.id;
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => fhirExportRoutes(pool)(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ['doctor', 'nurse', 'viewer', 'lab', 'admin']) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const get = (who, id) => fetch(`${base}/patients/${id}/fhir-export`, { headers: who ? { cookie: cookies[who] } : {} });
const audits = async () => (await pool.query("SELECT role, outcome, patient_id FROM emr.audit_log WHERE action = 'chart.export' ORDER BY id")).rows;

test('a doctor gets the whole chart of that patient only, as a file, with one audit row', { skip }, async () => {
  const r = await get('doctor', 'pt-fever-d');
  assert.strictEqual(r.status, 200);
  assert.match(r.headers.get('content-type'), /^application\/fhir\+json/);
  assert.strictEqual(r.headers.get('content-disposition'), 'attachment; filename="chart-pt-fever-d.json"');
  assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  const b = await r.json();
  assert.strictEqual(b.resourceType, 'Bundle'); assert.strictEqual(b.type, 'collection');
  const res = b.entry.map((e) => e.resource), types = res.map((x) => x.resourceType);
  assert.strictEqual(types[0], 'Patient'); assert.strictEqual(res[0].id, 'pt-fever-d');
  assert.ok(types.includes('AllergyIntolerance') && types.includes('Immunization'), 'types beyond the four the case file holds: ' + types);
  assert.ok(res.some((x) => x.id === keptId), 'the kept allergy is in');
  assert.ok(!res.some((x) => x.id === wrongId), 'an entry entered in error is left out');
  assert.ok(types.every((t) => CHART_TYPES.includes(t)) && !types.includes('Practitioner'));
  // nothing about another patient (planted fault: pt-dm2-a has its own Bundle)
  const other = await (await get('doctor', 'pt-dm2-a')).json();
  const mine = new Set(res.map((x) => x.id)); assert.ok(other.entry.every((e) => !mine.has(e.resource.id)), 'no shared record ids between patients');
  for (const x of res) if (x.resourceType !== 'Patient') assert.ok(JSON.stringify(x).includes('pt-fever-d'), x.resourceType + ' belongs to the patient');
  assert.deepStrictEqual((await audits()).filter((x) => x.outcome === 'allowed').map((x) => [x.role, x.patient_id]), [['doctor', 'pt-fever-d'], ['doctor', 'pt-dm2-a']]);
});

test('nurse, viewer, lab, admin and signed-out callers get nothing; refusals are audited', { skip }, async () => {
  for (const who of ['nurse', 'viewer', 'lab', 'admin']) {
    const r = await get(who, 'pt-fever-d');
    assert.strictEqual(r.status, 403, who);
    assert.ok(!/Bundle|entry|resource/.test(await r.text()), who + ': no record in the refusal');
  }
  assert.strictEqual((await get(null, 'pt-fever-d')).status, 401);
  assert.deepStrictEqual((await audits()).filter((x) => x.outcome === 'refused').map((x) => x.role), ['nurse', 'viewer', 'lab', 'admin']);
});

test('an unknown patient is 404 and a bad id is 400', { skip }, async () => {
  assert.strictEqual((await get('doctor', 'pt-nobody')).status, 404);
  assert.strictEqual((await get('doctor', 'bad%20id')).status, 400);
});

test('S8.12a: skipped, with its reason, when the database variable is unset', () => {
  assert.match(skipReason({}), /EMR_TEST_ADMIN_URL/);
});
