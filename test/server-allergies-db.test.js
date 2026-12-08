'use strict';
// S4.03a: substance search and allergy routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const RX = 'http://www.nlm.nih.gov/research/umls/rxnorm', SCT = 'http://snomed.info/sct';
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
  srv = createApp({ pool, routes: (api) => { require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/allergies').allergyRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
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
const list = async (pid) => (await call('doctor', `/patients/${pid}/allergies`)).body.allergies;
const stored = async (id) => (await pool.query("SELECT json FROM emr.current c JOIN emr.resource r USING (type, id, version) WHERE c.type = 'AllergyIntolerance' AND c.id = $1", [id])).rows[0].json;

test('substance search gives RxNorm and SNOMED CT concepts, with the system named', { skip }, async () => {
  const r = await call('doctor', '/terminology/substances?q=penicillin');
  assert.deepStrictEqual(r.body.concepts.filter((c) => c.code === '7980').map((c) => [c.system, c.display, c.status]), [['rxnorm', 'Penicillin G', 'unverified']]);
  assert.ok((await call('doctor', '/terminology/substances?q=rash')).body.concepts.some((c) => c.system === 'snomed' && c.code === '271807003'));
  assert.strictEqual((await call('doctor', '/terminology/substances')).status, 400);
  assert.strictEqual((await call('lab', '/terminology/substances?q=penicillin')).status, 403);
});

test('a drug allergy: added, listed, status changed, entered in error; the display comes from the terminology', { skip }, async () => {
  const pid = await patient(), url = `/patients/${pid}/allergies`;
  const added = await call('nurse', url, { system: 'rxnorm', code: '7980', criticality: 'high', onset: '2018-04-02', display: 'made up by caller' });
  assert.strictEqual(added.status, 201);
  const one = `${url}/${added.body.id}`;
  const rec = await stored(added.body.id);
  assert.deepStrictEqual([rec.code.coding[0].system, rec.code.coding[0].display, rec.category], [RX, 'Penicillin G', ['medication']]);
  let [a] = await list(pid);
  assert.deepStrictEqual([a.system, a.code, a.display, a.category, a.criticality, a.clinicalStatus, a.verificationStatus, a.onset, a.version],
    ['rxnorm', '7980', 'Penicillin G', 'medication', 'high', 'active', 'confirmed', '2018-04-02', 1]);
  assert.deepStrictEqual((await call('doctor', one + '/status', { clinicalStatus: 'inactive', expectedVersion: 1 })).body, { id: added.body.id, version: 2 });
  assert.strictEqual((await call('doctor', one + '/status', { clinicalStatus: 'active', expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('doctor', one + '/status', { clinicalStatus: 'active' })).status, 400);
  assert.strictEqual((await call('doctor', one + '/status', { clinicalStatus: 'cured', expectedVersion: 2 })).status, 400);
  [a] = await list(pid);
  assert.deepStrictEqual([a.clinicalStatus, a.version], ['inactive', 2]);
  assert.strictEqual((await call('nurse', one + '/entered-in-error', { expectedVersion: 1 })).status, 409);
  assert.strictEqual((await call('nurse', one + '/entered-in-error', { expectedVersion: 2 })).status, 200);
  assert.deepStrictEqual(await list(pid), []);
});

test('a SNOMED CT allergy needs a non-drug category, and an RxNorm one is a drug allergy (E-05)', { skip }, async () => {
  const { saveRelease } = require('../src/terminology/store');
  const { makeCatalog } = require('../src/terminology');
  const c = await pool.connect();
  await saveRelease(c, makeCatalog([{ system: SCT, code: '9990001', display: 'Synthetic peanut', version: 'sct-test', status: 'verified' }], 'test'));
  c.release();
  const pid = await patient(), url = `/patients/${pid}/allergies`;
  assert.strictEqual((await call('doctor', '/terminology/substances?q=synthetic peanut')).body.concepts[0].status, 'verified');
  const ok = await call('doctor', url, { system: 'snomed', code: '9990001', category: 'food' });
  assert.strictEqual(ok.status, 201);
  assert.deepStrictEqual([(await stored(ok.body.id)).code.coding[0].system, (await stored(ok.body.id)).category], [SCT, ['food']]);
  for (const bad of [{ system: 'snomed', code: '9990001' }, { system: 'snomed', code: '9990001', category: 'medication' }, { system: 'rxnorm', code: '7980', category: 'food' }]) {
    assert.strictEqual((await call('doctor', url, bad)).status, 400, JSON.stringify(bad));
  }
  // a loaded SNOMED release replaces the demo subset: the demo rash is no longer a known SNOMED code
  assert.strictEqual((await call('doctor', url, { system: 'snomed', code: '271807003', category: 'environment' })).status, 400);
});

test('refused roles, another patient and bad input write nothing', { skip }, async () => {
  const a = await patient(), b = await patient();
  const { id } = (await call('doctor', `/patients/${a}/allergies`, { system: 'rxnorm', code: '7980' })).body;
  const rows = async () => +(await pool.query("SELECT count(*) n FROM emr.resource WHERE type = 'AllergyIntolerance'")).rows[0].n;
  const before = await rows();
  for (const who of ['viewer', 'lab', 'admin']) {
    for (const [path, body] of [['', { system: 'rxnorm', code: '7980' }], [`/${id}/status`, { clinicalStatus: 'resolved', expectedVersion: 1 }], [`/${id}/entered-in-error`, { expectedVersion: 1 }]]) {
      assert.strictEqual((await call(who, `/patients/${a}/allergies${path}`, body)).status, 403, who + path);
    }
  }
  assert.strictEqual((await call('lab', `/patients/${a}/allergies`)).status, 403);
  assert.strictEqual((await call('viewer', `/patients/${a}/allergies`)).status, 200);
  assert.strictEqual((await call('doctor', `/patients/${b}/allergies/${id}/status`, { clinicalStatus: 'resolved', expectedVersion: 1 })).status, 404);
  assert.strictEqual((await call('doctor', `/patients/${b}/allergies/${id}/entered-in-error`, { expectedVersion: 1 })).status, 404);
  for (const bad of [{}, { system: 'loinc', code: '8310-5' }, { system: 'rxnorm', code: 7980 }, { system: 'rxnorm', code: '999999' }, { system: 'rxnorm', code: '6809', criticality: 'severe' },
    { system: 'rxnorm', code: '7980', onset: 'yesterday' }, { system: 'rxnorm', code: '7980', verificationStatus: 'refuted' }]) {
    assert.strictEqual((await call('doctor', `/patients/${a}/allergies`, bad)).status, 400, JSON.stringify(bad));
  }
  assert.strictEqual((await call('doctor', '/patients/no-such/allergies', { system: 'rxnorm', code: '7980' })).status, 400);
  assert.strictEqual(await rows(), before);
  assert.strictEqual((await call('doctor', '/patients/no-such/allergies')).status, 404);
});
