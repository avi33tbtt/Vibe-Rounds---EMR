'use strict';
// S19.09c (W43): SMART on FHIR, backend side: the discovery document, the token endpoint (client_credentials with a signed JWT), and the check of a bearer token on /api/fhir.
// PROTOTYPE. Synthetic data only. Not for clinical use. Rules: docs/SMART_DESIGN.md section 2. Read only; no refresh token; the token is opaque (32 random bytes) and only its SHA-256 is stored.
// createSmart({ pool, clientsDir | clients, publicUrl, ... }) -> { info, openRoutes(app), bearerAuth(authorizationHeader), problems }
//   openRoutes(app): GET /api/fhir/.well-known/smart-configuration and POST /api/fhir/auth/token, served without a session (they run before the session gate).
//   bearerAuth(header): resolves a user-like object { username: 'client:<id>', role, smart: { context, scopes } } or null. The role is read from the registry at every call, so tightening or disabling a client acts at once.
const crypto = require('node:crypto');
const express = require('express');
const { loadClients } = require('./clients');
const { parseScopes } = require('./scopes');
const { smartConfiguration } = require('./discovery');
const { decodeUnverified, verifyAssertion } = require('./jwt');
const { makeThrottle } = require('../auth/throttle');
const { auditAuth } = require('../auth/guard');

const BACKEND_TOKEN_SECONDS = 300;
const ASSERTION_TYPE = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer';
const ID = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const FHIR_JSON = 'application/fhir+json; charset=utf-8';
const loopback = (h) => ['localhost', '127.0.0.1', '[::1]'].includes(h);

// The public address of this server (EMR_PUBLIC_URL): origin only; https, or http on a loopback name. Throws a sentence that names the setting.
function checkPublicUrl(u) {
  let x; try { x = new URL(u); } catch (e) { throw new Error('EMR_PUBLIC_URL is not a URL'); }
  if (x.protocol !== 'https:' && !(x.protocol === 'http:' && loopback(x.hostname))) throw new Error('EMR_PUBLIC_URL must be https (http only for localhost, 127.0.0.1 or [::1])');
  if ((x.pathname !== '/' && x.pathname !== '') || x.search || x.hash || x.username || x.password) throw new Error('EMR_PUBLIC_URL must be the address only, for example https://emr.example.org');
  return x.origin;
}

// Is `req` (a parsed scope asked for) inside what the client file registered? A registered wildcard covers each served type; r and s are checked one by one.
const covered = (registered, r) => registered.some((g) => g.kind === 'resource' && g.context === r.context && (g.type === '*' || g.type === r.type) && (!r.read || g.read) && (!r.search || g.search));

function createSmart({ pool, clientsDir, clients, publicUrl, now = () => Date.now(), throttle = makeThrottle(), logger = console } = {}) {
  if (!pool) throw new Error('createSmart needs a pool');
  const origin = checkPublicUrl(publicUrl);
  const base = origin + '/api/fhir';
  const tokenUrl = base + '/auth/token';
  let registry = clients, problems = [];
  if (!registry) { const l = loadClients(clientsDir); registry = l.clients; problems = l.problems; }
  const built = ['backend'];
  const info = Object.freeze({ base, tokenUrl, built });

  const oauthError = (res, status, error, description) => res.status(status).json({ error, ...(description ? { error_description: description } : {}) });
  const actor = (c) => (c ? { username: 'client:' + c.client_id, role: c.role } : null);
  const audit = (c, outcome, reason, typed) => auditAuth(pool, actor(c), 'smart.token', outcome, reason, typed);

  async function handleToken(req, res) {
    res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const one = (k) => (typeof b[k] === 'string' ? b[k] : undefined);     // a repeated parameter is an array: refused as missing
    const jwt = one('client_assertion');
    const un = jwt ? decodeUnverified(jwt) : null;
    const claimed = un && typeof un.payload.iss === 'string' && ID.test(un.payload.iss) ? un.payload.iss : null;
    const typed = claimed ? 'client:' + claimed : null;
    const key = `${req.socket.remoteAddress}|${claimed || '-'}`;
    const wait = throttle.attempt(key);
    if (wait) {
      res.set('Retry-After', String(wait));
      await audit(null, 'refused', 'throttled', typed);
      return oauthError(res, 429, 'temporarily_unavailable', 'too many attempts; try again later');
    }
    if (one('grant_type') !== 'client_credentials') { await audit(null, 'refused', 'bad-request', typed); return oauthError(res, 400, 'unsupported_grant_type', 'only client_credentials is supported at this endpoint'); }
    if (one('client_assertion_type') !== ASSERTION_TYPE || !jwt) { await audit(null, 'refused', 'bad-request', typed); return oauthError(res, 400, 'invalid_request', 'client_assertion_type and client_assertion are required (private_key_jwt)'); }
    const client = claimed ? registry.get(claimed) : null;
    const bad = async (c, why) => { logger.warn && logger.warn('smart token refused:', why); await audit(c, 'refused', 'bad-client', c ? null : typed); return oauthError(res, 401, 'invalid_client'); };   // no detail to the caller
    if (!client || client.enabled !== true || client.type !== 'backend') return bad(null, 'unknown or disabled client');
    const v = verifyAssertion({ jwt, client, tokenUrl, now });
    if (!v.ok) return bad(client, v.why);
    // The signature is good, so the jti may be recorded; a second use of it is a replay.
    const t = new Date(now());
    await pool.query('DELETE FROM emr.smart_jti WHERE expires_at < $1', [t]);
    const fresh = await pool.query('INSERT INTO emr.smart_jti (client_id, jti, expires_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [client.client_id, v.jti, new Date((v.exp + 60) * 1000)]);
    if (!fresh.rowCount) return bad(client, 'jti was used before');
    const asked = parseScopes(one('scope'));
    const reasons = asked.unsupported.map((u) => `${u.scope || 'scope'}: ${u.reason}`);
    const registered = parseScopes(client.scopes.join(' ')).granted;
    for (const g of asked.granted) {
      if (g.kind !== 'resource' || g.context !== 'system') reasons.push(`${g.text}: a backend client may only ask for system/ scopes`);
      else if (!covered(registered, g)) reasons.push(`${g.text}: not registered for this client`);
    }
    if (reasons.length) { await audit(client, 'refused', 'bad-scope'); return oauthError(res, 400, 'invalid_scope', reasons.join('; ')); }
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query('DELETE FROM emr.smart_token WHERE expires_at < $1', [t]);
    await pool.query('INSERT INTO emr.smart_token (token_hash, client_id, scope, created_at, expires_at) VALUES ($1,$2,$3,$4,$5)',
      [sha256(token), client.client_id, asked.granted.map((g) => g.text).join(' '), t, new Date(t.getTime() + BACKEND_TOKEN_SECONDS * 1000)]);
    await audit(client, 'allowed', null);        // before the answer: if the row cannot be written, the caller gets no token
    throttle.clear(key);
    res.json({ access_token: token, token_type: 'Bearer', expires_in: BACKEND_TOKEN_SECONDS, scope: asked.granted.map((g) => g.text).join(' ') });
  }

  function openRoutes(app) {
    app.get('/api/fhir/.well-known/smart-configuration', (req, res) => { res.set('Cache-Control', 'no-store'); res.json(smartConfiguration({ base, built })); });
    app.post('/api/fhir/auth/token', express.urlencoded({ extended: false, limit: '16kb', type: 'application/x-www-form-urlencoded' }), handleToken);
    app.use('/api/fhir/auth/token', (err, req, res, next) => {   // an unreadable or too large body
      if (res.headersSent) return next(err);
      if (err && err.status >= 400 && err.status < 500) return oauthError(res, 400, 'invalid_request', 'the request body could not be read');
      next(err);
    });
  }

  async function bearerAuth(header) {
    const m = /^Bearer ([^\s]+)$/i.exec(typeof header === 'string' ? header : '');
    const refuse = async (c) => { await auditAuth(pool, actor(c), 'smart.bearer', 'refused', 'bad-token'); return null; };
    if (!m || !TOKEN.test(m[1])) return refuse(null);
    const r = await pool.query('SELECT client_id, scope FROM emr.smart_token WHERE token_hash = $1 AND expires_at > $2', [sha256(m[1]), new Date(now())]);
    if (!r.rows.length) return refuse(null);
    const client = registry.get(r.rows[0].client_id);
    if (!client || client.enabled !== true || client.type !== 'backend') return refuse(null);   // a disabled client's tokens stop working at once
    return { username: 'client:' + client.client_id, role: client.role, smart: { context: 'system', clientId: client.client_id, scopes: parseScopes(r.rows[0].scope).granted } };
  }

  return { info, openRoutes, bearerAuth, problems };
}

module.exports = { createSmart, checkPublicUrl, BACKEND_TOKEN_SECONDS };
