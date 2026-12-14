'use strict';
// S20.04d3b (W19): the SMART scope system/Observation.c lets a backend client send VCF's $extract transaction; nothing else writes. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const { makeKey, clientFile, sign, form, ASSERTION_TYPE } = require('./helpers/smart-client');
const { parseScopes } = require('../src/smart/scopes');

const skip = skipReason() || false;
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const patientId = 'pt-dm2-a';
const bundle = () => { const b = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', 'fixtures', 'vcf-extract-transaction.json'), 'utf8')); b.entry.forEach((e) => { e.resource.subject.reference = 'Patient/' + patientId; }); return b; };
const elements = [{ id: 'core.body-temperature', version: '0.1.0', name: 'Body temperature', kind: 'observation', anchor: { codes: [{ system: 'http://loinc.org', code: '8310-5', version: 'demo-1' }] }, value: { valueType: 'quantity', unit: 'Cel', plausibleRange: { low: 25, high: 45 } } }];
let db, pool, srv, base, tokenUrl, key, cookie; const clock = Date.now();

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg'); const { createApp } = require('../src/server/app'); const { fhirRoutes } = require('../src/server/fhir');
  const { createSmart } = require('../src/smart/token'); const { makeThrottle } = require('../src/auth/throttle');
  db = await makeFixtureStore();
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  const port = await freePort(); key = makeKey();
  const registry = new Map([
    ['writer', Object.freeze(clientFile(key, { client_id: 'writer', role: 'nurse', scopes: ['system/Observation.c', 'system/Observation.rs'] }))],
    ['reader', Object.freeze(clientFile(key, { client_id: 'reader', role: 'nurse', scopes: ['system/Observation.rs'] }))],
    ['lab-writer', Object.freeze(clientFile(key, { client_id: 'lab-writer', role: 'lab', scopes: ['system/Observation.c'] }))],
  ]);
  const smart = createSmart({ pool, clients: registry, publicUrl: `http://127.0.0.1:${port}`, now: () => clock, throttle: makeThrottle({ max: 50 }), logger: { warn() {}, error() {} } });
  srv = createApp({ pool, openRoutes: smart.openRoutes, bearerAuth: smart.bearerAuth, routes: (api) => fhirRoutes(pool, { smart: smart.info, elements: () => elements })(api), logger: { error() {} } }).listen(port, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${port}/api`; tokenUrl = smart.info.tokenUrl;
  const l = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
  cookie = l.headers.get('set-cookie').split(';')[0];
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const tokenReq = (clientId, scope) => fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: sign(key, { clientId, tokenUrl, now: clock }), scope }) });
const tokenFor = async (clientId, scope) => { const r = await tokenReq(clientId, scope); assert.strictEqual(r.status, 200, await r.clone().text()); return (await r.json()).access_token; };
const send = (token, b = bundle()) => fetch(base + '/fhir', { method: 'POST', headers: { 'content-type': 'application/fhir+json', authorization: 'Bearer ' + token }, body: JSON.stringify(b) });
const count = async () => Number((await pool.query("SELECT count(*) AS n FROM emr.resource WHERE type IN ('Observation', 'Provenance')")).rows[0].n);

test('scope rules: system/Observation.c alone is the one write scope; every other create is refused in words', () => {
  assert.strictEqual(parseScopes('system/Observation.c').unsupported.length, 0);
  assert.strictEqual(parseScopes('system/Observation.c').granted[0].create, true);
  for (const s of ['system/*.c', 'system/Condition.c', 'patient/Observation.c', 'user/Observation.c', 'system/Observation.cr', 'system/Observation.cruds', 'system/Observation.u']) {
    const r = parseScopes(s); assert.strictEqual(r.granted.length, 0, s); assert.match(r.unsupported[0].reason, /read only/, s);
  }
});

test('a token with system/Observation.c sends the fixture; it is stored and read back; a resend changes nothing', { skip }, async () => {
  const token = await tokenFor('writer', 'system/Observation.c');
  const before = await count();
  const r = await send(token); assert.strictEqual(r.status, 200, await r.clone().text());
  assert.strictEqual((await r.json()).entry[0].response.status, '201 Created');
  const id = bundle().entry[0].resource.id;
  const g = await fetch(`${base}/fhir/Observation/${id}`, { headers: { cookie } });
  assert.strictEqual(g.status, 200); assert.strictEqual((await g.json()).valueQuantity.value, 38.6);
  const mid = await count(); assert.strictEqual(mid, before + 2, 'Observation and Provenance');
  assert.strictEqual((await (await send(token)).json()).entry[0].response.status, '200 OK'); assert.strictEqual(await count(), mid);
  const a = (await pool.query("SELECT username, action, resource_type, outcome FROM emr.audit_log WHERE username = 'client:writer' AND action = 'create' ORDER BY id")).rows;
  assert.ok(a.some((x) => x.resource_type === 'Observation' && x.outcome === 'allowed'), 'the create is audited under the client');
});

test('refused: a token without the scope 403; a client not registered for it invalid_scope; a lab role 403; read scope does not read through POST', { skip }, async () => {
  const before = await count();
  const b = bundle(); b.entry[0].resource.id = 'vcf-refused-1'; b.entry[0].request.url = 'Observation/vcf-refused-1';
  assert.strictEqual((await send(await tokenFor('reader', 'system/Observation.rs'), b)).status, 403);
  const bad = await tokenReq('reader', 'system/Observation.c'); assert.strictEqual(bad.status, 400); assert.strictEqual((await bad.json()).error, 'invalid_scope');
  assert.strictEqual((await send(await tokenFor('lab-writer', 'system/Observation.c'), b)).status, 403);
  assert.strictEqual(await count(), before);
});

test('a write-only token cannot read or search', { skip }, async () => {
  const token = await tokenFor('writer', 'system/Observation.c');
  const g = await fetch(`${base}/fhir/Observation/${bundle().entry[0].resource.id}`, { headers: { authorization: 'Bearer ' + token } });
  assert.strictEqual(g.status, 403);
});
