'use strict';
// S19.09c (W43): the check of a client assertion (private_key_jwt). Pure; no database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { verifyAssertion, decodeUnverified } = require('../src/smart/jwt');
const { makeKey, clientFile, sign, b64u } = require('./helpers/smart-client');

const URL_ = 'https://emr.example.org/api/fhir/auth/token';
const NOW = Date.UTC(2026, 11, 14, 10, 0, 0);
const rs = makeKey('RS384', 'rs'), es = makeKey('ES384', 'es');
const client = { ...clientFile(rs), jwks: { keys: [rs.jwk, es.jwk] } };
const check = (jwt, o = {}) => verifyAssertion({ jwt, client, tokenUrl: URL_, now: () => NOW, ...o });
const mk = (key, o = {}) => sign(key, { tokenUrl: URL_, now: NOW, ...o });

test('a good RS384 and a good ES384 assertion are accepted, with their jti and exp', () => {
  for (const k of [rs, es]) {
    const r = check(mk(k, { claims: { jti: 'abc-1' } }));
    assert.strictEqual(r.ok, true, k.alg + ' ' + r.why); assert.strictEqual(r.jti, 'abc-1'); assert.strictEqual(r.exp, Math.floor(NOW / 1000) + 240);
  }
});

test('every way of being wrong is refused, with a reason for the log only', () => {
  const other = makeKey('RS384', 'rs');                       // same kid, a different key: signature must not match
  const t = Math.floor(NOW / 1000);
  const cases = [
    ['signed by another key with the same kid', mk(other), /signature/],
    ['wrong audience', mk(rs, { claims: { aud: 'https://evil.example/api/fhir/auth/token' } }), /aud/],
    ['no audience', mk(rs, { claims: { aud: undefined } }), /aud/],
    ['two audiences', mk(rs, { claims: { aud: [URL_, 'x'] } }), /aud/],
    ['iss is not the client', mk(rs, { claims: { iss: 'other-client' } }), /iss and sub/],
    ['sub is not the client', mk(rs, { claims: { sub: 'other-client' } }), /iss and sub/],
    ['expired', mk(rs, { claims: { exp: t - 60 } }), /expired/],
    ['lives too long', mk(rs, { claims: { exp: t + 3600 } }), /5 minutes/],
    ['no exp', mk(rs, { claims: { exp: undefined } }), /exp/],
    ['exp as text', mk(rs, { claims: { exp: String(t + 100) } }), /exp/],
    ['not yet valid', mk(rs, { claims: { nbf: t + 600 } }), /nbf/],
    ['issued in the future', mk(rs, { claims: { iat: t + 600 } }), /iat/],
    ['no jti', mk(rs, { claims: { jti: undefined } }), /jti/],
    ['unknown kid', mk(rs, { header: { kid: 'nope' } }), /kid/],
    ['no kid', mk(rs, { header: { kid: undefined } }), /kid/],
    ['kid of an RSA key with an ES384 header', mk(rs, { header: { alg: 'ES384' } }), /another algorithm|signature/],
    ['alg none', b64u({ alg: 'none', kid: 'rs' }) + '.' + b64u({ iss: 'lab-sync', sub: 'lab-sync', aud: URL_, exp: t + 60, jti: 'x' }) + '.', /compact|algorithm/],
    ['HS256 with the public key as the secret', (() => { const i = b64u({ alg: 'HS256', kid: 'rs' }) + '.' + b64u({ iss: 'lab-sync', sub: 'lab-sync', aud: URL_, exp: t + 60, jti: 'x' }); return i + '.' + crypto.createHmac('sha256', JSON.stringify(rs.jwk)).update(i).digest('base64url'); })(), /algorithm/],
    ['not a JWT', 'abc', /compact/], ['too many parts', 'a.b.c.d', /compact/], ['empty', '', /compact/],
  ];
  for (const [name, jwt, re] of cases) { const r = check(jwt); assert.strictEqual(r.ok, false, name); assert.match(r.why, re, name); }
});

test('a tampered payload fails the signature', () => {
  const [h, , s] = mk(rs).split('.');
  const forged = h + '.' + b64u({ iss: 'lab-sync', sub: 'lab-sync', aud: URL_, exp: Math.floor(NOW / 1000) + 100, jti: 'forged' }) + '.' + s;
  assert.match(check(forged).why, /signature/);
});

test('decodeUnverified reads a well-formed token and refuses junk', () => {
  assert.strictEqual(decodeUnverified(mk(rs)).payload.iss, 'lab-sync');
  for (const j of [null, 5, 'a.b', 'a.b.c', 'x'.repeat(7000), '!.!.!']) assert.strictEqual(decodeUnverified(j), null);
});
