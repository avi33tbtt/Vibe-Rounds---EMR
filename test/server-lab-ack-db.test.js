'use strict';
// S4.05c: lab result acknowledgement on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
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
const enter = async (pid, oid = null) => { oid = oid || await order(pid); return { oid, rid: (await call('lab', `/patients/${pid}/lab-results`, { orderId: oid, value: 7.4, unit: '%' })).body.id }; };
const results = async (pid) => (await call('doctor', `/patients/${pid}/lab-results`)).body.results;
const orders = async (pid) => (await call('doctor', `/patients/${pid}/lab-orders`)).body.orders;
const provs = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'Provenance'")).rows[0].n;
const ack = (who, pid, rid, body = { expectedVersion: 1 }) => call(who, `/patients/${pid}/lab-results/${rid}/acknowledge`, body);

test('doctor acknowledges: a Provenance targets the result, the order is completed, the list shows who and when', { skip }, async () => {
  const pid = await patient(), { oid, rid } = await enter(pid), other = (await enter(pid)).rid;
  const r = await ack('doctor', pid, rid, { expectedVersion: 1, agent: 'someone else', recorded: '1999-01-01T00:00:00Z' });
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  const p = (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'Provenance' AND c.id = $1", [r.body.id])).rows[0].json;
  assert.deepStrictEqual([p.target, p.agent[0].who.display, p.agent[0].who.identifier.value], [[{ reference: 'Patient/' + pid }, { reference: 'Observation/' + rid }], 'doctor',
    String((await pool.query("SELECT id FROM emr.users WHERE username = 'doctor'")).rows[0].id)]);
  assert.ok(Math.abs(Date.parse(p.recorded) - Date.now()) < 60000);                      // server clock, not the caller's
  assert.strictEqual((await pool.query("SELECT patient_id FROM emr.current WHERE type = 'Provenance' AND id = $1", [r.body.id])).rows[0].patient_id, pid);
  assert.strictEqual((await orders(pid)).find((o) => o.id === oid).status, 'completed');
  const list = await results(pid), mine = list.find((x) => x.id === rid), rest = list.find((x) => x.id === other);
  assert.deepStrictEqual([mine.acknowledged.by, mine.acknowledged.at, mine.orderStatus], ['doctor', p.recorded, 'completed']);
  assert.strictEqual(rest.acknowledged, null);                                          // only the acknowledged one
  for (const who of ['nurse', 'viewer', 'lab']) assert.strictEqual((await call(who, `/patients/${pid}/lab-results`)).body.results.find((x) => x.id === rid).acknowledged.by, 'doctor', who);
});

test('a second acknowledgement is refused; a missing or stale version is refused; nothing extra is stored', { skip }, async () => {
  const pid = await patient(), { rid } = await enter(pid), n0 = await provs();
  assert.strictEqual((await ack('doctor', pid, rid, {})).status, 400);
  assert.strictEqual((await ack('doctor', pid, rid, { expectedVersion: '1' })).status, 400);
  assert.strictEqual((await ack('doctor', pid, rid, { expectedVersion: 5 })).status, 409);
  assert.strictEqual(await provs(), n0);
  assert.strictEqual((await ack('doctor', pid, rid)).status, 201);
  assert.strictEqual((await ack('doctor', pid, rid)).status, 409);
  assert.strictEqual(await provs(), n0 + 1);
});

test('only a doctor acknowledges; permission comes before the body; refusals store nothing', { skip }, async () => {
  const pid = await patient(), { oid, rid } = await enter(pid), n0 = await provs();
  for (const who of ['lab', 'nurse', 'viewer', 'admin']) {
    assert.strictEqual((await ack(who, pid, rid)).status, 403, who);
    assert.strictEqual((await ack(who, pid, rid, { nonsense: 1 })).status, 403, who);
  }
  assert.strictEqual(await provs(), n0);
  assert.strictEqual((await orders(pid)).find((o) => o.id === oid).status, 'active');
  assert.strictEqual((await results(pid))[0].acknowledged, null);
});

test('only this patient\'s lab results: another patient, a vital sign, a retired result and an unknown id are 404', { skip }, async () => {
  const a = await patient(), b = await patient(), { rid } = await enter(a), n0 = await provs();
  const vit = (await call('nurse', `/patients/${a}/vitals`, { kind: 'hr', value: 70 })).body.id;
  const gone = (await enter(a)).rid;
  await call('lab', `/patients/${a}/lab-results/${gone}/entered-in-error`, { expectedVersion: 1 });
  for (const [pid, id] of [[b, rid], [a, vit], [a, gone], [a, crypto.randomUUID()]]) assert.strictEqual((await ack('doctor', pid, id)).status, 404, id);
  assert.strictEqual(await provs(), n0);
});

test('an acknowledged result cannot be retired; an unacknowledged one still can', { skip }, async () => {
  const pid = await patient(), x = await enter(pid), y = await enter(pid);
  await ack('doctor', pid, x.rid);
  assert.strictEqual((await call('lab', `/patients/${pid}/lab-results/${x.rid}/entered-in-error`, { expectedVersion: 1 })).status, 409);
  assert.strictEqual((await results(pid)).length, 2);
  assert.strictEqual((await call('lab', `/patients/${pid}/lab-results/${y.rid}/entered-in-error`, { expectedVersion: 1 })).status, 200);
});

test('an order cancelled after its result stays cancelled; a half-done acknowledgement (order already completed) is finished by a retry', { skip }, async () => {
  const pid = await patient(), x = await enter(pid), y = await enter(pid);
  await call('doctor', `/patients/${pid}/lab-orders/${x.oid}/status`, { status: 'revoked', expectedVersion: 1 });
  assert.strictEqual((await ack('doctor', pid, x.rid)).status, 201);
  assert.strictEqual((await orders(pid)).find((o) => o.id === x.oid).status, 'revoked');
  const doc = (await pool.query("SELECT id, username, role FROM emr.users WHERE username = 'doctor'")).rows[0], S = require('../src/store/resources');
  const o = await S.get(pool, doc, 'ServiceRequest', y.oid);
  await S.amend(pool, doc, { ...o.json, status: 'completed' }, { expectedVersion: o.version });      // the first half happened, the Provenance did not
  assert.strictEqual((await results(pid)).find((r) => r.id === y.rid).acknowledged, null);
  assert.strictEqual((await ack('doctor', pid, y.rid)).status, 201);
  assert.strictEqual((await results(pid)).find((r) => r.id === y.rid).acknowledged.by, 'doctor');
  assert.strictEqual((await orders(pid)).find((o2) => o2.id === y.oid).status, 'completed');
});
