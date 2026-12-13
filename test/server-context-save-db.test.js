'use strict';
// S14.08a: save-one-element route on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL and EMR_MARKET_DIR. PROTOTYPE. Synthetic data only.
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

test('save one element: asked, saved, refused', { skip }, async () => {
  const base = await serve({ contentDir: dir, demo: true });
  const pid = (await call(base, 'doctor', '/patients', { family: 'Test', given: 'Asha', gender: 'female', birthDate: '1990-03-05' })).body.patient.id;
  const made = await call(base, 'doctor', `/patients/${pid}/encounters`, { class: 'AMB' });
  const enc = (made.body.encounter || made.body).id;
  const save = (who, body) => call(base, who, `/encounters/${enc}/elements`, body);
  const count = async () => Number((await pool.query("SELECT count(*) AS n FROM emr.resource WHERE type IN ('Observation', 'Provenance')")).rows[0].n);

  // nothing asked yet: the temperature is refused, nothing stored
  assert.strictEqual((await save('doctor', { elementId: 'core.body-temperature', value: 38.6 })).status, 409);
  assert.strictEqual(await count(), 0);

  // fever recorded by the engine's own writer, then the temperature is asked
  const content = loadInstalled(dir);
  const fever = content.find((e) => e.id === 'core.fever' && e.type === 'encyclopedia-element').json;
  const user = (await A.login(pool, 'doctor', PW)).user;
  const client = await pool.connect();
  try { await writeElement(client, user, { patientId: pid, encounterId: enc, element: fever, value: true }); } finally { client.release(); }
  const before = await count();

  for (const [who, status] of [['viewer', 403], ['lab', 403], ['admin', 403], [null, 401]]) {
    assert.strictEqual((await save(who, { elementId: 'core.body-temperature', value: 38.6 })).status, status, String(who));
  }
  assert.strictEqual((await call(base, 'doctor', '/encounters/nope/elements', { elementId: 'core.body-temperature', value: 38.6 })).status, 404);
  assert.strictEqual((await save('doctor', { elementId: 'core.body-temperature', value: 38.6, extra: 1 })).status, 400);   // an unknown body field is a bad body, like the other routes
  assert.strictEqual((await save('doctor', { elementId: 'core.body-temperature', value: 'warm' })).status, 422);
  assert.strictEqual((await save('doctor', { elementId: 'core.body-temperature', value: 99 })).status, 422);
  assert.strictEqual(await count(), before, 'nothing stored on refusal');

  const ok = await save('nurse', { elementId: 'core.body-temperature', value: 38.6 });
  assert.strictEqual(ok.status, 201);
  assert.ok(ok.body.id && ok.body.provenanceId);
  assert.deepStrictEqual(ok.body.context.elements, [], 'the temperature is no longer asked');
  assert.deepStrictEqual(ok.body.context.pathways.map((p) => p.id), ['core.fever-trajectory']);
  assert.strictEqual(await count(), before + 2);
  assert.strictEqual((await save('doctor', { elementId: 'core.body-temperature', value: 38.9 })).status, 409, 'not asked twice');

  const down = await call(await serve({ contentDir: path.join(tmp, 'none'), demo: true }), 'doctor', `/encounters/${enc}/elements`, { elementId: 'core.body-temperature', value: 38.6 });
  assert.strictEqual(down.status, 503);
  assert.strictEqual(await count(), before + 2);
});
