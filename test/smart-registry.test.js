'use strict';
// S19.09b (W43): SMART scopes, client registry and discovery body. All pure; no database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { parseScopes, allows } = require('../src/smart/scopes');
const { validateClient, loadClients } = require('../src/smart/clients');
const { smartConfiguration } = require('../src/smart/discovery');

const rsa = () => ({ ...crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS384', use: 'sig' });
const ec = () => ({ ...crypto.generateKeyPairSync('ec', { namedCurve: 'P-384' }).publicKey.export({ format: 'jwk' }), kid: 'e1', alg: 'ES384' });
const backend = (o = {}) => ({ client_id: 'lab-sync', name: 'Lab sync', type: 'backend', enabled: true, reviewed_by: 'Dr Example', role: 'doctor', scopes: ['system/Observation.rs'], jwks: { keys: [rsa()] }, ...o });
const app = (o = {}) => ({ client_id: 'growth-chart', name: 'Growth chart', type: 'public-app', enabled: false, role: 'doctor', scopes: ['launch', 'patient/Observation.rs', 'patient/Patient.r'], redirect_uris: ['https://app.example.org/cb', 'http://localhost:4000/cb'], ...o });

test('scopes: v2 resource scopes and the launch scopes are granted', () => {
  const r = parseScopes('launch launch/patient openid fhirUser patient/Observation.rs user/Patient.r system/*.s');
  assert.deepStrictEqual(r.unsupported, []); assert.strictEqual(r.granted.length, 7);
  assert.deepStrictEqual(r.granted.find((g) => g.text === 'system/*.s'), { text: 'system/*.s', kind: 'resource', context: 'system', type: '*', read: false, search: true });
  assert.strictEqual(parseScopes('patient/Patient.r patient/Patient.r').granted.length, 1, 'a repeat counts once');
});

test('scopes: every refusal has a reason; nothing is dropped silently', () => {
  for (const [s, re] of [['patient/Observation.cruds', /read only/], ['patient/Observation.c', /read only/], ['patient/Observation.sr', /r, s or rs/], ['patient/Observation.read', /v1/], ['user/*.*', /v1/],
    ['offline_access', /refresh/], ['patient/Procedure.rs', /not served/], ['patient/Observation.rs?category=laboratory', /granular/], ['billing/Patient.rs', /not a scope/], ['patient/*.rs?x=1', /granular/]]) {
    const r = parseScopes(s); assert.strictEqual(r.granted.length, 0, s); assert.match(r.unsupported[0].reason, re, s);
  }
  assert.strictEqual(parseScopes('patient/Patient.r offline_access').unsupported.length, 1);
  for (const bad of ['', '   ', null, 5, 'patient/Patient.r\u00e9', 'x'.repeat(2001)]) assert.strictEqual(parseScopes(bad).unsupported.length, 1, String(bad).slice(0, 10));
});

test('allows: context, type, wildcard and read versus search; deny by default', () => {
  const g = parseScopes('patient/Observation.rs system/Patient.r user/*.s').granted;
  assert.ok(allows(g, 'patient', 'Observation', 'read') && allows(g, 'patient', 'Observation', 'search'));
  assert.ok(allows(g, 'system', 'Patient', 'read') && !allows(g, 'system', 'Patient', 'search'));
  assert.ok(!allows(g, 'patient', 'Condition', 'read') && !allows(g, 'system', 'Observation', 'read'), 'other type and other context are not covered');
  assert.ok(allows(g, 'user', 'Encounter', 'search') && !allows(g, 'user', 'Encounter', 'read'), 'a wildcard covers the six types, search only');
  assert.ok(!allows(g, 'user', 'Procedure', 'search') && !allows(g, 'bad', 'Patient', 'read') && !allows(g, 'patient', 'Patient', 'write') && !allows([], 'patient', 'Patient', 'read'));
});

test('client: a good backend, a good app and a good confidential app pass', () => {
  assert.deepStrictEqual(validateClient(backend()), []); assert.deepStrictEqual(validateClient(backend({ jwks: { keys: [ec()] } })), []);
  assert.deepStrictEqual(validateClient(app()), []);
  assert.deepStrictEqual(validateClient(app({ type: 'confidential-app', jwks: { keys: [rsa()] } })), []);
});

test('client: planted faults are each refused in words', () => {
  const k = rsa();
  const cases = [
    [backend({ client_secret: 'x' }), /client_secret.*no secret/], [backend({ jwks_uri: 'https://x.org/jwks' }), /jwks_uri/],
    [backend({ jwks: { keys: [{ ...k, d: 'AAAA' }] } }), /private member "d"/], [backend({ jwks: { keys: [{ ...k, alg: 'RS256' }] } }), /RS384 or ES384/],
    [backend({ jwks: { keys: [{ ...k, kid: undefined }] } }), /kid is required/], [backend({ jwks: { keys: [k, k] } }), /repeated kid/], [backend({ jwks: undefined }), /jwks.keys is required/],
    [backend({ jwks: { keys: [{ ...k, n: Buffer.alloc(128).toString('base64url') }] } }), /2048 bits/],
    [backend({ scopes: ['patient/Observation.rs'] }), /only ask for system/], [backend({ scopes: ['system/Observation.rs', 'launch'] }), /no user/], [backend({ scopes: ['system/Observation.cruds'] }), /read only/],
    [backend({ role: 'admin' }), /role must be/], [backend({ role: 'root' }), /role must be/], [backend({ enabled: 'yes' }), /enabled must be/], [backend({ reviewed_by: '' }), /reviewed_by/],
    [backend({ redirect_uris: ['https://x.org/cb'] }), /no redirect_uris/], [backend({ client_id: 'A B' }), /client_id/], [backend({ type: 'robot' }), /type must be/], [backend({ scopes: [] }), /scopes must list/],
    [app({ scopes: ['system/Observation.rs'] }), /may not ask for system/], [app({ redirect_uris: undefined }), /redirect_uris is required/], [app({ redirect_uris: ['http://app.example.org/cb'] }), /must be https/],
    [app({ redirect_uris: ['https://app.example.org/*'] }), /wildcard/], [app({ redirect_uris: ['https://app.example.org/cb#x'] }), /fragment/], [app({ redirect_uris: ['nope'] }), /not a URL/],
    [app({ jwks: { keys: [k] } }), /public-app has no keys/], [app({ type: 'confidential-app' }), /jwks.keys is required/], [null, /one JSON object/], [[], /one JSON object/]];
  for (const [c, re] of cases) { const p = validateClient(c); assert.ok(p.some((x) => re.test(x)), re + ' in ' + JSON.stringify(p)); }
  assert.deepStrictEqual(validateClient(backend({ enabled: false, reviewed_by: undefined })), [], 'a draft client needs no reviewer yet');
});

test('loadClients: good files load; a bad, duplicate or misnamed file is refused by name; the rest still load', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-')); const w = (f, o) => fs.writeFileSync(path.join(d, f), typeof o === 'string' ? o : JSON.stringify(o));
  try {
    w('lab-sync.json', backend()); w('growth-chart.json', app()); w('broken.json', '{ nope'); w('bad.json', backend({ client_id: 'bad-one', client_secret: 's' })); w('other-name.json', backend({ client_id: 'wrong-file' })); w('notes.txt', 'ignored');
    w('zz-copy.json', backend());
    const r = loadClients(d);
    assert.deepStrictEqual([...r.clients.keys()].sort(), ['growth-chart', 'lab-sync']);
    const all = r.problems.join('\n');
    assert.match(all, /broken\.json: not valid JSON/); assert.match(all, /bad\.json: "client_secret"/); assert.match(all, /other-name\.json: the file name must be <client_id>\.json/); assert.match(all, /zz-copy\.json: client_id lab-sync is already used/);
    assert.strictEqual(Object.isFrozen(r.clients.get('lab-sync')), true);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const none = loadClients('/no/such/folder'); assert.strictEqual(none.clients.size, 0); assert.match(none.problems[0], /cannot read the client folder/);
});

test('discovery: lists only what is built; refuses a bad base or nothing built', () => {
  const b = smartConfiguration({ base: 'https://emr.example.org/api/fhir', built: ['backend'] });
  assert.strictEqual(b.token_endpoint, 'https://emr.example.org/api/fhir/auth/token'); assert.strictEqual(b.authorization_endpoint, undefined);
  assert.deepStrictEqual(b.grant_types_supported, ['client_credentials']); assert.deepStrictEqual(b.token_endpoint_auth_methods_supported, ['private_key_jwt']);
  assert.deepStrictEqual(b.token_endpoint_auth_signing_alg_values_supported, ['RS384', 'ES384']);
  assert.ok(b.scopes_supported.every((s) => s.startsWith('system/')) && !b.capabilities.includes('launch-ehr') && !b.capabilities.includes('launch-standalone'));
  const a = smartConfiguration({ base: 'http://localhost:3070/api/fhir', built: ['backend', 'standalone', 'patient-context'] });
  assert.strictEqual(a.authorization_endpoint, 'http://localhost:3070/api/fhir/auth/authorize'); assert.deepStrictEqual(a.code_challenge_methods_supported, ['S256']);
  assert.ok(a.capabilities.includes('launch-standalone') && a.capabilities.includes('context-standalone-patient') && !a.capabilities.includes('launch-ehr') && !a.capabilities.includes('context-ehr-patient'));
  assert.ok(a.scopes_supported.includes('patient/Condition.rs') && a.scopes_supported.includes('launch/patient'));
  assert.throws(() => smartConfiguration({ base: 'https://x.org/api/fhir/', built: ['backend'] }), /trailing slash/);
  assert.throws(() => smartConfiguration({ base: 'ftp://x', built: ['backend'] }), /base/);
  assert.throws(() => smartConfiguration({ base: 'https://x.org', built: [] }), /nothing is built/);
  assert.throws(() => smartConfiguration({ base: 'https://x.org', built: ['magic'] }), /./);
});
