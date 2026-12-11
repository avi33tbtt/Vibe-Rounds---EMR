'use strict';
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
function createApp({ pool, routes, logger = console, secureCookie = false, throttle = makeThrottle() } = {}) {
  if (!pool) throw new Error('createApp needs a pool');
  const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/', secure: secureCookie };
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    next();
  });

  // The page (S4.01c): files of public/ and the vendored colour tokens. No patient data.
  const root = path.join(__dirname, '..', '..');
  app.get('/ui-tokens.css', (req, res) => res.sendFile(path.join(root, 'vendor', 'ui-tokens.css')));
  app.use(express.static(path.join(root, 'public')));

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json') && req.headers['content-type'] !== 'application/json') {
      return fail(res, 415, 'JSON_REQUIRED', 'send application/json');
    }
    next();
  });
  api.use(express.json({ limit: '1mb' }));

  api.post('/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') return fail(res, 400, 'BAD_REQUEST', 'username and password are required');
    const key = `${req.socket.remoteAddress}|${username.toLowerCase().slice(0, 64)}`;
    const wait = throttle.attempt(key);
    if (wait) {
      res.set('Retry-After', String(wait));
      await G.auditAuth(pool, null, 'auth.login', 'refused', 'throttled', username);
      return fail(res, 429, 'TOO_MANY_ATTEMPTS', 'too many failed sign-ins; try again later');
    }
    let s;
    try { s = await A.login(pool, username, password); }
    catch (e) { if (e && e.name === 'AuthError') await G.auditAuth(pool, null, 'auth.login', 'refused', 'bad-login', username); throw e; }
    await G.auditAuth(pool, s.user, 'auth.login', 'allowed', null);   // before the cookie: if it cannot be written, there is no sign-in
    throttle.clear(key);
    res.cookie(COOKIE, s.token, { ...cookieOptions, expires: new Date(s.expiresAt) });
    res.json({ user: publicUser(s.user) });
  });

  // Everything below needs a session
  api.use(async (req, res, next) => {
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
    if (err.status >= 400 && err.status < 500) return fail(res, err.status, 'BAD_REQUEST', 'the request could not be read');
    logger.error('request failed:', err.message);
    fail(res, 500, 'INTERNAL', 'something went wrong');   // no detail: it can hold SQL or patient data
  });
  return app;
}

module.exports = { createApp, COOKIE };
