'use strict';
// S14.09b: engine pathway form routes on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL and EMR_MARKET_DIR. PROTOTYPE. Synthetic data only.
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
const PATHWAY = 'core.fever-trajectory';
let admin, pool, servers = [], dbName, tmp, dir, base, pid, enc, version;

async function serve(opts) {
  const { createApp } = require('../src/server/app');
  const quiet = { error() {} };
  const srv = createApp({ pool, logger: quiet, routes: (api) => {
    require('../src/server/patients').patientRoutes(pool)(api); require('../src/server/encounters').encounterRoutes(pool)(api);
    require('../src/server/encounter-pathway-forms').encounterPathwayFormRoutes(pool, { logger: quiet, ...opts })(api); } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  servers.push(srv);
  return `http://127.0.0.1:${srv.address().port}/api`;
}
const call = async (b, who, url, body) => {
  const headers = { 'content-type': 'application/json' };
  if (who) {
    const login = await fetch(b + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) });
    headers.cookie = login.headers.get('set-cookie').split(';')[0];
  }
  const r = await fetch(b + url, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  return { status: r.status, body: await r.json() };
};
const count = async (type) => Number((await pool.query('SELECT count(*) AS n FROM emr.resource WHERE type = $1', [type])).rows[0].n);
const counts = async () => [await count('QuestionnaireResponse'), await count('Provenance'), await count('Observation')];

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
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-encpath-'));
  dir = path.join(tmp, 'installed');
  installContent(MARKET, dir);
  base = await serve({ contentDir: dir, demo: true });
  pid = (await call(base, 'doctor', '/patients', { family: 'Test', given: 'Asha', gender: 'female', birthDate: '1990-03-05' })).body.patient.id;
  const made = await call(base, 'doctor', `/patients/${pid}/encounters`, { class: 'AMB' });
  enc = (made.body.encounter || made.body).id;
  version = loadInstalled(dir).find((e) => e.id === PATHWAY && e.type === 'trajectory-definition').version;
});
test.after(async () => {
  if (skip) return;
  servers.forEach((s) => s.close()); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end();
  fs.rmSync(tmp, { recursive: true });
});

const FORM = () => `/encounters/${enc}/pathway-form?pathwayId=${PATHWAY}`;
const SAVE = () => `/encounters/${enc}/pathway-form/save`;
const body = (answers, extra) => ({ pathwayId: PATHWAY, pathwayVersion: version, answers, ...extra });

test('a pathway the engine does not suggest is 404 and nothing is stored; then fever makes it available', { skip }, async () => {
  assert.strictEqual((await call(base, 'doctor', FORM())).status, 404);
  assert.strictEqual((await call(base, 'doctor', SAVE(), body({ measure: 'completed' }))).status, 404);
  assert.deepStrictEqual(await counts(), [0, 0, 0]);
  const user = (await A.login(pool, 'doctor', PW)).user;
  const fever = loadInstalled(dir).find((e) => e.id === 'core.fever' && e.type === 'encyclopedia-element').json;
  const client = await pool.connect();
  try { await writeElement(client, user, { patientId: pid, encounterId: enc, element: fever, value: true }); } finally { client.release(); }
});

test('save, change (new version, one Provenance each, Encounter linked, no Observation), same answers write nothing', { skip }, async () => {
  const before = await counts();
  const form = await call(base, 'nurse', FORM());
  assert.deepStrictEqual([form.status, form.body.status, form.body.saved], [200, 'ok', []]);
  assert.strictEqual(form.body.pathwayVersion, version);
  const steps = form.body.questionnaire.item.map((i) => i.linkId.slice(5));
  assert.ok(steps.includes('measure') && steps.includes('recheck'), 'the fever steps come from the engine');
  const first = await call(base, 'nurse', SAVE(), body({ measure: 'in-progress' }));
  assert.deepStrictEqual([first.status, first.body.version], [201, 1]);
  const replaces = { responseId: first.body.responseId, version: 1 };
  const second = await call(base, 'doctor', SAVE(), body({ measure: 'completed' }, { replaces }));
  assert.deepStrictEqual([second.status, second.body.responseId, second.body.version], [201, first.body.responseId, 2]);
  const rows = (await pool.query("SELECT version, json FROM emr.resource WHERE type = 'QuestionnaireResponse' AND id = $1 ORDER BY version", [first.body.responseId])).rows;
  assert.deepStrictEqual(rows.map((r) => [r.version, r.json.status, r.json.encounter.reference]), [[1, 'completed', `Encounter/${enc}`], [2, 'amended', `Encounter/${enc}`]]);
  assert.deepStrictEqual(await counts(), [before[0] + 2, before[1] + 2, before[2]]);
  const same = await call(base, 'doctor', SAVE(), body({ measure: 'completed' }, { replaces: { ...replaces, version: 2 } }));
  assert.deepStrictEqual([same.status, same.body.status], [200, 'unchanged']);
  assert.strictEqual((await call(base, 'doctor', SAVE(), body({ measure: 'not-done' }, { replaces }))).status, 409, 'stale version');
  assert.deepStrictEqual((await call(base, 'doctor', FORM())).body.saved.map((x) => x.version), [2]);
  assert.deepStrictEqual(await counts(), [before[0] + 2, before[1] + 2, before[2]]);
});

test('another encounter does not see or replace these answers', { skip }, async () => {
  const mine = (await call(base, 'doctor', FORM())).body.saved[0];
  const other = (await call(base, 'doctor', `/patients/${pid}/encounters`, { class: 'AMB' }));
  const enc2 = (other.body.encounter || other.body).id;
  // the second encounter has no fever of its own, so the engine suggests nothing there
  assert.strictEqual((await call(base, 'doctor', `/encounters/${enc2}/pathway-form?pathwayId=${PATHWAY}`)).status, 404);
  assert.ok(mine.responseId);
});

test('refusals store nothing: roles, bad body, bad answer, wrong version, unknown encounter, content down', { skip }, async () => {
  const before = await counts();
  for (const who of ['viewer', 'lab', 'admin']) {
    assert.strictEqual((await call(base, who, FORM())).status, 403, who);
    assert.strictEqual((await call(base, who, SAVE(), body({ measure: 'completed' }))).status, 403, who);
  }
  assert.strictEqual((await call(base, null, FORM())).status, 401);
  assert.strictEqual((await call(base, 'doctor', `/encounters/nope/pathway-form?pathwayId=${PATHWAY}`)).status, 404);
  assert.strictEqual((await call(base, 'doctor', `/encounters/${enc}/pathway-form`)).status, 400);
  assert.strictEqual((await call(base, 'doctor', `/encounters/${enc}/pathway-form?pathwayId=bad%20id`)).status, 400);
  for (const a of [{ measure: 'done' }, { nope: 'completed' }, {}]) assert.strictEqual((await call(base, 'doctor', SAVE(), body(a))).status, 422);
  assert.strictEqual((await call(base, 'doctor', SAVE(), { ...body({ measure: 'completed' }), steps: [] })).status, 400, 'unknown body field');
  assert.strictEqual((await call(base, 'doctor', SAVE(), { ...body({ measure: 'completed' }), pathwayVersion: '0.0.9' })).status, 409);
  assert.deepStrictEqual(await counts(), before);
  const down = await call(await serve({ contentDir: path.join(tmp, 'none'), demo: true }), 'doctor', FORM());
  assert.deepStrictEqual([down.status, down.body.status], [200, 'unavailable']);
  assert.deepStrictEqual(await counts(), before);
  const audit = await pool.query("SELECT count(*) AS n FROM emr.audit_log WHERE action = 'pathway.fill' AND outcome = 'refused'");
  assert.ok(Number(audit.rows[0].n) >= 7);
});
