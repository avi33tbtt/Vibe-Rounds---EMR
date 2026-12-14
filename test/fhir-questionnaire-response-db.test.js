'use strict';
// S20.04d4c2 (W19): our EMR serves QuestionnaireResponse, read and search only, to a SMART token with system/QuestionnaireResponse.rs (VCF $populate reads it). Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const net = require('node:net');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { makeKey, clientFile, sign, form, ASSERTION_TYPE } = require('./helpers/smart-client');
const { parseScopes } = require('../src/smart/scopes');
const { capabilityStatement, FHIR_TYPES, SERVED_TYPES } = require('../src/fhir/capability');
const S = require('../src/store/resources');

const skip = skipReason() || false;
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
let db, pool, srv, base, tokenUrl, key, cookie, user; const clock = Date.now();
const qr = (id, patient, status = 'completed') => ({ resourceType: 'QuestionnaireResponse', id, status, questionnaire: 'urn:vcf:questionnaire:body-temperature|1', subject: { reference: 'Patient/' + patient }, item: [{ linkId: 't', answer: [{ valueDecimal: 38.6 }] }] });

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg'); const { createApp } = require('../src/server/app'); const { fhirRoutes } = require('../src/server/fhir');
  const { createSmart } = require('../src/smart/token'); const { makeThrottle } = require('../src/auth/throttle');
  db = await makeFixtureStore(); user = db.users.doctor;
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  const port = await freePort(); key = makeKey();
  const registry = new Map([
    ['forms', Object.freeze(clientFile(key, { client_id: 'forms', role: 'doctor', scopes: ['system/QuestionnaireResponse.rs'] }))],
    ['obs-only', Object.freeze(clientFile(key, { client_id: 'obs-only', role: 'doctor', scopes: ['system/Observation.rs'] }))],
    ['lab', Object.freeze(clientFile(key, { client_id: 'lab', role: 'lab', scopes: ['system/QuestionnaireResponse.rs'] }))],
  ]);
  const smart = createSmart({ pool, clients: registry, publicUrl: `http://127.0.0.1:${port}`, now: () => clock, throttle: makeThrottle({ max: 50 }), logger: { warn() {}, error() {} } });
  srv = createApp({ pool, openRoutes: smart.openRoutes, bearerAuth: smart.bearerAuth, routes: (api) => fhirRoutes(pool, { smart: smart.info })(api), logger: { error() {} } }).listen(port, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${port}/api`; tokenUrl = smart.info.tokenUrl;
  const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
  cookie = l.headers.get('set-cookie').split(';')[0];
  const c = await pool.connect();
  try { await S.create(c, user, qr('qr-1', 'pt-dm2-a')); await S.create(c, user, qr('qr-2', 'pt-dm2-a')); await S.markEnteredInError(c, user, 'QuestionnaireResponse', 'qr-2'); await S.create(c, user, qr('qr-3', 'pt-htn-b')); } finally { c.release(); }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const tokenFor = async (clientId, scope) => {
  const a = sign(key, { clientId, tokenUrl });
  const r = await fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: a, scope }) });
  assert.strictEqual(r.status, 200, await r.clone().text()); return (await r.json()).access_token;
};
const get = (path, token) => fetch(base + '/fhir/' + path, { headers: token ? { authorization: 'Bearer ' + token } : { cookie } });

test('scope and statement: system/QuestionnaireResponse.rs is accepted, a write is not; the tier 1 list is unchanged', () => {
  assert.strictEqual(parseScopes('system/QuestionnaireResponse.rs').unsupported.length, 0);
  assert.strictEqual(parseScopes('system/QuestionnaireResponse.c').granted.length, 0);
  assert.deepStrictEqual(FHIR_TYPES.includes('QuestionnaireResponse'), false);
  assert.deepStrictEqual(SERVED_TYPES.slice(-1), ['QuestionnaireResponse']);
  const r = capabilityStatement().rest[0].resource.find((x) => x.type === 'QuestionnaireResponse');
  assert.deepStrictEqual(r.interaction.map((i) => i.code), ['read', 'search-type']);
  assert.deepStrictEqual(r.searchParam.map((p) => p.name), ['patient']);
});

test('a token with system/QuestionnaireResponse.rs searches by patient and reads by id; a form entered in error is not returned', { skip }, async () => {
  const t = await tokenFor('forms', 'system/QuestionnaireResponse.rs');
  const s = await get('QuestionnaireResponse?patient=pt-dm2-a', t); assert.strictEqual(s.status, 200, await s.clone().text());
  const b = await s.json(); assert.deepStrictEqual(b.entry.map((e) => e.resource.id), ['qr-1']); assert.strictEqual(b.entry[0].resource.item[0].answer[0].valueDecimal, 38.6);
  const g = await get('QuestionnaireResponse/qr-1', t); assert.strictEqual(g.status, 200); assert.strictEqual((await g.json()).subject.reference, 'Patient/pt-dm2-a');
  assert.strictEqual((await get('QuestionnaireResponse/qr-2', t)).status, 410);
  const none = await (await get('QuestionnaireResponse?patient=pt-fever-d', t)).json();
  assert.deepStrictEqual([none.total, none.entry || []], [0, []], 'a patient with no form: a real empty answer (the server did read)');
});

test('refusals: a token without the scope is 403 (search and read), a role that cannot read forms is 403, no token is 401; nothing is written', { skip }, async () => {
  const before = Number((await pool.query("SELECT count(*) AS n FROM emr.resource WHERE type = 'QuestionnaireResponse'")).rows[0].n);
  const o = await tokenFor('obs-only', 'system/Observation.rs');
  assert.strictEqual((await get('QuestionnaireResponse?patient=pt-dm2-a', o)).status, 403);
  assert.strictEqual((await get('QuestionnaireResponse/qr-1', o)).status, 403);
  const l = await tokenFor('lab', 'system/QuestionnaireResponse.rs');
  assert.strictEqual((await get('QuestionnaireResponse?patient=pt-dm2-a', l)).status, 403);
  const n = await fetch(base + '/fhir/QuestionnaireResponse?patient=pt-dm2-a'); assert.strictEqual(n.status, 401);
  const w = await fetch(base + '/fhir', { method: 'POST', headers: { 'content-type': 'application/fhir+json', authorization: 'Bearer ' + (await tokenFor('forms', 'system/QuestionnaireResponse.rs')) }, body: JSON.stringify({ resourceType: 'Bundle', type: 'transaction', entry: [] }) });
  assert.ok(w.status >= 400);
  assert.strictEqual(Number((await pool.query("SELECT count(*) AS n FROM emr.resource WHERE type = 'QuestionnaireResponse'")).rows[0].n), before);
});
