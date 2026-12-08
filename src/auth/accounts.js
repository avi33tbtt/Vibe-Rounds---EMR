'use strict';
// S2.02b: create a user, log in, check a session, log out. Each function takes a connected `pg` client.
// The session token is 32 random bytes; only its SHA-256 is stored. Unknown user and wrong password give the
// same error, and an unknown user still costs one password check, so the answer does not reveal which accounts exist.
// Not done here (listed for S8.14): lockout after repeated failures, rate limiting, password change, HTTPS cookies.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const crypto = require('node:crypto');
const { hashPassword, verifyPassword } = require('./password');
const { ROLES } = require('./permissions');

class AuthError extends Error { constructor(m = 'invalid username or password') { super(m); this.name = 'AuthError'; } }
const DEFAULT_TTL_SECONDS = 8 * 3600;
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
let dummyHash; // hash of a throwaway password, checked when the user does not exist

// The same rule as the CHECK in migrations/0002 (lower case letters, digits, dot, underscore, hyphen; 3 to 64 characters), so a start-up
// setting can be refused with a plain message instead of a database error. Returns a sentence, or null when the name is fine.
const usernameProblem = (name) => (typeof name === 'string' && /^[a-z0-9._-]{3,64}$/.test(name) ? null
  : 'a user name must be 3 to 64 characters of lower case letters, digits, dot, underscore or hyphen (no @, no spaces)');

async function createUser(client, { username, password, role }) {
  if (!ROLES.includes(role)) throw new Error('unknown role: ' + role);
  const hash = await hashPassword(password);
  const r = await client.query(
    'INSERT INTO emr.users (username, role, password_hash) VALUES ($1, $2, $3) RETURNING id, username, role, active',
    [username, role, hash]);
  return r.rows[0];
}

async function login(client, username, password, { ttlSeconds = DEFAULT_TTL_SECONDS } = {}) {
  const u = (await client.query('SELECT id, username, role, active, password_hash FROM emr.users WHERE username = $1',
    [typeof username === 'string' ? username.toLowerCase() : null])).rows[0];
  if (!u) { dummyHash = dummyHash || await hashPassword('not-a-real-password'); await verifyPassword(String(password), dummyHash); throw new AuthError(); }
  const ok = await verifyPassword(password, u.password_hash);
  if (!ok || !u.active) throw new AuthError();
  const token = crypto.randomBytes(32).toString('base64url');
  const s = (await client.query(
    "INSERT INTO emr.sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3)) RETURNING expires_at",
    [sha256(token), u.id, ttlSeconds])).rows[0];
  return { token, expiresAt: s.expires_at, user: { id: u.id, username: u.username, role: u.role } };
}

// The signed-in user, or null: unknown token, expired, revoked, or the account is switched off.
async function checkSession(client, token) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100) return null;
  const r = await client.query(
    `SELECT u.id, u.username, u.role FROM emr.sessions s JOIN emr.users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.active`, [sha256(token)]);
  return r.rows[0] || null;
}

async function logout(client, token) {
  if (typeof token !== 'string') return false;
  const r = await client.query('UPDATE emr.sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [sha256(token)]);
  return r.rowCount === 1;
}

async function revokeAllSessions(client, userId) {
  return (await client.query('UPDATE emr.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId])).rowCount;
}

module.exports = { usernameProblem, createUser, login, checkSession, logout, revokeAllSessions, AuthError, DEFAULT_TTL_SECONDS };
