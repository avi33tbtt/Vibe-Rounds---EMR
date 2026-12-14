'use strict';
// S19.09c: a throwaway SMART backend client for tests: makes a key pair, the client file content, and signed assertions. PROTOTYPE. Synthetic data only.
const crypto = require('node:crypto');

const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');

function makeKey(alg = 'RS384', kid = 'k1') {
  const kp = alg === 'RS384' ? crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }) : crypto.generateKeyPairSync('ec', { namedCurve: 'P-384' });
  return { alg, kid, privateKey: kp.privateKey, jwk: { ...kp.publicKey.export({ format: 'jwk' }), kid, alg, use: 'sig' } };
}

function clientFile(key, o = {}) {
  return { client_id: 'lab-sync', name: 'Lab sync', type: 'backend', enabled: true, reviewed_by: 'Dr Example', role: 'doctor', scopes: ['system/Observation.rs', 'system/Condition.rs'], jwks: { keys: [key.jwk] }, ...o };
}

// claims override the defaults; a value of undefined removes one; header likewise.
function sign(key, { clientId = 'lab-sync', tokenUrl, now = Date.now(), claims = {}, header = {} }) {
  const t = Math.floor(now / 1000);
  const payload = { iss: clientId, sub: clientId, aud: tokenUrl, exp: t + 240, jti: crypto.randomUUID(), ...claims };
  const head = { alg: key.alg, kid: key.kid, typ: 'JWT', ...header };
  for (const o of [payload, head]) for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  const input = b64u(head) + '.' + b64u(payload);
  const sig = crypto.sign('sha384', Buffer.from(input), key.alg === 'ES384' ? { key: key.privateKey, dsaEncoding: 'ieee-p1363' } : key.privateKey);
  return input + '.' + sig.toString('base64url');
}

const form = (o) => new URLSearchParams(o).toString();
const ASSERTION_TYPE = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer';

module.exports = { makeKey, clientFile, sign, form, ASSERTION_TYPE, b64u };
