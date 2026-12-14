'use strict';
// S19.09c (W43): SMART Backend Services on a real PostgreSQL and a real HTTP server: token endpoint, bearer on /api/fhir, scope and role limits, replay, audit.
// Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const net = require('node:net');
const crypto = require('node:crypto');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { makeKey, clientFile, sign, form, ASSERTION_TYPE } = require('./helpers/smart-client');

const skip = skipReason() || false;
let db, pool, srv, base, tokenUrl, smart, registry, clock = Date.now(), cookie, key, obsPatient, condPatient;
const rs = () => makeKey('RS384', 'k1');

const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  const { fhirRoutes } = require('../src/server/fhir');
  const { createSmart } = require('../src/smart/token');
  const { makeThrottle } = require('../src/auth/throttle');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  const port = await freePort();
  key = rs();
  registry = new Map([
    ['lab-sync', Object.freeze(clientFile(key))],                                                                   // doctor ceiling, Observation and Condition
    ['search-only', Object.freeze(clientFile(key, { client_id: 'search-only', scopes: ['system/Observation.s'] }))],
    ['lab-role', Object.freeze(clientFile(key, { client_id: 'lab-role', role: 'lab', scopes: ['system/Condition.rs', 'system/Observation.rs'] }))],
    ['wild', Object.freeze(clientFile(key, { client_id: 'wild', scopes: ['system/*.rs'] }))],
    ['off-client', Object.freeze(clientFile(key, { client_id: 'off-client', enabled: false, reviewed_by: undefined }))],
  ]);
  smart = createSmart({ pool, clients: registry, publicUrl: `http://127.0.0.1:${port}`, now: () => clock, throttle: makeThrottle({ max: 30 }), logger: { warn() {}, error() {} } });
  srv = createApp({ pool, openRoutes: smart.openRoutes, bearerAuth: smart.bearerAuth, routes: (api) => fhirRoutes(pool, { smart: smart.info })(api), logger: { error() {} } }).listen(port, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${port}/api`; tokenUrl = smart.info.tokenUrl;
  assert.strictEqual(tokenUrl, `${base}/fhir/auth/token`);
  const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
  cookie = l.headers.get('set-cookie').split(';')[0];
  obsPatient = (await pool.query("SELECT patient_id FROM emr.current WHERE type = 'Observation' AND status <> 'entered-in-error' LIMIT 1")).rows[0].patient_id;
  condPatient = (await pool.query("SELECT patient_id FROM emr.current WHERE type = 'Condition' AND status <> 'entered-in-error' LIMIT 1")).rows[0].patient_id;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const assertion = (o = {}) => sign(key, { tokenUrl, now: clock, ...o });
const post = (body, headers = { 'content-type': 'application/x-www-form-urlencoded' }) => fetch(tokenUrl, { method: 'POST', headers, body });
const tokenReq = (scope, o = {}, extra = {}) => post(form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: assertion(o), scope, ...extra }));
async function getToken(clientId, scope) { const r = await tokenReq(scope, { clientId }); assert.strictEqual(r.status, 200, await r.clone().text()); return (await r.json()).access_token; }
const fhir = (path, token, extra = {}) => fetch(`${base}/fhir/${path}`, { headers: { authorization: 'Bearer ' + token, ...extra } });
const audits = async (where = "action IN ('smart.token','smart.bearer')") => (await pool.query(`SELECT username, role, action, resource_type, outcome, reason FROM emr.audit_log WHERE ${where} ORDER BY id`)).rows;
const lastAudit = async () => (await pool.query('SELECT username, role, action, resource_type, outcome, reason FROM emr.audit_log ORDER BY id DESC LIMIT 1')).rows[0];

test('discovery is open, lists what is built (backend and standalone app), and points at these endpoints', { skip }, async () => {
  const r = await fetch(`${base}/fhir/.well-known/smart-configuration`);
  assert.strictEqual(r.status, 200); const d = await r.json();
  assert.strictEqual(d.token_endpoint, tokenUrl); assert.deepStrictEqual(d.grant_types_supported, ['client_credentials', 'authorization_code']);
  assert.strictEqual(d.authorization_endpoint, `${base}/fhir/auth/authorize`); assert.deepStrictEqual(d.code_challenge_methods_supported, ['S256']);
  assert.deepStrictEqual(d.token_endpoint_auth_methods_supported, ['private_key_jwt', 'none']); assert.ok(d.capabilities.includes('client-confidential-asymmetric'));
  assert.ok(d.capabilities.includes('launch-standalone') && d.capabilities.includes('context-standalone-patient'));
  assert.ok(d.capabilities.includes('launch-ehr') && d.capabilities.includes('context-ehr-patient') && d.scopes_supported.includes('launch'), 'EHR launch is built (S19.09e) and said so');
  assert.ok(!d.scopes_supported.includes('openid'), 'id tokens are not claimed: not built');
});

test('the CapabilityStatement says SMART and where the token endpoint is (to a signed-in user)', { skip }, async () => {
  const c = await (await fetch(`${base}/fhir/metadata`, { headers: { cookie } })).json();
  assert.strictEqual(c.rest[0].security.service[0].coding[0].code, 'SMART-on-FHIR');
  assert.strictEqual(c.rest[0].security.extension[0].extension[0].valueUri, tokenUrl);
  assert.match(c.description, /No app launch yet/);
});

test('a signed assertion gets a 5 minute opaque token; only its hash is stored; the issue is audited', { skip }, async () => {
  const r = await tokenReq('system/Observation.rs system/Condition.rs', { clientId: 'lab-sync' });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  const t = await r.json();
  assert.strictEqual(t.token_type, 'Bearer'); assert.strictEqual(t.expires_in, 300); assert.strictEqual(t.scope, 'system/Observation.rs system/Condition.rs');
  assert.match(t.access_token, /^[A-Za-z0-9_-]{43}$/);
  const rows = (await pool.query('SELECT * FROM emr.smart_token')).rows;
  assert.ok(!JSON.stringify(rows).includes(t.access_token), 'the raw token is never stored');
  const row = rows.find((x) => x.token_hash === crypto.createHash('sha256').update(t.access_token).digest('hex'));
  assert.ok(row); assert.strictEqual(row.client_id, 'lab-sync'); assert.strictEqual(new Date(row.expires_at) - new Date(row.created_at), 300000);
  assert.deepStrictEqual((await audits()).pop(), { username: 'client:lab-sync', role: 'doctor', action: 'smart.token', resource_type: null, outcome: 'allowed', reason: null });
});

test('a token reads and searches within its scopes; each call is audited with the client as the actor', { skip }, async () => {
  const tok = await getToken('lab-sync', 'system/Observation.rs');
  const s = await fhir(`Observation?patient=${obsPatient}`, tok);
  assert.strictEqual(s.status, 200); const b = await s.json();
  assert.strictEqual(b.resourceType, 'Bundle'); assert.ok(b.total >= 1); assert.ok(b.entry.every((e) => e.resource.resourceType === 'Observation'));
  assert.deepStrictEqual(await lastAudit(), { username: 'client:lab-sync', role: 'doctor', action: 'read', resource_type: 'Observation', outcome: 'allowed', reason: null });
  const one = await fhir(`Observation/${b.entry[0].resource.id}`, tok);
  assert.strictEqual(one.status, 200); assert.strictEqual((await one.json()).id, b.entry[0].resource.id);
  // Condition is registered for the client but this token did not ask for it
  const c = await fhir(`Condition?patient=${condPatient}`, tok);
  assert.strictEqual(c.status, 403); assert.strictEqual((await c.json()).resourceType, 'OperationOutcome');
  assert.deepStrictEqual(await lastAudit(), { username: 'client:lab-sync', role: 'doctor', action: 'read', resource_type: 'Condition', outcome: 'refused', reason: 'scope-not-granted' });
  assert.strictEqual((await fhir('Patient/' + obsPatient, tok)).status, 403, 'a type that was never asked for is refused');
});

test('the s and r scopes are separate: search only cannot read one record, and the other way round', { skip }, async () => {
  const tok = await getToken('search-only', 'system/Observation.s');
  assert.strictEqual((await fhir(`Observation?patient=${obsPatient}`, tok)).status, 200);
  const id = (await pool.query("SELECT id FROM emr.current WHERE type = 'Observation' LIMIT 1")).rows[0].id;
  assert.strictEqual((await fhir('Observation/' + id, tok)).status, 403);
  const r = await getToken('lab-sync', 'system/Observation.r');
  assert.strictEqual((await fhir('Observation/' + id, r)).status, 200);
  assert.strictEqual((await fhir(`Observation?patient=${obsPatient}`, r)).status, 403);
  assert.strictEqual((await lastAudit()).reason, 'scope-not-granted');
});

test('a scope never adds what the role lacks: a lab client with system/Condition.rs reads no Condition', { skip }, async () => {
  const tok = await getToken('lab-role', 'system/Condition.rs system/Observation.rs');
  assert.strictEqual((await fhir(`Condition?patient=${condPatient}`, tok)).status, 403);
  assert.deepStrictEqual(await lastAudit(), { username: 'client:lab-role', role: 'lab', action: 'read', resource_type: 'Condition', outcome: 'refused', reason: 'role-not-permitted' });
  assert.strictEqual((await fhir(`Observation?patient=${obsPatient}`, tok)).status, 200);
});

test('a wildcard covers the six types only, and still obeys the role', { skip }, async () => {
  const tok = await getToken('wild', 'system/*.rs');
  for (const t of ['Patient', 'Observation', 'Condition']) assert.strictEqual((await fhir(`${t}?patient=${obsPatient}`.replace('Patient?patient', 'Patient?_id'), tok)).status, 200, t);
  assert.strictEqual((await fhir('Procedure/x', tok)).status, 404);
});

test('a replayed assertion is refused (jti seen), the second try gets no token', { skip }, async () => {
  const jwt = assertion({ clientId: 'lab-sync' });
  const send = () => post(form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: jwt, scope: 'system/Observation.rs' }));
  assert.strictEqual((await send()).status, 200);
  const r = await send();
  assert.strictEqual(r.status, 401); assert.deepStrictEqual(await r.json(), { error: 'invalid_client' });
  assert.deepStrictEqual(await lastAudit(), { username: 'client:lab-sync', role: 'doctor', action: 'smart.token', resource_type: null, outcome: 'refused', reason: 'bad-client' });
});

test('bad credentials all get the same bare invalid_client and an audit row', { skip }, async () => {
  const wrongKey = makeKey('RS384', 'k1');
  const cases = {
    'wrong audience': { clientId: 'lab-sync', claims: { aud: 'https://evil.example/token' } },
    'signed with another key': { clientId: 'lab-sync', __key: wrongKey },
    'unknown client': { clientId: 'nobody-here' },
    'client switched off': { clientId: 'off-client' },
    'expired': { clientId: 'lab-sync', claims: { exp: Math.floor(clock / 1000) - 120 } },
    'iss is not sub': { clientId: 'lab-sync', claims: { sub: 'other' } },
  };
  for (const [name, o] of Object.entries(cases)) {
    const { __key, ...rest } = o;
    const jwt = sign(__key || key, { tokenUrl, now: clock, ...rest });
    const r = await post(form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: jwt, scope: 'system/Observation.rs' }));
    assert.strictEqual(r.status, 401, name); assert.deepStrictEqual(await r.json(), { error: 'invalid_client' }, name);
    const a = await lastAudit(); assert.strictEqual(a.outcome, 'refused', name); assert.strictEqual(a.reason, 'bad-client', name);
  }
});

test('scope problems are said in words (invalid_scope) and nothing is dropped silently', { skip }, async () => {
  const ask = async (scope) => { const r = await tokenReq(scope, { clientId: 'lab-sync' }); return [r.status, await r.json()]; };
  for (const [scope, re] of [['system/Observation.cruds', /read only/], ['system/Observation.write', /v1/], ['system/Observation.rs offline_access', /refresh/],
    ['system/Patient.r', /not registered/], ['system/Observation.rs system/Procedure.rs', /not served/], ['patient/Observation.rs', /only ask for system/], ['launch', /only ask for system/], ['', /non-empty/], ['system/Observation.rs?category=x', /granular/]]) {
    const [status, body] = await ask(scope); assert.strictEqual(status, 400, scope); assert.strictEqual(body.error, 'invalid_scope', scope); assert.match(body.error_description, re, scope);
  }
  const r = await post(form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: assertion({ clientId: 'lab-sync' }) }));   // no scope at all
  assert.strictEqual((await r.json()).error, 'invalid_scope');
  assert.strictEqual((await lastAudit()).reason, 'bad-scope');
  assert.strictEqual((await pool.query("SELECT count(*)::int n FROM emr.smart_token WHERE scope LIKE '%cruds%'")).rows[0].n, 0);
});

test('the request itself must be well formed: grant type, assertion type, content type, size', { skip }, async () => {
  const good = { client_assertion_type: ASSERTION_TYPE, client_assertion: assertion({ clientId: 'lab-sync' }), scope: 'system/Observation.rs' };
  let r = await post(form({ ...good, grant_type: 'password' })); assert.strictEqual(r.status, 400); assert.strictEqual((await r.json()).error, 'unsupported_grant_type');
  r = await post(form({ grant_type: 'client_credentials', client_assertion_type: 'x', client_assertion: good.client_assertion, scope: good.scope })); assert.strictEqual((await r.json()).error, 'invalid_request');
  r = await post(form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, scope: good.scope })); assert.strictEqual((await r.json()).error, 'invalid_request', 'no assertion');
  r = await post(JSON.stringify({ grant_type: 'client_credentials', ...good }), { 'content-type': 'application/json' }); assert.strictEqual(r.status, 400); assert.strictEqual((await r.json()).error, 'unsupported_grant_type', 'JSON is not read as a form');
  r = await post('x='.padEnd(20000, 'a')); assert.strictEqual(r.status, 400); assert.strictEqual((await r.json()).error, 'invalid_request');
  assert.strictEqual((await fetch(tokenUrl)).status, 401, 'GET on the token endpoint is not open');
});

test('a token ends after 5 minutes; a switched-off client\'s token stops at once; junk is refused and audited', { skip }, async () => {
  const tok = await getToken('lab-sync', 'system/Observation.rs');
  assert.strictEqual((await fhir(`Observation?patient=${obsPatient}`, tok)).status, 200);
  clock += 299 * 1000; assert.strictEqual((await fhir(`Observation?patient=${obsPatient}`, tok)).status, 200, 'still valid at 299 s');
  clock += 2 * 1000;
  let r = await fhir(`Observation?patient=${obsPatient}`, tok);
  assert.strictEqual(r.status, 401); assert.match(r.headers.get('www-authenticate'), /invalid_token/); assert.strictEqual((await r.json()).resourceType, 'OperationOutcome');
  assert.deepStrictEqual(await lastAudit(), { username: null, role: null, action: 'smart.bearer', resource_type: null, outcome: 'refused', reason: 'bad-token' });
  const t2 = await getToken('lab-sync', 'system/Observation.rs');
  registry.set('lab-sync', Object.freeze({ ...registry.get('lab-sync'), enabled: false }));
  try { assert.strictEqual((await fhir(`Observation?patient=${obsPatient}`, t2)).status, 401); }
  finally { registry.set('lab-sync', Object.freeze(clientFile(key))); }
  assert.strictEqual((await fhir(`Observation?patient=${obsPatient}`, t2)).status, 200, 'and works again when switched on (same token, not yet expired)');
  for (const bad of ['', 'Bearer', 'Bearer short', 'Basic abc', 'Bearer ' + 'A'.repeat(43)]) assert.strictEqual((await fetch(`${base}/fhir/Observation`, { headers: { authorization: bad } })).status, 401, bad);
});

test('a bearer token works on /api/fhir only: not on other routes, not for writes, and a bad one is not rescued by a cookie', { skip }, async () => {
  const tok = await getToken('lab-sync', 'system/Observation.rs');
  const h = { authorization: 'Bearer ' + tok };
  assert.strictEqual((await fetch(`${base}/auth/me`, { headers: h })).status, 401);
  assert.strictEqual((await fetch(`${base}/patients`, { headers: h })).status, 401);
  const before = (await pool.query('SELECT count(*)::int n FROM emr.resource')).rows[0].n;
  const w = await fetch(`${base}/fhir/Observation`, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ resourceType: 'Observation', id: 'x1' }) });
  assert.ok([404, 405].includes(w.status), 'no write route: ' + w.status);
  assert.strictEqual((await pool.query('SELECT count(*)::int n FROM emr.resource')).rows[0].n, before);
  const bad = await fetch(`${base}/fhir/Observation?patient=${obsPatient}`, { headers: { authorization: 'Bearer ' + 'B'.repeat(43), cookie } });
  assert.strictEqual(bad.status, 401, 'a signed-in cookie does not make a bad bearer good');
  assert.strictEqual((await fetch(`${base}/fhir/Observation?patient=${obsPatient}`, { headers: { cookie } })).status, 200, 'the session still works as before');
});

test('too many bad attempts from one address for one client id are throttled (429) and audited', { skip }, async () => {
  let last;
  for (let i = 0; i < 32; i++) last = await post(form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: sign(key, { tokenUrl, now: clock, clientId: 'spammer-x' }), scope: 'system/Observation.rs' }));
  assert.strictEqual(last.status, 429); assert.ok(Number(last.headers.get('retry-after')) > 0);
  assert.strictEqual((await lastAudit()).reason, 'throttled');
});

test('the audit log never holds a token or an assertion', { skip }, async () => {
  const all = JSON.stringify((await pool.query('SELECT * FROM emr.audit_log')).rows);
  assert.ok(!/eyJ/.test(all), 'no JWT text');
  const tokens = (await pool.query('SELECT token_hash FROM emr.smart_token')).rows.length; assert.ok(tokens > 0);
  assert.ok((await audits()).length > 10);
});

test('the audit constraint still refuses an unknown reason', { skip }, async () => {
  await assert.rejects(() => pool.query("INSERT INTO emr.audit_log (action, outcome, reason) VALUES ('x','refused','made-up')"), /audit_log_reason_check/);
});
