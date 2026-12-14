'use strict';
// S19.09d (W43): SMART authorization code with PKCE (standalone launch) on a real PostgreSQL and a real HTTP server: sign-in, consent, patient context,
// code exchange, and a token that reads only its patient and never more than the person's role. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const net = require('node:net');
const crypto = require('node:crypto');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { makeKey, sign, form, ASSERTION_TYPE } = require('./helpers/smart-client');
const { validateClient } = require('../src/smart/clients');

const skip = skipReason() || false;
let db, pool, srv, origin, base, tokenUrl, clock = Date.now(), registry, ckey;
let pA, pB, obsA, obsB;            // two patients that each own an Observation
const REDIRECT = 'http://localhost:4000/cb';
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const b64 = (b) => Buffer.from(b).toString('base64url');
const pkce = () => { const verifier = b64(crypto.randomBytes(48)); return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') }; };

const app = (o) => ({ client_id: 'growth-chart', name: 'Growth chart', type: 'public-app', enabled: true, reviewed_by: 'Dr Example', role: 'doctor',
  scopes: ['launch/patient', 'patient/Observation.rs', 'patient/Patient.r', 'patient/Condition.rs', 'user/Condition.rs', 'user/Observation.rs'], redirect_uris: [REDIRECT], ...o });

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
  ckey = makeKey('RS384', 'c1');
  const list = [app(), app({ client_id: 'lab-ceiling', name: 'Lab ceiling', role: 'lab' }),
    app({ client_id: 'secure-app', name: 'Secure app', type: 'confidential-app', jwks: { keys: [ckey.jwk] } }), app({ client_id: 'off-app', enabled: false, reviewed_by: undefined })];
  registry = new Map(list.map((c) => { assert.deepStrictEqual(validateClient(c), [], c.client_id); return [c.client_id, Object.freeze(c)]; }));
  const smart = createSmart({ pool, clients: registry, publicUrl: origin, now: () => clock, throttle: makeThrottle({ max: 50 }), logger: { warn() {}, error() {} } });
  srv = createApp({ pool, throttle: makeThrottle({ max: 50 }), openRoutes: smart.openRoutes, bearerAuth: smart.bearerAuth, routes: (api) => fhirRoutes(pool, { smart: smart.info })(api), logger: { error() {} } }).listen(port, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = origin + '/api/fhir'; tokenUrl = smart.info.tokenUrl;
  const own = async (type) => (await pool.query("SELECT patient_id, id FROM emr.current WHERE type = $1 AND status <> 'entered-in-error' ORDER BY patient_id", [type])).rows;
  const obs = await own('Observation'); const first = obs[0], other = obs.find((x) => x.patient_id !== first.patient_id);
  pA = first.patient_id; obsA = first.id; pB = other.patient_id; obsB = other.id;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const authUrl = (p = {}) => { const { challenge } = p.pk || pkce(); const q = { response_type: 'code', client_id: 'growth-chart', redirect_uri: REDIRECT, scope: 'launch/patient patient/Observation.rs patient/Patient.r', state: 'st-1', aud: base, code_challenge: challenge, code_challenge_method: 'S256', ...p.q }; for (const k of Object.keys(q)) if (q[k] === undefined) delete q[k]; return `${base}/auth/authorize?${new URLSearchParams(q)}`; };
const hiddenOf = (html) => Object.fromEntries([...html.matchAll(/<input type="hidden" name="(\w+)" value="([^"]*)">/g)].map((m) => [m[1], m[2].replace(/&amp;/g, '&')]));
const same = { get origin() { return origin; } };   // read when used: the port exists only after the server starts
const postForm = (path, body, headers = {}) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', origin, ...headers }, body: form(body) });
const locQ = (r) => new URL(r.headers.get('location')).searchParams;
const lastAudit = async () => (await pool.query('SELECT user_id, username, role, action, resource_type, patient_id, outcome, reason FROM emr.audit_log ORDER BY id DESC LIMIT 1')).rows[0];

// the whole dance: authorize page -> sign in -> consent -> code. Returns { code, pk, cookie, hidden }.
async function flow({ user = 'u-doctor', q, patient = pA, clientId, decision = 'allow' } = {}) {
  const pk = pkce();
  const g = await fetch(authUrl({ pk, q: { ...q, ...(clientId ? { client_id: clientId } : {}) } }), { redirect: 'manual' });
  assert.strictEqual(g.status, 200, 'authorize page'); const html = await g.text(); const h = hiddenOf(html);
  assert.match(html, /Sign in to the EMR/); assert.ok(!/<script/i.test(html), 'no script on the page');
  const l = await postForm('/auth/authorize/login', { ...h, username: user, password: PW });
  assert.strictEqual(l.status, 200, 'login ' + (l.status === 200 ? '' : (await l.clone().text()).replace(/<[^>]+>/g, ' ').slice(0, 300))); const consent = await l.text(); const cookie = l.headers.get('set-cookie').split(';')[0];
  assert.match(consent, /Allow this app\?/);
  const d = await postForm('/auth/authorize/decision', { ...h, ...(patient ? { patient } : {}), decision }, { cookie });
  return { pk, cookie, hidden: h, consent, d };
}
const exchange = (code, pk, o = {}) => fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: pk.verifier, client_id: 'growth-chart', ...o }) });
async function appToken(o = {}) { const f = await flow(o); assert.strictEqual(f.d.status, 302, await f.d.clone().text()); const code = locQ(f.d).get('code'); const r = await exchange(code, f.pk, o.clientId ? { client_id: o.clientId } : {}); assert.strictEqual(r.status, 200, await r.clone().text()); return { ...(await r.json()), code, f }; }
const fhir = (path, token) => fetch(`${base}/${path}`, { headers: { authorization: 'Bearer ' + token } });

test('the standalone flow: sign in, consent with a patient, code, token with the patient; reads only that patient', { skip }, async () => {
  const f = await flow();
  assert.match(f.consent, new RegExp(`value="${pA}"`)); assert.match(f.consent, /Read and search Observation records of the patient you choose/); assert.match(f.consent, /Signed in as <strong>u-doctor/);
  assert.strictEqual(f.d.status, 302); const q = locQ(f.d); assert.strictEqual(q.get('state'), 'st-1'); assert.match(q.get('code'), /^[A-Za-z0-9_-]{43}$/);
  assert.ok(f.d.headers.get('location').startsWith(REDIRECT + '?'));
  const r = await exchange(q.get('code'), f.pk); assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  const t = await r.json();
  assert.strictEqual(t.token_type, 'Bearer'); assert.strictEqual(t.expires_in, 900); assert.strictEqual(t.patient, pA); assert.strictEqual(t.scope, 'patient/Observation.rs patient/Patient.r');
  const stored = (await pool.query('SELECT * FROM emr.smart_token WHERE patient_id = $1', [pA])).rows.map((x) => JSON.stringify(x)).join(); assert.ok(!stored.includes(t.access_token), 'only the hash is stored');
  const mine = await fhir(`Observation?patient=${pA}`, t.access_token); assert.strictEqual(mine.status, 200); assert.ok((await mine.json()).total >= 1);
  assert.strictEqual((await fhir(`Observation/${obsA}`, t.access_token)).status, 200);
  assert.strictEqual((await fhir(`Patient/${pA}`, t.access_token)).status, 200);
  // everything else is refused, and audited with the client and the person
  for (const path of [`Observation?patient=${pB}`, 'Observation', `Observation/${obsB}`, `Patient/${pB}`, 'Patient?_id=' + pB, `Condition?patient=${pA}`]) {
    const x = await fhir(path, t.access_token); assert.strictEqual(x.status, 403, path); assert.strictEqual((await x.json()).resourceType, 'OperationOutcome');
    const a = await lastAudit(); assert.strictEqual(a.outcome, 'refused', path); assert.strictEqual(a.reason, 'scope-not-granted', path); assert.strictEqual(a.username, 'client:growth-chart'); assert.ok(a.user_id, 'the person is in the row');
  }
  assert.strictEqual((await fhir('Observation/does-not-exist', t.access_token)).status, 403, 'a missing record looks the same as another patient\'s');
});

test('user/ scopes reach what the person and the role allow, for any patient, and need no patient choice', { skip }, async () => {
  const t = await appToken({ q: { scope: 'user/Observation.rs' }, patient: null });
  assert.strictEqual(t.patient, undefined);
  assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 200); assert.strictEqual((await fhir(`Observation?patient=${pB}`, t.access_token)).status, 200);
  assert.strictEqual((await fhir(`Condition?patient=${pA}`, t.access_token)).status, 403, 'Condition was not asked for');
});

test('never more than the person: a lab user with a doctor app reads no Condition; never more than the app: a doctor with a lab-ceiling app reads none either', { skip }, async () => {
  const t = await appToken({ user: 'u-lab', q: { scope: 'user/Condition.rs user/Observation.rs' }, patient: null });
  assert.strictEqual((await fhir(`Condition?patient=${pA}`, t.access_token)).status, 403); assert.strictEqual((await lastAudit()).reason, 'role-not-permitted');
  assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 200);
  const c = await appToken({ clientId: 'lab-ceiling', q: { client_id: 'lab-ceiling', scope: 'user/Condition.rs user/Observation.rs' }, patient: null });
  assert.strictEqual((await fhir(`Condition?patient=${pA}`, c.access_token)).status, 403); assert.strictEqual((await lastAudit()).reason, 'role-not-permitted');
  assert.strictEqual((await fhir(`Observation?patient=${pA}`, c.access_token)).status, 200);
});

test('a switched-off account ends its tokens at once', { skip }, async () => {
  const t = await appToken({ user: 'u-nurse', q: { scope: 'user/Observation.rs' }, patient: null });
  assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 200);
  await pool.query("UPDATE emr.users SET active = false WHERE username = 'u-nurse'");
  try { assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 401); } finally { await pool.query("UPDATE emr.users SET active = true WHERE username = 'u-nurse'"); }
});

test('a request that names no known app or return address is a page, never a redirect', { skip }, async () => {
  for (const q of [{ client_id: 'nobody-here' }, { client_id: 'off-app' }, { client_id: undefined }, { redirect_uri: 'http://localhost:4000/cb/' }, { redirect_uri: 'https://evil.example/cb' }, { redirect_uri: undefined }]) {
    const r = await fetch(authUrl({ q }), { redirect: 'manual' });
    assert.strictEqual(r.status, 400, JSON.stringify(q)); assert.ok(!r.headers.get('location')); assert.match(await r.text(), /cannot be used/);
  }
});

test('every other fault goes back to the app with an error, in words, and the state', { skip }, async () => {
  const ask = async (q, pk) => { const r = await fetch(authUrl({ q, pk }), { redirect: 'manual' }); assert.strictEqual(r.status, 302, JSON.stringify(q)); return locQ(r); };
  const plain = { verifier: 'x'.repeat(50), challenge: 'x'.repeat(43) };
  const cases = [[{ response_type: 'token' }, 'unsupported_response_type', /code/], [{ state: undefined }, 'invalid_request', /state/], [{ aud: 'https://other.example/api/fhir' }, 'invalid_request', /aud/],
    [{ aud: undefined }, 'invalid_request', /aud/], [{ code_challenge_method: 'plain' }, 'invalid_request', /S256/], [{ code_challenge_method: undefined }, 'invalid_request', /S256/],
    [{ code_challenge: 'short' }, 'invalid_request', /43/], [{ scope: 'launch/patient patient/Observation.cruds' }, 'invalid_scope', /read only/], [{ scope: 'patient/Observation.rs' }, 'invalid_scope', /launch\/patient/],
    [{ scope: 'launch/patient' }, 'invalid_scope', /patient\/ scope/], [{ scope: 'launch patient/Observation.rs' }, 'invalid_scope', /not registered for this app/], [{ scope: 'launch/patient patient/Patient.r openid fhirUser' }, 'invalid_scope', /id tokens/],
    [{ scope: 'launch/patient patient/Patient.r offline_access' }, 'invalid_scope', /refresh/], [{ scope: 'launch/patient patient/Procedure.rs' }, 'invalid_scope', /not served/], [{ scope: 'system/Observation.rs' }, 'invalid_scope', /system/],
    [{ scope: 'launch/patient patient/MedicationRequest.rs' }, 'invalid_scope', /not registered/], [{ scope: '' }, 'invalid_scope', /./]];
  for (const [q, err, re] of cases) {
    const p = await ask(q, q.code_challenge_method === 'plain' ? plain : undefined);
    assert.strictEqual(p.get('error'), err, JSON.stringify(q)); assert.match(p.get('error_description'), re, JSON.stringify(q)); if (q.state !== undefined || !('state' in q)) assert.strictEqual(p.get('state'), 'st-1');
  }
});

test('Deny sends access_denied and makes no code; a patient outside the list or none is asked again', { skip }, async () => {
  const before = (await pool.query('SELECT count(*)::int n FROM emr.smart_code')).rows[0].n;
  const f = await flow({ decision: 'deny' }); assert.strictEqual(f.d.status, 302); assert.strictEqual(locQ(f.d).get('error'), 'access_denied'); assert.strictEqual(locQ(f.d).get('code'), null);
  assert.strictEqual((await lastAudit()).reason, 'denied-by-user');
  for (const patient of [null, 'no-such-patient', "x' OR '1'='1"]) {
    const g = await flow({ patient }); assert.strictEqual(g.d.status, 200, String(patient)); assert.match(await g.d.text(), /Choose one of the patients/);
  }
  assert.strictEqual((await pool.query('SELECT count(*)::int n FROM emr.smart_code')).rows[0].n, before, 'no code was made');
});

test('sign-in: a wrong password is refused and audited; the admin has no clinical access and gets no code', { skip }, async () => {
  const g = await fetch(authUrl(), { redirect: 'manual' }); const h = hiddenOf(await g.text());
  const bad = await postForm('/auth/authorize/login', { ...h, username: 'u-doctor', password: 'wrong wrong wrong' });
  assert.strictEqual(bad.status, 401); assert.match(await bad.text(), /Wrong user name or password/); assert.ok(!bad.headers.get('set-cookie'));
  const a = await lastAudit(); assert.strictEqual(a.action, 'auth.login'); assert.strictEqual(a.reason, 'bad-login');
  const l = await postForm('/auth/authorize/login', { ...h, username: 'u-admin', password: PW }); assert.strictEqual(l.status, 403); assert.match(await l.text(), /no clinical access/);
  assert.strictEqual((await lastAudit()).reason, 'role-not-permitted');
});

test('the two posts refuse another site, and consent without a session starts over', { skip }, async () => {
  const g = await fetch(authUrl(), { redirect: 'manual' }); const h = hiddenOf(await g.text());
  const evil = await postForm('/auth/authorize/login', { ...h, username: 'u-doctor', password: PW }, { origin: 'https://evil.example' });
  assert.strictEqual(evil.status, 403); assert.ok(!evil.headers.get('set-cookie'), 'no session for a cross-site form'); assert.strictEqual((await lastAudit()).reason, 'bad-origin');
  const cross = await postForm('/auth/authorize/login', { ...h, username: 'u-doctor', password: PW }, { 'sec-fetch-site': 'cross-site' });
  assert.strictEqual(cross.status, 403);
  const noSession = await postForm('/auth/authorize/decision', { ...h, patient: pA, decision: 'allow' });
  assert.strictEqual(noSession.status, 401); assert.match(await noSession.text(), /Sign in again/); assert.ok(!(noSession.headers.get('location')));
  const json = await fetch(base + '/auth/authorize/decision', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: '{}' });
  assert.ok(!json.headers.get('location'), 'a JSON body is never read as a form: no code, no redirect'); assert.ok(json.status >= 400 || /Sign in|cannot be used/.test(await json.text()));
});

test('page text is escaped: a patient or app name cannot add markup', { skip }, async () => {
  registry.set('growth-chart', Object.freeze({ ...registry.get('growth-chart'), name: '<img src=x onerror=alert(1)>' }));
  try { const g = await fetch(authUrl()); const html = await g.text(); assert.ok(!html.includes('<img src=x'), 'escaped'); assert.match(html, /&lt;img src=x/); assert.match(g.headers.get('content-security-policy'), /default-src 'self'/); }
  finally { registry.set('growth-chart', Object.freeze(app())); }
});

test('a code works once: the second use is refused and takes back the token the first made', { skip }, async () => {
  const f = await flow(); const code = locQ(f.d).get('code');
  const first = await exchange(code, f.pk); assert.strictEqual(first.status, 200); const t = await first.json();
  assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 200);
  const again = await exchange(code, f.pk); assert.strictEqual(again.status, 400); assert.deepStrictEqual(await again.json(), { error: 'invalid_grant' });
  assert.strictEqual((await lastAudit()).reason, 'bad-code');
  assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 401, 'the first token is gone');
});

test('a code is bound to the verifier, the redirect address, the app and its 60 seconds', { skip }, async () => {
  const wrong = async (mut, name) => { const f = await flow(); const code = locQ(f.d).get('code'); const r = await mut(code, f.pk); assert.strictEqual(r.status, name === 'other app' ? 401 : 400, name); const j = await r.json(); assert.ok(['invalid_grant', 'invalid_client'].includes(j.error), name); assert.strictEqual(j.error_description, undefined, name + ': no detail'); return { f, code }; };
  await wrong((c, pk) => exchange(c, { verifier: b64(crypto.randomBytes(48)) }), 'wrong verifier');
  await wrong((c, pk) => exchange(c, pk, { redirect_uri: 'http://localhost:4000/other' }), 'wrong redirect');
  await wrong((c, pk) => exchange(c, pk, { client_id: 'lab-ceiling' }), 'another app');
  await wrong((c, pk) => exchange(c, pk, { client_id: 'off-app' }), 'other app');
  const f = await flow(); const code = locQ(f.d).get('code');
  clock += 61 * 1000; const late = await exchange(code, f.pk); assert.strictEqual(late.status, 400); assert.strictEqual((await late.json()).error, 'invalid_grant');
  for (const [name, o] of [['no verifier', { code_verifier: undefined }], ['short verifier', { code_verifier: 'abc' }], ['no code', { code: undefined }], ['junk code', { code: 'abc' }]]) {
    const r = await fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form(Object.fromEntries(Object.entries({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: f.pk.verifier, client_id: 'growth-chart', ...o }).filter(([, v]) => v !== undefined))) });
    assert.strictEqual(r.status, 400, name); assert.strictEqual((await r.json()).error, 'invalid_request', name);
  }
});

test('a token made from an app lives 15 minutes', { skip }, async () => {
  const t = await appToken();
  clock += 899 * 1000; assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 200);
  clock += 2 * 1000; assert.strictEqual((await fhir(`Observation?patient=${pA}`, t.access_token)).status, 401);
});

test('a confidential app must also sign an assertion; a public app must not send one', { skip }, async () => {
  const f = await flow({ q: { client_id: 'secure-app' } }); const code = locQ(f.d).get('code');
  const bare = await exchange(code, f.pk, { client_id: 'secure-app' }); assert.strictEqual(bare.status, 401);
  const g = await flow({ q: { client_id: 'secure-app' } }); const code2 = locQ(g.d).get('code');
  const jwt = sign(ckey, { clientId: 'secure-app', tokenUrl, now: clock });
  const ok = await exchange(code2, g.pk, { client_id: undefined, client_assertion_type: ASSERTION_TYPE, client_assertion: jwt }); assert.strictEqual(ok.status, 200, await ok.clone().text()); assert.strictEqual((await ok.json()).patient, pA);
  const h = await flow(); const code3 = locQ(h.d).get('code');
  const pub = await exchange(code3, h.pk, { client_id: undefined, client_assertion_type: ASSERTION_TYPE, client_assertion: sign(ckey, { clientId: 'growth-chart', tokenUrl, now: clock }) }); assert.strictEqual(pub.status, 401);
});

test('the app\'s token cannot do anything but read FHIR: no other route, no write', { skip }, async () => {
  const t = await appToken(); const h = { authorization: 'Bearer ' + t.access_token };
  assert.strictEqual((await fetch(`${origin}/api/auth/me`, { headers: h })).status, 401);
  assert.strictEqual((await fetch(`${origin}/api/patients`, { headers: h })).status, 401);
  const before = (await pool.query('SELECT count(*)::int n FROM emr.resource')).rows[0].n;
  const w = await fetch(`${base}/Observation`, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ resourceType: 'Observation', id: 'zz1' }) });
  assert.ok([404, 405].includes(w.status)); assert.strictEqual((await pool.query('SELECT count(*)::int n FROM emr.resource')).rows[0].n, before);
});

test('no code, token or password is ever in the audit log', { skip }, async () => {
  const all = JSON.stringify((await pool.query('SELECT * FROM emr.audit_log')).rows);
  assert.ok(!all.includes(PW) && !/eyJ/.test(all)); assert.ok(!/code_verifier|code_challenge/.test(all));
});
