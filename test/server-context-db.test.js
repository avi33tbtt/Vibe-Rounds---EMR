'use strict';
// S14.07: context route on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL and EMR_MARKET_DIR. PROTOTYPE. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const { installContent, loadInstalled } = require('../src/context/content');
const { writeElement } = require('../src/context/writer');

const ADMIN = process.env.EMR_TEST_ADMIN_URL, MARKET = process.env.EMR_MARKET_DIR;
const skip = ADMIN && MARKET ? false : 'EMR_TEST_ADMIN_URL and EMR_MARKET_DIR are needed';
const PW = 'correct horse battery';
let admin, pool, servers = [], dbName, tmp, dir;

async function serve(opts) {
  const { createApp } = require('../src/server/app');
  const quiet = { error() {} };
  const srv = createApp({ pool, logger: quiet, routes: (api) => {
    require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/encounters').encounterRoutes(pool)(api);
    require('../src/server/context').contextRoutes(pool, { logger: quiet, ...opts })(api); } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  servers.push(srv);
  return `http://127.0.0.1:${srv.address().port}/api`;
}
const call = async (base, who, url, body) => {
  const headers = { 'content-type': 'application/json' };
  if (who) {
    const login = await fetch(base + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) });
    headers.cookie = login.headers.get('set-cookie').split(';')[0];
  }
  const r = await fetch(base + url, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  return { status: r.status, body: await r.json() };
};

test.before(async () => {
  if (skip) return;
  const { Client, Pool } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  const u = new URL(ADMIN); u.pathname = '/' + dbName;
  pool = new Pool({ connectionString: u.toString() });
  const c = await pool.connect(); await migrate(c); c.release();
  for (const role of ['doctor', 'nurse', 'viewer', 'admin', 'lab']) await A.createUser(pool, { username: role, password: PW, role });
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-context-'));
  dir = path.join(tmp, 'installed');
  installContent(MARKET, dir);
});
test.after(async () => {
  if (skip) return;
  servers.forEach((s) => s.close()); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end();
  fs.rmSync(tmp, { recursive: true });
});

test('permissions, fever visit, outage', { skip }, async () => {
  const base = await serve({ contentDir: dir, demo: true });
  const pid = (await call(base, 'doctor', '/patients', { family: 'Test', given: 'Asha', gender: 'female', birthDate: '1990-03-05' })).body.patient.id;
  const made = await call(base, 'doctor', `/patients/${pid}/encounters`, { class: 'AMB' });
  const enc = (made.body.encounter || made.body).id;
  const url = `/encounters/${enc}/context`;
  for (const [who, status] of [['doctor', 200], ['nurse', 200], ['viewer', 403], ['lab', 403], ['admin', 403], [null, 401]]) {
    assert.strictEqual((await call(base, who, url)).status, status, String(who));
  }
  assert.strictEqual((await call(base, 'doctor', '/encounters/nope/context')).status, 404);
  assert.strictEqual((await call(base, 'viewer', '/encounters/nope/context')).status, 403);
  const audit = await pool.query("SELECT outcome, count(*)::int AS n FROM emr.audit_log WHERE action = 'context.read' GROUP BY outcome ORDER BY outcome");
  assert.deepStrictEqual(audit.rows, [{ outcome: 'allowed', n: 3 }, { outcome: 'refused', n: 4 }]);

  // fever recorded -> temperature asked; temperature recorded -> no longer asked
  const content = loadInstalled(dir);
  const element = (id) => content.find((e) => e.id === id && e.type === 'encyclopedia-element').json;
  const user = (await A.login(pool, 'doctor', PW)).user;
  const client = await pool.connect();
  const write = (id, value) => writeElement(client, user, { patientId: pid, encounterId: enc, element: element(id), value });
  const asked = async () => { const r = (await call(base, 'doctor', url)).body; return { status: r.status, elements: r.elements.map((e) => e.id), pathways: r.pathways.map((p) => p.id) }; };
  try {
    assert.deepStrictEqual(await asked(), { status: 'ok', elements: [], pathways: [] });
    await write('core.fever', true);
    assert.deepStrictEqual(await asked(), { status: 'ok', elements: ['core.body-temperature'], pathways: ['core.fever-trajectory'] });
    await write('core.body-temperature', 38.6);
    assert.deepStrictEqual((await asked()).elements, []);
  } finally { client.release(); }

  const down = await call(await serve({ contentDir: path.join(tmp, 'none'), demo: true }), 'doctor', url);
  assert.strictEqual(down.status, 200);
  assert.deepStrictEqual(down.body, { encounterId: enc, patientId: pid, status: 'unavailable', reason: 'the content or the engine is not available' });
});
