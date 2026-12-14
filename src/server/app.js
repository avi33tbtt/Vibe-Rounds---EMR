'use strict';
const IMPORT = require('../import/limits');
// S4.01a (E4.1): the HTTP app: sign in, who am I, sign out, and the gate for every later /api route. PROTOTYPE. Synthetic data only. Not for clinical use.
// The session token is in an HttpOnly, SameSite=Strict cookie and never in a response body. A POST must be application/json,
// so a form on another site cannot send one. `secureCookie` marks it Secure (set behind HTTPS). Not done here (S8.14): rate limiting, lockout.
const path = require('node:path');
const express = require('express');
const A = require('../auth/accounts');
const G = require('../auth/guard');
const { makeThrottle } = require('../auth/throttle');

const COOKIE = 'emr_session';
const tokenOf = (req) => {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === COOKIE) return v;
  }
  return undefined;
};
const fail = (res, status, code, error) => res.status(status).json({ code, error });
const publicUser = (u) => ({ username: u.username, role: u.role });

// `pool` is a pg Pool. `routes(api)` adds signed-in routes; each one finds the user in req.user.
// S8.15g2 (security findings 8 and 10). hostName('127.0.0.1:3070') -> '127.0.0.1'; '[::1]:3070' -> '[::1]'; anything odd -> ''.
const hostName = (h) => { const m = typeof h === 'string' && /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(:\d{1,5})?$/i.exec(h.trim()); return m ? m[1].toLowerCase() : ''; };
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

// allowedHosts: a list of host names the server answers to (no ports), or null for no check (used on a host whose name is not known in advance).
// S19.09c: `openRoutes(app)` adds the few routes that are served without a session (SMART discovery and token endpoint; they run before the session gate).
// `bearerAuth(authorizationHeader)` resolves a SMART access token to a user-like object or null; it is used on /api/fhir only, every other route keeps the session cookie alone.
function createApp({ pool, routes, logger = console, secureCookie = false, throttle = makeThrottle(), allowedHosts = LOOPBACK_HOSTS, openRoutes, bearerAuth } = {}) {
  if (!pool) throw new Error('createApp needs a pool');
  const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/', secure: secureCookie };
  const app = express();
  app.disable('x-powered-by');
  const hosts = allowedHosts ? new Set(allowedHosts.map((h) => String(h).toLowerCase())) : null;
  app.use((req, res, next) => {
    // A page on another site that was pointed at this address (DNS rebinding) carries its own Host name; refuse it.
    if (hosts && !hosts.has(hostName(req.headers.host))) return fail(res, 421, 'BAD_HOST', 'this host name is not allowed; set EMR_ALLOWED_HOSTS');
    // Only a browser that came over HTTPS (the stack's TLS proxy says so) is told to keep using it; over plain http the header is ignored by browsers.
    if (req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted) res.set('Strict-Transport-Security', 'max-age=15552000');
    next();
  });
  app.use((req, res, next) => {
    res.set({ 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    next();
  });

  // The page (S4.01c): files of public/ and the vendored colour tokens. No patient data.
  const root = path.join(__dirname, '..', '..');
  app.get('/ui-tokens.css', (req, res) => res.sendFile(path.join(root, 'vendor', 'ui-tokens.css')));
  app.use(express.static(path.join(root, 'public')));

  // One sign-in for the EMR's own page and for the SMART consent page: throttle, check, audit, then the cookie. Resolves { user } or { wait } (throttled); throws AuthError.
  async function signIn(req, res, username, password) {
    const key = `${req.socket.remoteAddress}|${username.toLowerCase().slice(0, 64)}`;
    const wait = throttle.attempt(key);
    if (wait) { await G.auditAuth(pool, null, 'auth.login', 'refused', 'throttled', username); return { wait }; }
    let s;
    try { s = await A.login(pool, username, password); }
    catch (e) { if (e && e.name === 'AuthError') await G.auditAuth(pool, null, 'auth.login', 'refused', 'bad-login', username); throw e; }
    await G.auditAuth(pool, s.user, 'auth.login', 'allowed', null);   // before the cookie: if it cannot be written, there is no sign-in
    throttle.clear(key);
    res.cookie(COOKIE, s.token, { ...cookieOptions, expires: new Date(s.expiresAt) });
    return { user: s.user };
  }
  if (openRoutes) openRoutes(app, { login: signIn, sessionUser: (req) => A.checkSession(pool, tokenOf(req)) });

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json') && req.headers['content-type'] !== 'application/json'
      && !(req.path === '/fhir' && req.is('application/fhir+json'))) {   // S20.04d3a: the one FHIR write (transaction) also takes the FHIR media type; it is not a form type, so a browser form cannot send it
      return fail(res, 415, 'JSON_REQUIRED', 'send application/json');
    }
    next();
  });
  api.use('/import/stage', express.json({ limit: IMPORT.IMPORT_MAX_BYTES }));   // S12.16: the import route only; the parser below skips a body already read
  api.use(express.json({ limit: '1mb' }));

  api.post('/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') return fail(res, 400, 'BAD_REQUEST', 'username and password are required');
    const r = await signIn(req, res, username, password);
    if (r.wait) {
      res.set('Retry-After', String(r.wait));
      return fail(res, 429, 'TOO_MANY_ATTEMPTS', 'too many failed sign-ins; try again later');
    }
    res.json({ user: publicUser(r.user) });
  });

  // Everything below needs a session
  api.use(async (req, res, next) => {
    const auth = req.headers.authorization;
    if (bearerAuth && auth && (req.path === '/fhir' || req.path.startsWith('/fhir/'))) {   // a bearer token is honoured on the FHIR layer only; a bad one is never replaced by the cookie
      const u = await bearerAuth(auth);
      if (!u) {
        res.set({ 'WWW-Authenticate': 'Bearer realm="fhir", error="invalid_token"', 'Content-Type': 'application/fhir+json; charset=utf-8' });
        return res.status(401).send(JSON.stringify({ resourceType: 'OperationOutcome', issue: [{ severity: 'error', code: 'security', diagnostics: 'the access token is missing, expired or not valid' }] }));
      }
      req.user = u;
      return next();
    }
    req.user = await A.checkSession(pool, tokenOf(req));
    if (!req.user) return fail(res, 401, 'AUTH_REQUIRED', 'sign in required');
    next();
  });
  api.get('/auth/me', (req, res) => res.json({ user: publicUser(req.user) }));
  api.post('/auth/logout', async (req, res) => {
    await G.auditAuth(pool, req.user, 'auth.logout', 'allowed', null);
    await A.logout(pool, tokenOf(req));
    res.clearCookie(COOKIE, cookieOptions);
    res.json({ ok: true });
  });
  if (routes) routes(api);
  api.use((req, res) => fail(res, 404, 'NOT_FOUND', 'no such route'));
  app.use('/api', api);

  const STATUS = { AuthError: [401, 'BAD_LOGIN'], ForbiddenError: [403, 'FORBIDDEN'], ValidationError: [400, 'INVALID'],
    NotFoundError: [404, 'NOT_FOUND'], ConflictError: [409, 'CONFLICT'] };
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const known = STATUS[err.name];
    if (known) return fail(res, known[0], known[1], err.message);
    if (err.type === 'entity.too.large') return fail(res, 413, 'PAYLOAD_TOO_LARGE', req.path === '/api/import/stage' ? IMPORT.IMPORT_TOO_LARGE : IMPORT.API_TOO_LARGE);
    if (err.status >= 400 && err.status < 500) return fail(res, err.status, 'BAD_REQUEST', 'the request could not be read');
    logger.error('request failed:', err.message);
    fail(res, 500, 'INTERNAL', 'something went wrong');   // no detail: it can hold SQL or patient data
  });
  return app;
}

module.exports = { createApp, COOKIE, LOOPBACK_HOSTS };
