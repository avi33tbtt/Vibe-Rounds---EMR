'use strict';
// S4.04b: vitals routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const CLASS = 'http://terminology.hl7.org/CodeSystem/v3-ActCode';
let admin, pool, srv, base, dbName;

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
  for (const role of ['doctor', 'nurse', 'viewer', 'admin', 'lab']) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/encounters').encounterRoutes(pool)(api); require('../src/server/vitals').vitalRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const call = async (who, path, body) => {
  const login = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: who, password: PW }) });
  const headers = { cookie: login.headers.get('set-cookie').split(';')[0], 'content-type': 'application/json' };
  const r = await fetch(base + path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  return { status: r.status, body: await r.json() };
};
const patient = async () => (await call('doctor', '/patients', { family: 'Test', given: 'Asha', gender: 'female', birthDate: '1970-03-05' })).body.patient.id;
const list = async (pid, who = 'doctor') => (await call(who, `/patients/${pid}/vitals`)).body.vitals;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'Observation' AND c.id = $1", [id])).rows[0].json;
const LOINC = 'http://loinc.org', UCUM = 'http://unitsofmeasure.org';

test('record bp, heart rate and temperature; the server writes codes, units, category and status; list newest first', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/vitals`;
  const bp = await call('nurse', url, { kind: 'bp', systolic: 142, diastolic: 88, effective: '2026-12-01T09:00:00+05:45', status: 'preliminary', code: 'made up' });
  const hr = await call('doctor', url, { kind: 'hr', value: 76, effective: '2026-12-02T09:00:00+05:45' });
  const t = await call('nurse', url, { kind: 'temp', value: 38.6, effective: '2026-12-03T09:00:00+05:45' });
  const f = await call('nurse', url, { kind: 'temp', value: 101.3, unit: '[degF]', effective: '2026-12-04T09:00:00+05:45' });
  for (const r of [bp, hr, t, f]) assert.strictEqual(r.status, 201);
  const rec = await stored(bp.body.id);
  assert.deepStrictEqual([rec.status, rec.category[0].coding[0].code, rec.code.coding[0].system, rec.code.coding[0].code, rec.valueQuantity, rec.subject.reference],
    ['final', 'vital-signs', LOINC, '85354-9', undefined, 'Patient/' + pid]);                                  // panel: components only, no top-level value
  assert.deepStrictEqual(rec.component.map((c) => [c.code.coding[0].system, c.code.coding[0].code, c.valueQuantity]),
    [[LOINC, '8480-6', { value: 142, unit: 'mm[Hg]', system: UCUM, code: 'mm[Hg]' }], [LOINC, '8462-4', { value: 88, unit: 'mm[Hg]', system: UCUM, code: 'mm[Hg]' }]]);
  assert.deepStrictEqual((await stored(hr.body.id)).valueQuantity, { value: 76, unit: '/min', system: UCUM, code: '/min' });
  assert.deepStrictEqual((await stored(t.body.id)).valueQuantity, { value: 38.6, unit: 'Cel', system: UCUM, code: 'Cel' });
  assert.deepStrictEqual((await stored(f.body.id)).valueQuantity.code, '[degF]');
  const v = await list(pid);
  assert.deepStrictEqual(v.map((x) => x.code), ['8310-5', '8310-5', '8867-4', '85354-9']);                       // newest first
  assert.deepStrictEqual(v[3].values.map((x) => [x.code, x.value, x.unit]), [['8480-6', 142, 'mm[Hg]'], ['8462-4', 88, 'mm[Hg]']]);
  assert.deepStrictEqual([v[2].values[0].value, v[2].values[0].unit, v[2].encounterId, v[2].version], [76, '/min', null, 1]);
});

test('a date-time without seconds is stored with :00 seconds', { skip }, async () => {
  const pid = await patient();
  const r = await call('nurse', `/patients/${pid}/vitals`, { kind: 'hr', value: 70, effective: '2026-12-01T09:05' });
  assert.strictEqual(r.status, 201);
  assert.strictEqual((await stored(r.body.id)).effectiveDateTime, '2026-12-01T09:05:00+05:45');
});

test('numbers out of range, a wrong unit or a bad time are refused and store nothing', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/vitals`;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Observation'")).rows[0].n;
  const before = await rows();
  const bad = [
    {}, { kind: 'weight', value: 70 }, { kind: 5 },
    { kind: 'bp' }, { kind: 'bp', systolic: 120 }, { kind: 'bp', systolic: '120', diastolic: 80 }, { kind: 'bp', systolic: 120, diastolic: 120 }, { kind: 'bp', systolic: 80, diastolic: 90 },
    { kind: 'bp', systolic: 49, diastolic: 40 }, { kind: 'bp', systolic: 301, diastolic: 80 }, { kind: 'bp', systolic: 120, diastolic: 19 }, { kind: 'bp', systolic: 250, diastolic: 201 },
    { kind: 'bp', systolic: 120, diastolic: 80, unit: 'kPa' }, { kind: 'bp', systolic: NaN, diastolic: 80 },
    { kind: 'hr' }, { kind: 'hr', value: 19 }, { kind: 'hr', value: 301 }, { kind: 'hr', value: 70, unit: 'Hz' }, { kind: 'hr', value: '70' }, { kind: 'hr', value: null },
    { kind: 'temp', value: 24.9 }, { kind: 'temp', value: 45.1 }, { kind: 'temp', value: 38, unit: 'K' }, { kind: 'temp', value: 38, unit: 'F' },
    { kind: 'temp', value: 101, unit: 'Cel' }, { kind: 'temp', value: 38.6, unit: '[degF]' }, { kind: 'temp', value: 76.9, unit: '[degF]' }, { kind: 'temp', value: 113.1, unit: '[degF]' },
    { kind: 'hr', value: 70, effective: 'yesterday' }, { kind: 'hr', value: 70, effective: '2026-02-30' }, { kind: 'hr', value: 70, effective: '2099-01-01' }, { kind: 'hr', value: 70, effective: 7 },
  ];
  for (const b of bad) assert.strictEqual((await call('doctor', url, b)).status, 400, JSON.stringify(b));
  for (const ok of [{ kind: 'bp', systolic: 50, diastolic: 20 }, { kind: 'bp', systolic: 300, diastolic: 200 }, { kind: 'hr', value: 20 }, { kind: 'hr', value: 300 }, { kind: 'temp', value: 25 }, { kind: 'temp', value: 45 }, { kind: 'temp', value: 77, unit: '[degF]' }, { kind: 'temp', value: 113, unit: '[degF]' }]) {
    assert.strictEqual((await call('doctor', url, ok)).status, 201, JSON.stringify(ok));                       // the edges are allowed
  }
  assert.strictEqual(await rows(), before + 8);
});

test('encounter link: same patient only; entered in error: version needed, vitals only, list leaves it out', { skip }, async () => {
  const a = await patient(), b = await patient();
  const enc = (await call('doctor', `/patients/${a}/encounters`, { class: 'AMB' })).body.id;
  const other = (await call('doctor', `/patients/${b}/encounters`, { class: 'AMB' })).body.id;
  const gone = (await call('doctor', `/patients/${a}/encounters`, { class: 'AMB' })).body.id;
  await call('doctor', `/patients/${a}/encounters/${gone}/entered-in-error`, { expectedVersion: 1 });
  const url = `/patients/${a}/vitals`;
  for (const encounterId of [other, gone, 'no-such', 7, '']) assert.strictEqual((await call('nurse', url, { kind: 'hr', value: 70, encounterId })).status, 400, String(encounterId));
  assert.deepStrictEqual((await list(a)), []);
  const ok = await call('nurse', url, { kind: 'hr', value: 70, encounterId: enc });
  assert.strictEqual(ok.status, 201);
  assert.strictEqual((await list(a))[0].encounterId, enc);
  assert.strictEqual((await stored(ok.body.id)).encounter.reference, 'Encounter/' + enc);
  const one = `${url}/${ok.body.id}/entered-in-error`;
  assert.strictEqual((await call('nurse', one, {})).status, 400);                                             // no version
  assert.strictEqual((await call('nurse', one, { expectedVersion: 4 })).status, 409);                         // stale
  assert.strictEqual((await call('doctor', `/patients/${b}/vitals/${ok.body.id}/entered-in-error`, { expectedVersion: 1 })).status, 404);   // another patient
  assert.strictEqual((await call('nurse', one, { expectedVersion: 1 })).status, 200);
  assert.deepStrictEqual(await list(a), []);
  // a lab result of the same patient is not reachable through the vitals module
  const labObs = { resourceType: 'Observation', id: crypto.randomUUID(), status: 'final', category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
    code: { coding: [{ system: LOINC, code: '4548-4', display: 'Hemoglobin A1c' }] }, subject: { reference: 'Patient/' + a }, effectiveDateTime: '2026-12-01T09:00:00+05:45', valueQuantity: { value: 7.1, unit: '%', system: UCUM, code: '%' } };
  const S = require('../src/store/resources');
  const doc = (await pool.query("SELECT id, username, role FROM emr.users WHERE username = 'doctor'")).rows[0];
  await S.create(pool, doc, labObs);
  assert.deepStrictEqual(await list(a), []);                                                                  // not listed
  assert.strictEqual((await call('doctor', `${url}/${labObs.id}/entered-in-error`, { expectedVersion: 1 })).status, 404);   // not retired here
});

test('viewer reads; lab and admin are refused; bad input from a refused role is judged after the permission', { skip }, async () => {
  const a = await patient(), url = `/patients/${a}/vitals`;
  const { id } = (await call('doctor', url, { kind: 'hr', value: 70 })).body;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Observation'")).rows[0].n;
  const before = await rows();
  for (const who of ['viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { kind: 'hr', value: 70 }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, url + path, body)).status, 403, who + path);
    }
  }
  for (const who of ['viewer', 'nurse', 'doctor']) assert.strictEqual((await call(who, url)).status, 200, who);
  for (const who of ['lab', 'admin']) assert.strictEqual((await call(who, url)).status, 403, who);
  assert.strictEqual((await call('viewer', url, { kind: 'nonsense' })).status, 403);
  assert.strictEqual((await call('doctor', '/patients/no-such/vitals', { kind: 'hr', value: 70 })).status, 400);
  assert.strictEqual((await call('doctor', '/patients/no-such/vitals')).status, 404);
  assert.strictEqual(await rows(), before);
  const audit = await pool.query("SELECT outcome FROM emr.audit_log WHERE role = 'lab' AND resource_type = 'Observation' AND patient_id = $1", [a]);
  assert.ok(audit.rows.length >= 2);                                                                          // lab attempts are on record
  const n = (await pool.query("SELECT count(*) n FROM emr.outbox WHERE type = 'Observation'")).rows[0].n;
  assert.ok(+n >= 1);
});
