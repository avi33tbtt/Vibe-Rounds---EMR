'use strict';
// S4.07g1: GET /api/terminology/releases on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const S = require('../src/terminology/store');
const { makeCatalog } = require('../src/terminology/index');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const ROLES = ['doctor', 'nurse', 'viewer', 'admin', 'lab'];
const SN = 'http://snomed.info/sct', LN = 'http://loinc.org', RX = 'http://www.nlm.nih.gov/research/umls/rxnorm';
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
  for (const role of ROLES) await A.createUser(pool, { username: role, password: PW, role });
  srv = createApp({ pool, routes: (api) => { require('../src/server/terminology-releases').terminologyReleaseRoutes(pool)(api); }, logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const call = async (who, path = '/terminology/releases') => {
  let headers = { 'content-type': 'application/json' };
  if (who) {
    const login = await fetch(base + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) });
    headers = { ...headers, cookie: login.headers.get('set-cookie').split(';')[0] };
  }
  const r = await fetch(base + path, { headers });
  return { status: r.status, body: await r.json() };
};
const audit = async () => (await pool.query("SELECT username, outcome FROM emr.audit_log WHERE action = 'coding.formulary.read' ORDER BY id")).rows;
const rel = (system, version, codes) => makeCatalog(codes.map((c) => ({ system, code: c, display: 'Concept ' + c, version, status: 'verified' })), 'x');

test('with nothing loaded every system is the unverified demo subset, in a fixed order, with real counts', { skip }, async () => {
  const r = await call('doctor');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.releases.map((x) => x.system), [SN, LN, RX]);
  assert.deepStrictEqual(r.body.releases.map((x) => x.name), ['SNOMED CT', 'LOINC', 'RxNorm']);
  const demo = require('../src/terminology').demo().all();
  for (const x of r.body.releases) {
    assert.deepStrictEqual([x.source, x.status, x.loadedAt, x.otherReleases], ['demo-subset', 'unverified', null, 0], x.name);
    assert.strictEqual(x.release, 'demo-subset');
    assert.strictEqual(x.count, demo.filter((c) => c.system === x.system).length, x.name);
    assert.ok(x.count > 0, x.name);
  }
});

test('a loaded release replaces the demo subset for that system only; the newest loaded release is the one shown', { skip }, async () => {
  const c = await pool.connect();
  try {
    await S.saveRelease(c, rel(LN, 'loinc-2.70', ['1111-1', '2222-2']));
    const one = (await call('nurse')).body.releases;
    const ln = one.find((x) => x.system === LN);
    assert.deepStrictEqual([ln.source, ln.status, ln.release, ln.count, ln.otherReleases], ['loaded', 'verified', 'loinc-2.70', 2, 0]);
    assert.ok(typeof ln.loadedAt === 'string' && !Number.isNaN(Date.parse(ln.loadedAt)));
    assert.strictEqual(one.find((x) => x.system === SN).source, 'demo-subset', 'SNOMED CT is still the demo subset');
    assert.strictEqual(one.find((x) => x.system === RX).source, 'demo-subset', 'RxNorm is still the demo subset');
    await S.saveRelease(c, rel(LN, 'loinc-2.77', ['1111-1', '2222-2', '3333-3']));
    const ln2 = (await call('admin')).body.releases.find((x) => x.system === LN);
    assert.deepStrictEqual([ln2.release, ln2.count, ln2.otherReleases], ['loinc-2.77', 3, 1], 'the release loaded last is current and the older one is counted');
    await S.removeRelease(c, LN, 'loinc-2.77'); await S.removeRelease(c, LN, 'loinc-2.70');
    assert.strictEqual((await call('doctor')).body.releases.find((x) => x.system === LN).source, 'demo-subset', 'removing every release returns to the demo subset');
  } finally { c.release(); }
});

test('doctor, nurse and admin read it; lab, viewer and signed-out do not; each call leaves one audit row', { skip }, async () => {
  const before = (await audit()).length;
  for (const who of ['doctor', 'nurse', 'admin']) assert.strictEqual((await call(who)).status, 200, who);
  for (const who of ['lab', 'viewer']) { const r = await call(who); assert.strictEqual(r.status, 403, who); assert.strictEqual(r.body.releases, undefined, who + ' gets no releases in the answer'); }
  assert.strictEqual((await call(null)).status, 401);
  const rows = (await audit()).slice(before);
  assert.deepStrictEqual(rows.map((x) => [x.username, x.outcome]), [['doctor', 'allowed'], ['nurse', 'allowed'], ['admin', 'allowed'], ['lab', 'refused'], ['viewer', 'refused']]);
});

test('the answer holds only system, release and counts: no concept codes or displays', { skip }, async () => {
  const c = await pool.connect();
  try {
    await S.saveRelease(c, rel(SN, 'rf2-20990101', ['990001001']));
    const text = JSON.stringify((await call('doctor')).body);
    assert.ok(!text.includes('990001001') && !text.includes('Concept 990001001'));
    for (const x of (await call('doctor')).body.releases) assert.deepStrictEqual(Object.keys(x).sort(), ['count', 'loadedAt', 'name', 'otherReleases', 'release', 'source', 'status', 'system']);
    await S.removeRelease(c, SN, 'rf2-20990101');
  } finally { c.release(); }
});
