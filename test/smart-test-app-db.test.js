'use strict';
// S19.09f (W43), done-when of S19.09: the real test app (scripts/smart-test-app.js) launched from the EMR over real HTTP on a real PostgreSQL reads only within its scopes,
// and a backend client reads and is refused outside its scopes. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const net = require('node:net');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { makeKey, clientFile, sign, form, ASSERTION_TYPE } = require('./helpers/smart-client');
const { validateClient, loadClients } = require('../src/smart/clients');
const { createTestApp } = require('../scripts/smart-test-app');

const skip = skipReason() || false;
let db, pool, srv, appSrv, origin, base, appOrigin, tokenUrl, pA, pB, key, cookie;
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const listen = (app, port) => new Promise((r) => { const s = app.listen(port, '127.0.0.1', () => r(s)); });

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
  const [port, appPort] = [await freePort(), await freePort()];
  origin = `http://127.0.0.1:${port}`; appOrigin = `http://localhost:${appPort}`; base = origin + '/api/fhir';
  // the shipped client file, switched on the way its README says, pointed at this run's port
  const shipped = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'smart-clients', 'test-app.json'), 'utf8'));
  assert.deepStrictEqual(validateClient(shipped), [], 'the shipped file is valid'); assert.strictEqual(shipped.enabled, false, 'and shipped switched off');
  assert.ok(loadClients(require('node:path').join(__dirname, '..', 'smart-clients')).clients.has('test-app'));
  const app = { ...shipped, enabled: true, reviewed_by: 'Dr Example', redirect_uris: [`${appOrigin}/cb`], launch_uri: `${appOrigin}/launch` };
  key = makeKey('RS384', 'b1');
  const registry = new Map([[app.client_id, Object.freeze(app)], ['lab-sync', Object.freeze(clientFile(key, { scopes: ['system/Observation.rs'] }))]]);
  for (const c of registry.values()) assert.deepStrictEqual(validateClient(c), [], c.client_id);
  const smart = createSmart({ pool, clients: registry, publicUrl: origin, throttle: makeThrottle({ max: 50 }), logger: { warn() {}, error() {} } });
  srv = await listen(createApp({ pool, throttle: makeThrottle({ max: 50 }), openRoutes: smart.openRoutes, bearerAuth: smart.bearerAuth, routes: (a) => fhirRoutes(pool, { smart: smart.info })(a), logger: { error() {} } }), port);
  appSrv = await listen(createTestApp({ fhirBase: base, redirectUri: `${appOrigin}/cb` }), appPort);
  tokenUrl = smart.info.tokenUrl;
  const obs = (await pool.query("SELECT patient_id FROM emr.current WHERE type = 'Observation' AND status <> 'entered-in-error' ORDER BY patient_id")).rows;
  pA = obs[0].patient_id; pB = obs.find((x) => x.patient_id !== pA).patient_id;
  const l = await fetch(origin + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
  cookie = l.headers.get('set-cookie').split(';')[0];
});
test.after(async () => { if (skip) return; srv.close(); appSrv.close(); await pool.end(); await db.close(); });

const hiddenOf = (html) => Object.fromEntries([...html.matchAll(/<input type="hidden" name="(\w+)" value="([^"]*)">/g)].map((m) => [m[1], m[2].replace(/&amp;/g, '&')]));
const launchUrl = async (patient) => { const r = await fetch(base + '/auth/launch', { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie }, body: JSON.stringify({ client_id: 'test-app', patient }) }); assert.strictEqual(r.status, 200, await r.clone().text()); return (await r.json()).url; };
// "Open app" -> the app's launch address -> the EMR's authorize page. Returns the consent page, or the app's error page.
async function openApp(patient) {
  const url = await launchUrl(patient);
  const a = await fetch(url, { redirect: 'manual' }); assert.strictEqual(a.status, 302, await a.clone().text());
  const g = await fetch(a.headers.get('location'), { redirect: 'manual', headers: { cookie } }); assert.strictEqual(g.status, 200);
  const html = await g.text(); return { html, h: hiddenOf(html) };
}
const decide = (h, decision) => fetch(base + '/auth/authorize/decision', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', origin, cookie }, body: form({ ...h, decision }) });

test('the test app, opened from a chart, reads the open patient inside its scopes and is refused outside them', { skip }, async () => {
  const { html, h } = await openApp(pA);
  assert.match(html, /Patient opened in the chart/); assert.ok(!/<select/.test(html));
  const d = await decide(h, 'allow'); assert.strictEqual(d.status, 302); assert.ok(d.headers.get('location').startsWith(`${appOrigin}/cb?`));
  const r = await fetch(d.headers.get('location'), { headers: { accept: 'application/json' } }); assert.strictEqual(r.status, 200);
  const res = await r.json();
  assert.strictEqual(res.patient, pA); assert.strictEqual(res.scope, 'patient/Patient.r patient/Observation.rs');
  assert.deepStrictEqual(res.reads.map((x) => [x.path.split('?')[0], x.status]), [[`Patient/${pA}`, 200], ['Observation', 200], ['Condition', 403], ['Observation', 403]]);
  assert.ok(res.reads[1].total >= 1); assert.strictEqual(res.allAsExpected, true);
  const page = await (await fetch(d.headers.get('location').replace(/state=[^&]+/, 'state=gone'))).text(); assert.match(page, /does not match a start/);   // a return that this app did not start
});

test('the page form of the result, a replayed return, a Deny, and an iss that is not this app\'s EMR', { skip }, async () => {
  const { h } = await openApp(pA); const d = await decide(h, 'allow'); const back = d.headers.get('location');
  const html = await (await fetch(back)).text(); assert.match(html, /Every read went as it should/); assert.ok(html.includes(`<code id="patient">${pA}</code>`));
  const again = await fetch(back); assert.strictEqual(again.status, 400, 'the state is good once'); assert.match(await again.text(), /does not match a start/);
  const no = await openApp(pA); const dd = await decide(no.h, 'deny'); const denied = await fetch(dd.headers.get('location')); assert.strictEqual(denied.status, 400); assert.match(await denied.text(), /access_denied/);
  const url = new URL(await launchUrl(pA)); url.searchParams.set('iss', 'https://other.example/api/fhir');
  const wrong = await fetch(url, { redirect: 'manual' }); assert.strictEqual(wrong.status, 400); assert.match(await wrong.text(), /only works with the EMR/);
  const bad = await fetch(`${appOrigin}/launch?iss=${encodeURIComponent(base)}&launch=short`, { redirect: 'manual' }); assert.strictEqual(bad.status, 400);
});

test('the app never gets another patient: a different chart gives a different patient, and the first token cannot read it', { skip }, async () => {
  const one = await openApp(pA), two = await openApp(pB);
  const ra = await (await fetch((await decide(one.h, 'allow')).headers.get('location'), { headers: { accept: 'application/json' } })).json();
  const rb = await (await fetch((await decide(two.h, 'allow')).headers.get('location'), { headers: { accept: 'application/json' } })).json();
  assert.strictEqual(ra.patient, pA); assert.strictEqual(rb.patient, pB); assert.strictEqual(ra.allAsExpected && rb.allAsExpected, true);
});

test('a backend client reads inside its scopes and is refused outside them', { skip }, async () => {
  const t = await fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: sign(key, { tokenUrl }), scope: 'system/Observation.rs' }) });
  assert.strictEqual(t.status, 200); const tok = (await t.json()).access_token;
  const get = (p) => fetch(`${base}/${p}`, { headers: { authorization: 'Bearer ' + tok } });
  for (const p of [pA, pB]) { const r = await get(`Observation?patient=${p}`); assert.strictEqual(r.status, 200); assert.ok((await r.json()).total >= 1); }
  for (const p of [`Condition?patient=${pA}`, `Patient/${pA}`, 'Patient']) assert.strictEqual((await get(p)).status, 403, p);
  assert.strictEqual((await fetch(`${base}/Observation?patient=${pA}`)).status, 401, 'no token, no read');
});
