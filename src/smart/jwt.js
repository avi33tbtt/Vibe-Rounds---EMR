'use strict';
// S19.09c (W43): checks a SMART Backend Services client assertion (private_key_jwt). No network; Node's own crypto only.
// PROTOTYPE. Synthetic data only. Not for clinical use. Algorithms RS384 and ES384 only (never "none", never HS*: a secret is never stored).
// verifyAssertion({ jwt, client, tokenUrl, now }) -> { ok: true, jti, exp } | { ok: false, why }. `why` is for the server log only; the caller tells the client nothing.
const crypto = require('node:crypto');

const ALGS = Object.freeze(['RS384', 'ES384']);
const MAX_LIFE = 300;      // seconds: an assertion may not live longer than 5 minutes (SMART Backend Services)
const SKEW = 30;           // seconds of clock difference allowed
const b64 = /^[A-Za-z0-9_-]*$/;

function json(part) { try { const v = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } }

// Splits and reads the parts without checking anything. null when it is not a compact JWT.
function decodeUnverified(jwt) {
  if (typeof jwt !== 'string' || jwt.length > 6000) return null;
  const p = jwt.split('.');
  if (p.length !== 3 || !p.every((x) => b64.test(x)) || !p[0] || !p[1] || !p[2]) return null;
  const header = json(p[0]), payload = json(p[1]);
  if (!header || !payload) return null;
  return { header, payload, signingInput: p[0] + '.' + p[1], signature: Buffer.from(p[2], 'base64url') };
}

function verifyAssertion({ jwt, client, tokenUrl, now = () => Date.now() }) {
  const d = decodeUnverified(jwt);
  if (!d) return { ok: false, why: 'not a compact JWT' };
  const { header, payload } = d;
  if (!ALGS.includes(header.alg)) return { ok: false, why: 'algorithm not allowed' };
  if (typeof header.kid !== 'string') return { ok: false, why: 'no kid' };
  const jwk = client.jwks && client.jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) return { ok: false, why: 'kid not registered' };
  if (jwk.alg !== header.alg) return { ok: false, why: 'kid is registered for another algorithm' };
  let okSig = false;
  try {
    const key = crypto.createPublicKey({ key: { kty: jwk.kty, ...(jwk.kty === 'RSA' ? { n: jwk.n, e: jwk.e } : { crv: jwk.crv, x: jwk.x, y: jwk.y }) }, format: 'jwk' });
    okSig = crypto.verify('sha384', Buffer.from(d.signingInput), jwk.kty === 'EC' ? { key, dsaEncoding: 'ieee-p1363' } : key, d.signature);
  } catch (e) { return { ok: false, why: 'signature could not be checked' }; }
  if (!okSig) return { ok: false, why: 'signature does not match' };
  const t = Math.floor(now() / 1000);
  if (payload.iss !== client.client_id || payload.sub !== client.client_id) return { ok: false, why: 'iss and sub must both be the client id' };
  const aud = Array.isArray(payload.aud) ? (payload.aud.length === 1 ? payload.aud[0] : null) : payload.aud;
  if (aud !== tokenUrl) return { ok: false, why: 'aud is not this token endpoint' };
  if (!Number.isInteger(payload.exp)) return { ok: false, why: 'exp missing' };
  if (payload.exp + SKEW < t) return { ok: false, why: 'assertion expired' };
  if (payload.exp > t + MAX_LIFE + SKEW) return { ok: false, why: 'assertion lives longer than 5 minutes' };
  if (payload.nbf !== undefined && (!Number.isInteger(payload.nbf) || payload.nbf > t + SKEW)) return { ok: false, why: 'nbf is in the future' };
  if (payload.iat !== undefined && (!Number.isInteger(payload.iat) || payload.iat > t + SKEW)) return { ok: false, why: 'iat is in the future' };
  if (typeof payload.jti !== 'string' || payload.jti.length < 1 || payload.jti.length > 200) return { ok: false, why: 'jti missing' };
  return { ok: true, jti: payload.jti, exp: payload.exp };
}

module.exports = { decodeUnverified, verifyAssertion, ALGS, MAX_LIFE, SKEW };
