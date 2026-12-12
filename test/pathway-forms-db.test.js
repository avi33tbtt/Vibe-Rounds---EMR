'use strict';
// S12.10b: the pathway form routes on a real PostgreSQL with a fake VCF. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/store/resources');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
const fever = { pathwayId: 'core.fever-chart', pathwayVersion: '0.1.0', pathwayName: 'Fever charting', reviewState: 'draft',
  steps: [{ id: 'measure', label: 'Measure temperature', dueWithinHours: 6 }, { id: 'review', label: 'Review the chart' }] };
let admin, pool, srv, base, dbName, answer; const cookies = {};

test.before(async () => {
  if (skip) return;
  const { Client, Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { pathwayFormRoutes } = require('../src/server/pathway-forms');
  const { codingQueueRoutes } = require('../src/server/coding-queue');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  const u = new URL(ADMIN); u.pathname = '/' + dbName;
  pool = new Pool({ connectionString: u.toString() });
  const c = await pool.connect(); await migrate(c); c.release();
  for (const role of ROLES) await A.createUser(pool, { username: role, password: PW, role });
  const doctor = (await A.login(pool, 'doctor', PW)).user;
  for (const id of ['p1', 'p2']) await S.create(pool, doctor, { resourceType: 'Patient', id });
  const client = { suggest: async () => answer };
  srv = createApp({ pool, routes: (api) => { pathwayFormRoutes(pool, { client })(api); codingQueueRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
  for (const role of ROLES) {
    const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });
test.beforeEach(() => { answer = { status: 'ok', pathways: [fever] }; });

const call = async (who, url, body) => {
  const r = await fetch(base + url, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie: cookies[who] }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const FORM = '/patients/p1/pathway-form?pathwayId=core.fever-chart';
const SAVE = '/patients/p1/pathway-form/save';
const body = (answers, extra) => ({ pathwayId: 'core.fever-chart', pathwayVersion: '0.1.0', answers, ...extra });
const count = async (type) => Number((await pool.query('SELECT count(*) FROM emr.resource WHERE type = $1', [type])).rows[0].count);
const counts = async () => [await count('QuestionnaireResponse'), await count('Provenance'), await count('Observation')];

test('save, then change: a new version, history kept, one Provenance each, no Observation; the same answers write nothing', { skip }, async () => {
  const form = await call('nurse', FORM);
  assert.deepStrictEqual([form.status, form.body.status, form.body.questionnaire.item.length, form.body.saved], [200, 'ok', 2, []]);
  const first = await call('nurse', SAVE, body({ measure: 'in-progress' }));
  assert.deepStrictEqual([first.status, first.body.version], [201, 1]);
  const replaces = { responseId: first.body.responseId, version: 1 };
  const second = await call('doctor', SAVE, body({ measure: 'completed' }, { replaces }));
  assert.deepStrictEqual([second.status, second.body.responseId, second.body.version], [201, first.body.responseId, 2]);
  const rows = (await pool.query("SELECT version, json FROM emr.resource WHERE type = 'QuestionnaireResponse' AND id = $1 ORDER BY version", [first.body.responseId])).rows;
  assert.deepStrictEqual(rows.map((r) => [r.version, r.json.status, r.json.item[0].answer[0].valueCoding.code]), [[1, 'completed', 'in-progress'], [2, 'amended', 'completed']]);
  assert.deepStrictEqual(await counts(), [2, 2, 0]);
  const same = await call('doctor', SAVE, body({ measure: 'completed' }, { replaces: { ...replaces, version: 2 } }));
  assert.deepStrictEqual([same.status, same.body.status], [200, 'unchanged']);
  assert.strictEqual((await call('doctor', SAVE, body({ measure: 'not-done' }, { replaces }))).status, 409);   // stale version
  assert.strictEqual((await call('doctor', '/patients/p2/pathway-form/save', body({ measure: 'completed' }, { replaces }))).status, 404);   // another patient's
  assert.deepStrictEqual((await call('doctor', FORM)).body.saved.map((x) => x.version), [2]);
  assert.deepStrictEqual(await counts(), [2, 2, 0]);
});

test('viewer, lab and admin are refused; bad answers, versions, pathways and outages store nothing', { skip }, async () => {
  const before = await counts();
  for (const who of ['viewer', 'lab', 'admin']) {
    assert.strictEqual((await call(who, FORM)).status, 403, who);
    assert.strictEqual((await call(who, SAVE, body({ measure: 'completed' }))).status, 403, who);
  }
  for (const a of [{ measure: 'done' }, { nope: 'completed' }, {}]) assert.strictEqual((await call('doctor', SAVE, body(a))).status, 422);
  assert.strictEqual((await call('doctor', SAVE, { ...body({ measure: 'completed' }), pathwayVersion: '0.0.9' })).status, 409);
  assert.strictEqual((await call('doctor', SAVE, { ...body({ measure: 'completed' }), steps: [] })).status, 400);
  answer = { status: 'ok', pathways: [] };
  assert.strictEqual((await call('doctor', SAVE, body({ measure: 'completed' }))).status, 404);
  answer = { status: 'unavailable', reason: 'down' };
  const down = await call('doctor', SAVE, body({ measure: 'completed' }));
  assert.deepStrictEqual([down.status, down.body], [200, { status: 'unavailable', reason: 'down' }]);
  assert.deepStrictEqual(await counts(), before);
  const audit = await pool.query("SELECT username, outcome FROM emr.audit_log WHERE action = 'pathway.fill' AND outcome = 'refused'");
  assert.strictEqual(audit.rows.length, 6);
});

test('S12.10d3: a step code is stored in the saved response; an ICD step code is 422 and nothing is stored', { skip }, async () => {
  const code = { system: 'http://loinc.org', code: '8310-5' };
  const pathway = (c) => ({ status: 'ok', pathways: [{ ...fever, steps: [{ id: 'measure', label: 'Measure', code: c }] }] });
  const send = () => call('doctor', '/patients/p2/pathway-form/save', body({ measure: 'completed' }));
  answer = pathway(code);
  const r = await send();
  assert.strictEqual(r.status, 201);
  const row = (await pool.query("SELECT json FROM emr.resource WHERE type = 'QuestionnaireResponse' AND id = $1", [r.body.responseId])).rows[0];
  assert.deepStrictEqual(row.json.item[0].extension[0].valueCoding, code);
  const before = await counts();
  answer = pathway({ system: 'http://hl7.org/fhir/sid/icd-10', code: 'R50.9' });
  assert.strictEqual((await send()).status, 422);
  assert.deepStrictEqual(await counts(), before);
});

test('S12.10d4: steps saved without a code are listed once, with no patient data; a coded answer takes a step off; viewer is refused', { skip }, async () => {
  const list = async () => (await call('nurse', '/coding/pathway-steps')).body;
  answer = { status: 'ok', pathways: [{ ...fever, pathwayId: 'x.demo', steps: [{ id: 'a', label: 'Step A' }] }] };
  const save = (patient) => call('doctor', `/patients/${patient}/pathway-form/save`, { pathwayId: 'x.demo', pathwayVersion: '0.1.0', answers: { a: 'completed' } });
  await save('p1'); await save('p2');
  const mine = (b) => b.items.filter((x) => x.pathway.startsWith('x.demo'));
  assert.deepStrictEqual(mine(await list()), [{ pathway: 'x.demo-0.1.0', step: 'a', text: 'Step A' }]);
  answer.pathways[0].steps[0].code = { system: 'http://loinc.org', code: '8310-5' };
  await save('p1');
  assert.deepStrictEqual(mine(await list()), []);
  assert.strictEqual((await call('viewer', '/coding/pathway-steps')).status, 403);
});
