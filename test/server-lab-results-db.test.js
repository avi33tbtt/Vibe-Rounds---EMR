'use strict';
// S4.05b: lab result routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/encounters').encounterRoutes(pool)(api); require('../src/server/lab-orders').labOrderRoutes(pool)(api); require('../src/server/lab-results').labResultRoutes(pool)(api); require('../src/server/vitals').vitalRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const order = async (pid) => (await call('doctor', `/patients/${pid}/lab-orders`, { code: '4548-4' })).body.id;
const results = async (pid, who = 'lab') => (await call(who, `/patients/${pid}/lab-results`)).body.results;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'Observation' AND c.id = $1", [id])).rows[0].json;
const nObs = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Observation'")).rows[0].n;
const LOINC = 'http://loinc.org', UCUM = 'http://unitsofmeasure.org', A1C = '4548-4';

test('lab enters a result for an active order: code from the order, server writes the rest; list shows it with its order', { skip }, async () => {
  const pid = await patient(), oid = await order(pid), url = `/patients/${pid}/lab-results`;
  const added = await call('lab', url, { orderId: oid, value: 7.4, unit: '%', effective: '2026-12-01T09:30', code: '8867-4', status: 'preliminary', category: 'x', basedOn: 'x' });
  assert.strictEqual(added.status, 201);
  const rec = await stored(added.body.id);
  assert.deepStrictEqual([rec.status, rec.category[0].coding[0].code, rec.code.coding[0], rec.subject.reference, rec.basedOn, rec.valueQuantity, rec.effectiveDateTime],
    ['final', 'laboratory', { system: LOINC, code: A1C, display: 'Hemoglobin A1c/Hemoglobin.total in Blood' }, 'Patient/' + pid, [{ reference: 'ServiceRequest/' + oid }],
      { value: 7.4, unit: '%', system: UCUM, code: '%' }, '2026-12-01T09:30:00+05:45']);
  const [r] = await results(pid);
  assert.deepStrictEqual([r.id, r.version, r.code, r.value, r.unit, r.orderId, r.orderStatus], [added.body.id, 1, A1C, 7.4, '%', oid, 'active']);
  const noTime = await call('lab', url, { orderId: await order(pid), value: 0, unit: 'mg/dL' });   // zero is a number; time defaults to now
  assert.strictEqual(noTime.status, 201);
  assert.ok(Math.abs(Date.parse((await stored(noTime.body.id)).effectiveDateTime) - Date.now()) < 60000);
  const hr = (await call('nurse', `/patients/${pid}/vitals`, { kind: 'hr', value: 70 })).body.id;      // a vital sign must not appear among the results
  assert.strictEqual((await results(pid)).length, 2);
  assert.strictEqual((await results(pid))[0].id, noTime.body.id);                                   // newest first
  assert.deepStrictEqual((await call('doctor', `/patients/${pid}/vitals`)).body.vitals.map((v) => v.id), [hr]);   // a lab result is not a vital sign
});

test('refused: another patient\'s, cancelled, completed, entered-in-error, vital-sign or missing order; bad numbers, units, times; nothing stored', { skip }, async () => {
  const a = await patient(), b = await patient(), oid = await order(a), url = `/patients/${a}/lab-results`, before = await nObs();
  const cancelled = await order(a);
  await call('doctor', `/patients/${a}/lab-orders/${cancelled}/status`, { status: 'revoked', expectedVersion: 1 });
  const retired = await order(a);
  await call('doctor', `/patients/${a}/lab-orders/${retired}/entered-in-error`, { expectedVersion: 1 });
  const doc = (await pool.query("SELECT id, username, role FROM emr.users WHERE username = 'doctor'")).rows[0];
  const completed = crypto.randomUUID();
  await require('../src/store/resources').create(pool, doc, { resourceType: 'ServiceRequest', id: completed, status: 'completed', intent: 'order',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
    code: { coding: [{ system: LOINC, code: A1C, display: 'x' }] }, subject: { reference: 'Patient/' + a }, authoredOn: '2026-12-01T09:00:00+05:45' });
  const imaging = crypto.randomUUID();
  await require('../src/store/resources').create(pool, doc, { resourceType: 'ServiceRequest', id: imaging, status: 'active', intent: 'order',
    code: { coding: [{ system: 'http://snomed.info/sct', code: '386661006', display: 'Fever' }] }, subject: { reference: 'Patient/' + a }, authoredOn: '2026-12-01T09:00:00+05:45' });   // no lab category
  const ok = { orderId: oid, value: 5, unit: '%' };
  assert.strictEqual((await call('lab', `/patients/${b}/lab-results`, ok)).status, 400);            // another patient's order
  assert.strictEqual((await call('lab', url, { ...ok, orderId: cancelled })).status, 409);           // cancelled
  assert.strictEqual((await call('lab', url, { ...ok, orderId: completed })).status, 409);           // completed
  for (const orderId of [retired, imaging, 'no-such', '', 5, undefined]) assert.strictEqual((await call('lab', url, { ...ok, orderId })).status, 400, String(orderId));
  for (const bad of [{ value: '7' }, { value: NaN }, { value: null }, { value: 1e10 }, { value: undefined }, { unit: '' }, { unit: 'mg dL' }, { unit: 5 }, { unit: 'x'.repeat(31) }, { unit: undefined },
    { effective: 'yesterday' }, { effective: '2999-01-01' }]) {
    assert.strictEqual((await call('lab', url, { ...ok, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual(await nObs(), before);
  assert.strictEqual((await call('lab', url, ok)).status, 201);                                       // the active order still works
});

test('one current result per order: a second is refused until the first is entered in error; a retired result leaves the list', { skip }, async () => {
  const pid = await patient(), oid = await order(pid), url = `/patients/${pid}/lab-results`;
  const first = (await call('lab', url, { orderId: oid, value: 6.1, unit: '%' })).body.id;
  assert.strictEqual((await call('lab', url, { orderId: oid, value: 6.2, unit: '%' })).status, 409);
  assert.strictEqual((await call('lab', `${url}/${first}/entered-in-error`, {})).status, 400);                         // no version
  assert.strictEqual((await call('lab', `${url}/${first}/entered-in-error`, { expectedVersion: 9 })).status, 409);     // stale
  assert.strictEqual((await call('lab', `${url}/${first}/entered-in-error`, { expectedVersion: 1 })).status, 200);
  assert.deepStrictEqual(await results(pid), []);
  assert.strictEqual((await call('lab', url, { orderId: oid, value: 6.2, unit: '%' })).status, 201);
  assert.deepStrictEqual((await results(pid)).map((r) => r.value), [6.2]);
});

test('lab only: results of another patient or a vital sign are not reachable (404); doctor, nurse, viewer, admin cannot write', { skip }, async () => {
  const a = await patient(), b = await patient(), oid = await order(a);
  const res = (await call('lab', `/patients/${a}/lab-results`, { orderId: oid, value: 5, unit: '%' })).body.id;
  assert.strictEqual((await call('lab', `/patients/${b}/lab-results/${res}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  const vit = (await call('nurse', `/patients/${a}/vitals`, { kind: 'hr', value: 70 })).body.id;
  assert.strictEqual((await call('lab', `/patients/${a}/lab-results/${vit}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('lab', `/patients/${a}/lab-results/${crypto.randomUUID()}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  assert.deepStrictEqual(await results(b), []);
  const before = await nObs(), o2 = await order(a);
  for (const who of ['doctor', 'nurse', 'viewer', 'admin']) {
    assert.strictEqual((await call(who, `/patients/${a}/lab-results`, { orderId: o2, value: 5, unit: '%' })).status, 403, who);
    assert.strictEqual((await call(who, `/patients/${a}/lab-results/${res}/entered-in-error`, { expectedVersion: 1 })).status, 403, who);
  }
  assert.strictEqual((await call('nurse', `/patients/${a}/lab-results`, { orderId: 'nonsense' })).status, 403);   // permission before the body
  assert.strictEqual(await nObs(), before);
  for (const who of ['doctor', 'nurse', 'viewer', 'lab']) assert.strictEqual((await call(who, `/patients/${a}/lab-results`)).status, 200, who);
  assert.strictEqual((await call('admin', `/patients/${a}/lab-results`)).status, 403);
  assert.strictEqual((await call('lab', '/patients/no-such/lab-results')).status, 404);
  assert.strictEqual((await call('lab', '/patients/no-such/lab-results', { orderId: oid, value: 1, unit: '%' })).status, 400);
});
