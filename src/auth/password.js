'use strict';
// S2.02b: password hashing with scrypt from node:crypto (no dependency).
// Stored form: scrypt$N$r$p$salt(base64)$hash(base64), so the cost can be raised later and old hashes still verify.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const crypto = require('node:crypto');

const N = 16384, R = 8, P = 1, KEYLEN = 64, MIN_LENGTH = 10, MAX_LENGTH = 200;
const scrypt = (pw, salt, n, r, p, len) => new Promise((res, rej) =>
  crypto.scrypt(pw, salt, len, { N: n, r, p, maxmem: 128 * n * r * 2 }, (e, k) => e ? rej(e) : res(k)));

function checkPolicy(password) {
  if (typeof password !== 'string') throw new Error('password must be text');
  if (password.length < MIN_LENGTH) throw new Error('password must have at least ' + MIN_LENGTH + ' characters');
  if (password.length > MAX_LENGTH) throw new Error('password must have at most ' + MAX_LENGTH + ' characters');
}

async function hashPassword(password) {
  checkPolicy(password);
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, N, R, P, KEYLEN);
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

// true or false; never throws for a bad stored value or a wrong password type
async function verifyPassword(password, stored) {
  try {
    if (typeof password !== 'string' || password.length > MAX_LENGTH) return false;
    const [alg, n, r, p, salt, key] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const want = Buffer.from(key, 'base64');
    const got = await scrypt(password, Buffer.from(salt, 'base64'), +n, +r, +p, want.length);
    return want.length > 0 && crypto.timingSafeEqual(want, got);
  } catch { return false; }
}

module.exports = { hashPassword, verifyPassword, MIN_LENGTH };
