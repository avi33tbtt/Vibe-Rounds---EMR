'use strict';
// S19.09e (W43): SMART EHR launch on a real PostgreSQL and a real HTTP server: "Open app" makes a one-time launch id (5 minutes, this person, this app, this patient);
// the consent page shows the patient the chart had open and never a picker; the token is bound to that patient. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const net = require('node:net');
const crypto = require('node:crypto');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { form } = require('./helpers/smart-client');
const { validateClient } = require('../src/smart/clients');

const skip = skipReason() || false;
let db, pool, srv, origin, base, tokenUrl, clock = Date.now(), pA, pB, obsA, obsB;
const REDIRECT = 'http://localhost:4000/cb', LAUNCH_URI = 'http://localhost:4000/launch';
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const pkce = () => { const verifier = crypto.randomBytes(48).toString('base64url'); return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') }; };
const app = (o) => ({ client_id: 'chart-app', name: 'Chart app', type: 'public-app', enabled: true, reviewed_by: 'Dr Example', role: 'doctor', launch_uri: LAUNCH_URI,
  scopes: ['launch', 'launch/patient', 'patient/Observation.rs', 'patient/Patient.r', 'user/Observation.rs'], redirect_uris: [REDIRECT], ...o });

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
  const port = await freePort(); origin = `http://127.0.0.1:${port}`;
  const list = [app(), app({ client_id: 'no-launch', name: 'No launch', scopes: ['launch/patient', 'patient/Observation.rs'] }), app({ client_id: 'no-uri', name: 'No uri', launch_uri: undefined }),
    app({ client_id: 'lab-ceiling', name: 'Lab ceiling', role: 'lab' }), app({ client_id: 'off-app', enabled: false, reviewed_by: undefined })];
  const registry = new Map(list.map((c) => { assert.deepStrictEqual(validateClient(c), [], c.client_id); return [c.client_id, Object.freeze(c)]; }));
  const smart = createSmart({ pool, clients: registry, publicUrl: origin, now: () => clock, throttle: makeThrottle({ max: 50 }), logger: { warn() {}, error() {} } });
  srv = createApp({ pool, throttle: makeThrottle({ max: 50 }), openRoutes: smart.openRoutes, bearerAuth: smart.bearerAuth, routes: (api) => fhirRoutes(pool, { smart: smart.info })(api), logger: { error() {} } }).listen(port, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = origin + '/api/fhir'; tokenUrl = smart.info.tokenUrl;
  const obs = (await pool.query("SELECT patient_id, id FROM emr.current WHERE type = 'Observation' AND status <> 'entered-in-error' ORDER BY patient_id")).rows;
  const first = obs[0], other = obs.find((x) => x.patient_id !== first.patient_id);
  pA = first.patient_id; obsA = first.id; pB = other.patient_id; obsB = other.id;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const session = async (user) => { const r = await fetch(origin + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.strictEqual(r.status, 200); return r.headers.get('set-cookie').split(';')[0]; };
const launchReq = (body, { cookie, headers = {}, ct = 'application/json' } = {}) => fetch(base + '/auth/launch', { method: 'POST', headers: { 'content-type': ct, origin, ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify(body) });
const doLaunch = async (cookie, o = {}) => { const r = await launchReq({ client_id: 'chart-app', patient: pA, ...o }, { cookie }); assert.strictEqual(r.status, 200, await r.clone().text()); const u = new URL((await r.json()).url); return { u, launch: u.searchParams.get('launch') }; };
const authUrl = (launch, pk, q = {}) => { const p = { response_type: 'code', client_id: 'chart-app', redirect_uri: REDIRECT, scope: 'launch patient/Observation.rs patient/Patient.r', state: 'st-9', aud: base, code_challenge: pk.challenge, code_challenge_method: 'S256', ...(launch ? { launch } : {}), ...q };
  return base + '/auth/authorize?' + new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined)); };
const hiddenOf = (html) => Object.fromEntries([...html.matchAll(/<input type="hidden" name="(\w+)" value="([^"]*)">/g)].map((m) => [m[1], m[2].replace(/&amp;/g, '&')]));
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', origin, ...headers }, body: form(body) });
const locQ = (r) => new URL(r.headers.get('location')).searchParams;
const lastAudit = async () => (await pool.query('SELECT username, action, outcome, reason, patient_id FROM emr.audit_log ORDER BY id DESC LIMIT 1')).rows[0];
const fhir = (path, token) => fetch(`${base}/${path}`, { headers: { authorization: 'Bearer ' + token } });

// authorize page for a launch, the person signed in already (cookie). Returns { pk, h, page (GET result), d (decision) }.
async function ehr({ cookie, launch, scope, decision = 'allow', extra = {}, clientId }) {
  const pk = pkce();
  const g = await fetch(authUrl(launch, pk, { ...(scope ? { scope } : {}), ...(clientId ? { client_id: clientId } : {}) }), { redirect: 'manual', headers: { cookie } });
  if (g.status !== 200) return { pk, g };
  const html = await g.text(), h = hiddenOf(html);
  const d = await post('/auth/authorize/decision', { ...h, ...extra, decision }, { cookie });
  return { pk, g, html, h, d };
}
const exchange = (code, pk, id = 'chart-app') => fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: pk.verifier, client_id: id }) });

test('Open app: a launch id in the app address with iss; only its hash is stored; the consent page shows the open patient and no picker; the token holds that patient only', { skip }, async () => {
  const cookie = await session('u-doctor');
  const { u, launch } = await doLaunch(cookie);
  assert.strictEqual(u.origin + u.pathname, LAUNCH_URI); assert.strictEqual(u.searchParams.get('iss'), base); assert.match(launch, /^[A-Za-z0-9_-]{43}$/);
  assert.strictEqual((await lastAudit()).action, 'smart.launch'); assert.strictEqual((await lastAudit()).outcome, 'allowed');
  const rows = (await pool.query('SELECT * FROM emr.smart_launch')).rows.map((r) => JSON.stringify(r)).join(); assert.ok(!rows.includes(launch), 'only the hash is stored');
  const f = await ehr({ cookie, launch, extra: { patient: pB } });   // a patient field sent by the browser is ignored: the launch decides
  assert.strictEqual(f.g.status, 200); assert.match(f.html, /Patient opened in the chart/); assert.match(f.html, /Be given the patient you have open in the chart/); assert.match(f.html, /of the patient opened in the chart/); assert.ok(!/undefined/.test(f.html), 'every scope is said in words');
  assert.ok(f.g.headers.get('content-security-policy').includes("form-action 'self' http://localhost:4000"), 'the redirect to the registered return address is allowed to the browser, and only that origin'); assert.ok(!/<select/.test(f.html), 'no picker'); assert.match(f.html, new RegExp(`\\(${pA}\\)`));
  assert.strictEqual(f.d.status, 302, await f.d.clone().text());
  const r = await exchange(locQ(f.d).get('code'), f.pk); assert.strictEqual(r.status, 200); const t = await r.json();
  assert.strictEqual(t.patient, pA); assert.strictEqual(t.scope, 'patient/Observation.rs patient/Patient.r');
  assert.strictEqual((await fhir(`Observation/${obsA}`, t.access_token)).status, 200);
  for (const path of [`Observation/${obsB}`, `Patient/${pB}`, `Observation?patient=${pB}`]) assert.strictEqual((await fhir(path, t.access_token)).status, 403, path);
});

test('a launch is used once, only by its own person and app, and only for 5 minutes', { skip }, async () => {
  const cookie = await session('u-doctor');
  const { launch } = await doLaunch(cookie);
  const first = await ehr({ cookie, launch }); assert.strictEqual(first.d.status, 302); assert.ok(locQ(first.d).get('code'));
  const again = await ehr({ cookie, launch }); assert.strictEqual(again.g.status, 302, 'a used launch goes back to the app'); assert.strictEqual(locQ(again.g).get('error'), 'invalid_request'); assert.strictEqual(locQ(again.g).get('code'), null);
  assert.strictEqual((await lastAudit()).reason, 'bad-launch');
  // another person (a nurse) cannot use the doctor's launch, and the launch stays open for the doctor
  const l2 = await doLaunch(cookie); const nurse = await session('u-nurse');
  const other = await ehr({ cookie: nurse, launch: l2.launch }); assert.strictEqual(other.g.status, 302); assert.strictEqual(locQ(other.g).get('error'), 'invalid_request');
  const mine = await ehr({ cookie, launch: l2.launch }); assert.strictEqual(mine.d.status, 302); assert.ok(locQ(mine.d).get('code'));
  // a launch made for one app is refused for another; a made-up launch is refused
  const l3 = await doLaunch(cookie);
  assert.strictEqual(locQ((await ehr({ cookie, launch: l3.launch, clientId: 'lab-ceiling' })).g).get('error'), 'invalid_request');
  assert.strictEqual(locQ((await ehr({ cookie, launch: crypto.randomBytes(32).toString('base64url') })).g).get('error'), 'invalid_request');
  // after 5 minutes: too late, at the consent page and at the decision
  const l4 = await doLaunch(cookie); clock += 301 * 1000;
  try { assert.strictEqual(locQ((await ehr({ cookie, launch: l4.launch })).g).get('error'), 'invalid_request'); } finally { clock -= 301 * 1000; }
  const l5 = await doLaunch(cookie); const pk = pkce();
  const page = await fetch(authUrl(l5.launch, pk), { redirect: 'manual', headers: { cookie } }); const h = hiddenOf(await page.text()); clock += 301 * 1000;
  try { const d = await post('/auth/authorize/decision', { ...h, decision: 'allow' }, { cookie }); assert.strictEqual(d.status, 302); assert.strictEqual(locQ(d).get('error'), 'invalid_request'); assert.strictEqual(locQ(d).get('code'), null); } finally { clock -= 301 * 1000; }
});

test('Deny uses the launch up; no code is made', { skip }, async () => {
  const cookie = await session('u-doctor'); const { launch } = await doLaunch(cookie);
  const before = (await pool.query('SELECT count(*)::int n FROM emr.smart_code')).rows[0].n;
  const f = await ehr({ cookie, launch, decision: 'deny' }); assert.strictEqual(locQ(f.d).get('error'), 'access_denied');
  assert.strictEqual((await pool.query('SELECT count(*)::int n FROM emr.smart_code')).rows[0].n, before);
  assert.strictEqual(locQ((await ehr({ cookie, launch })).g).get('error'), 'invalid_request');
});

test('the launch request itself: session, same origin, JSON, a launchable app, a real patient, a role that can read', { skip }, async () => {
  const cookie = await session('u-doctor');
  assert.strictEqual((await launchReq({ client_id: 'chart-app', patient: pA })).status, 401, 'no session');
  assert.strictEqual((await launchReq({ client_id: 'chart-app', patient: pA }, { cookie, headers: { origin: 'https://evil.example' } })).status, 403, 'other origin');
  assert.strictEqual((await fetch(base + '/auth/launch', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: '{}' })).status, 403, 'no origin header');
  assert.strictEqual((await launchReq({ client_id: 'chart-app', patient: pA }, { cookie, ct: 'text/plain' })).status, 415);
  for (const b of [{ client_id: 'nobody', patient: pA }, { client_id: 'off-app', patient: pA }, { client_id: 'no-launch', patient: pA }, { client_id: 'no-uri', patient: pA }, { client_id: 'chart-app', patient: 'no-such-patient' }]) assert.strictEqual((await launchReq(b, { cookie })).status, 404, JSON.stringify(b));
  for (const b of [{ client_id: 'chart-app' }, { client_id: 'chart-app', patient: "x' OR '1'='1" }, { client_id: 'chart-app', patient: 5 }]) assert.strictEqual((await launchReq(b, { cookie })).status, 400, JSON.stringify(b));
  assert.strictEqual((await launchReq({ client_id: 'chart-app', patient: pA }, { cookie: await session('u-admin') })).status, 403, 'an admin reads no clinical record');
  assert.strictEqual((await launchReq({ client_id: 'chart-app', patient: pA }, { cookie: await session('u-viewer') })).status, 200);
});

test('the list of apps for the chart: only enabled apps with a launch address that may ask for launch, and only for a person who can read', { skip }, async () => {
  const r = await fetch(base + '/auth/launch-apps', { headers: { cookie: await session('u-doctor') } }); assert.strictEqual(r.status, 200);
  assert.deepStrictEqual((await r.json()).apps.map((a) => a.client_id).sort(), ['chart-app', 'lab-ceiling']);
  assert.strictEqual((await fetch(base + '/auth/launch-apps')).status, 401);
  assert.deepStrictEqual((await (await fetch(base + '/auth/launch-apps', { headers: { cookie: await session('u-admin') } })).json()).apps, []);
});

test('scope rules for launch: the launch id is required with the scope and refused without it; launch and launch/patient never together', { skip }, async () => {
  const cookie = await session('u-doctor'); const { launch } = await doLaunch(cookie); const ask = async (l, q) => { const r = await fetch(authUrl(l, pkce(), q), { redirect: 'manual', headers: { cookie } }); assert.strictEqual(r.status, 302, JSON.stringify(q)); return locQ(r); };
  let p = await ask(undefined, {}); assert.strictEqual(p.get('error'), 'invalid_scope'); assert.match(p.get('error_description'), /launch parameter/);
  p = await ask('short', {}); assert.match(p.get('error_description'), /launch parameter/);
  p = await ask(launch, { scope: 'patient/Observation.rs patient/Patient.r' }); assert.match(p.get('error_description'), /needs the launch scope/);
  p = await ask(launch, { scope: 'launch launch/patient patient/Observation.rs' }); assert.match(p.get('error_description'), /cannot be asked together/);
  p = await ask(launch, { client_id: 'no-launch' }); assert.match(p.get('error_description'), /not registered/);
  p = await ask(launch, { client_id: 'no-uri' }); assert.match(p.get('error_description'), /no launch_uri/);
  assert.strictEqual((await ehr({ cookie, launch })).d.status, 302, 'the launch was never used up by the refused asks');
});

test('the decision step holds on its own: a decision posted twice makes one code; another person posting the decision directly gets none', { skip }, async () => {
  const cookie = await session('u-doctor'), nurse = await session('u-nurse');
  const { launch } = await doLaunch(cookie); const pk = pkce();
  const h = hiddenOf(await (await fetch(authUrl(launch, pk), { redirect: 'manual', headers: { cookie } })).text());
  const stranger = await post('/auth/authorize/decision', { ...h, decision: 'allow' }, { cookie: nurse });   // no consent page for the nurse, a direct post
  assert.strictEqual(stranger.status, 302); assert.strictEqual(locQ(stranger).get('error'), 'invalid_request'); assert.strictEqual(locQ(stranger).get('code'), null);
  assert.strictEqual((await lastAudit()).reason, 'bad-launch');
  const one = await post('/auth/authorize/decision', { ...h, decision: 'allow' }, { cookie }); assert.ok(locQ(one).get('code'));
  const two = await post('/auth/authorize/decision', { ...h, decision: 'allow' }, { cookie }); assert.strictEqual(locQ(two).get('code'), null); assert.strictEqual(locQ(two).get('error'), 'invalid_request');
  const late = await post('/auth/authorize/decision', { ...h, decision: 'deny' }, { cookie }); assert.strictEqual(locQ(late).get('error'), 'access_denied');
});

test('a browser form post from our own page carries Origin: null (no-referrer policy): accepted only when the browser says same-origin', { skip }, async () => {
  const cookie = await session('u-doctor'); const mk = async () => { const { launch } = await doLaunch(cookie); const pk = pkce(); return hiddenOf(await (await fetch(authUrl(launch, pk), { redirect: 'manual', headers: { cookie } })).text()); };
  const send = (h, headers) => fetch(base + '/auth/authorize/decision', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie, ...headers }, body: form({ ...h, decision: 'allow' }) });
  const good = await send(await mk(), { origin: 'null', 'sec-fetch-site': 'same-origin' }); assert.strictEqual(good.status, 302); assert.ok(locQ(good).get('code'), 'a real browser post works');
  for (const [name, headers] of [['cross-site form', { origin: 'null', 'sec-fetch-site': 'cross-site' }], ['null with no fetch metadata', { origin: 'null' }], ['another origin, same-origin claimed', { origin: 'https://evil.example', 'sec-fetch-site': 'same-origin' }]]) {
    const r = await send(await mk(), headers); assert.strictEqual(r.status, 403, name); assert.strictEqual((await lastAudit()).reason, 'bad-origin', name);
  }
  assert.strictEqual((await launchReq({ client_id: 'chart-app', patient: pA }, { cookie, headers: { origin: 'null' } })).status, 403, 'the launch call needs our exact origin');
});
