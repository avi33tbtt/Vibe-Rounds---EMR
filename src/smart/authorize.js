'use strict';
// S19.09d (W43): the SMART authorization endpoint (authorization code with PKCE S256, standalone launch): checks the request, signs the person in to the EMR,
// shows the consent page with the patient picker, and hands back a one-minute code. PROTOTYPE. Synthetic data only. Not for clinical use.
// Rules (docs/SMART_DESIGN.md): the client and redirect URI are checked first and an error there is a page, never a redirect; every other error goes back to the app with a reason;
// PKCE S256 and `state` are required; `aud` must be our FHIR base; patient/ scopes need launch/patient (the person chooses the patient); consent is never skipped;
// openid and fhirUser are refused (not built). S19.09e: EHR launch: the `launch` scope needs a `launch` id made by the EMR for this person, app and patient (5 minutes, once); the patient comes from it, never from a picker. The pages hold no script and no outside file (the page policy is default-src 'self').
const crypto = require('node:crypto');
const express = require('express');
const { parseScopes } = require('./scopes');
const { can } = require('../auth/permissions');
const { FHIR_TYPES } = require('../fhir/capability');
const { authorize, auditAuth } = require('../auth/guard');

const CODE_SECONDS = 60;
const LAUNCH_SECONDS = 300;
const LAUNCH_ID = /^[A-Za-z0-9_-]{43}$/;
const PARAMS = ['response_type', 'client_id', 'redirect_uri', 'scope', 'state', 'aud', 'code_challenge', 'code_challenge_method', 'launch'];
const APP_TYPES = ['public-app', 'confidential-app'];
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="/smart.css"></head><body><div class="banner">PROTOTYPE. Synthetic data only. Not for clinical use.</div><h1>${esc(title)}</h1>${body}</body></html>`;
const hidden = (p) => PARAMS.map((k) => `<input type="hidden" name="${k}" value="${esc(p[k] || '')}">`).join('');
const eligible = (role) => FHIR_TYPES.some((t) => can(role, 'read', t));

function words(g, ehr) {
  if (g.kind === 'launch/patient') return 'Ask you which patient to use';
  if (g.kind === 'launch') return 'Be given the patient you have open in the chart';
  const what = g.type === '*' ? 'all the record types this EMR serves (Patient, Encounter, Condition, Observation, MedicationRequest, AllergyIntolerance)' : `${g.type} records`;
  const how = g.read && g.search ? 'Read and search' : g.read ? 'Read single' : 'Search';
  return `${how} ${what}${g.context === 'patient' ? (ehr ? ' of the patient opened in the chart' : ' of the patient you choose') : ' you are allowed to see'}`;
}

// Is the scope asked for inside what the client file registered?
const registeredCovers = (registered, r) => r.kind === 'resource'
  ? registered.some((g) => g.kind === 'resource' && g.context === r.context && (g.type === '*' || g.type === r.type) && (!r.read || g.read) && (!r.search || g.search) && (!r.create || (g.create && g.type === r.type)))
  : registered.some((g) => g.kind === r.kind);

// -> { page: reason } (never redirect), { redirect: [error, description] }, or { ok, client, scopes, needPatient, params }
function validate(raw, { registry, base }) {
  const p = {}; for (const k of PARAMS) p[k] = typeof raw[k] === 'string' ? raw[k] : '';
  const client = registry.get(p.client_id);
  if (!client || client.enabled !== true || !APP_TYPES.includes(client.type)) return { page: 'This app is not known to this EMR.' };
  if (!client.redirect_uris.includes(p.redirect_uri)) return { page: 'The return address of this app is not registered.' };
  const bad = (e, d) => ({ redirect: [e, d], params: p, client });
  if (p.response_type !== 'code') return bad('unsupported_response_type', 'response_type must be code');
  if (!p.state || p.state.length > 500 || /[^\x20-\x7e]/.test(p.state)) return bad('invalid_request', 'state is required (1 to 500 plain characters)');
  if (p.aud !== base) return bad('invalid_request', 'aud must be the FHIR base of this server');
  if (p.code_challenge_method !== 'S256') return bad('invalid_request', 'code_challenge_method must be S256');
  if (!/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)) return bad('invalid_request', 'code_challenge must be the S256 of a code verifier (43 characters)');
  const asked = parseScopes(p.scope), why = asked.unsupported.map((u) => `${u.scope || 'scope'}: ${u.reason}`);
  const registered = parseScopes(client.scopes.join(' ')).granted;
  for (const g of asked.granted) {
    if (g.kind === 'openid' || g.kind === 'fhirUser') why.push(`${g.text}: id tokens are not issued yet`);
    else if (g.kind === 'resource' && g.context === 'system') why.push(`${g.text}: an app may not ask for system/ scopes`);
    else if (!registeredCovers(registered, g)) why.push(`${g.text}: not registered for this app`);
  }
  const needPatient = asked.granted.some((g) => g.kind === 'launch/patient');
  const ehr = asked.granted.some((g) => g.kind === 'launch');
  if (ehr && needPatient) why.push('launch and launch/patient cannot be asked together: the patient comes from one place');
  if (ehr && !LAUNCH_ID.test(p.launch)) why.push('launch: the launch parameter from the EMR is required');
  if (ehr && !client.launch_uri) why.push('launch: this app has no launch_uri registered');
  if (!ehr && p.launch) why.push('launch: a launch parameter needs the launch scope');
  if (asked.granted.some((g) => g.kind === 'resource' && g.context === 'patient') && !needPatient && !ehr) why.push('patient/ scopes need launch/patient or launch: the patient is chosen by the person or by the EMR');
  if (needPatient && !asked.granted.some((g) => g.kind === 'resource' && g.context === 'patient')) why.push('launch/patient needs at least one patient/ scope');
  if (why.length) return bad('invalid_scope', why.join('; '));
  return { ok: true, client, scopes: asked.granted, needPatient, ehr, params: p };
}

function createAuthorize({ pool, registry, base, now = () => Date.now(), logger = console }) {
  const origin = new URL(base).origin;
  const back = (res, v, error, description) => {
    const u = new URL(v.params.redirect_uri);
    u.searchParams.set('error', error); if (description) u.searchParams.set('error_description', description); if (v.params.state) u.searchParams.set('state', v.params.state);
    res.redirect(302, u.toString());
  };
  const show = (res, status, title, body) => res.status(status).type('html').send(page(title, body));
  const problem = (res, msg, status = 400) => show(res, status, 'This sign-in request cannot be used', `<p class="err">${esc(msg)}</p><p>Close this page and start again from the app.</p>`);
  const act = (user, client) => ({ id: user && user.id, username: 'client:' + client.client_id, role: user && user.role });

  function loginPage(res, v, msg, status = 200) {
    show(res, status, 'Sign in to the EMR', `${msg ? `<p class="err">${esc(msg)}</p>` : ''}<p>The app <strong>${esc(v.client.name)}</strong> asks to use your EMR account. Sign in first; you decide on the next page.</p>
<form method="post" action="${esc(base)}/auth/authorize/login">${hidden(v.params)}<label for="u">User name</label><input id="u" name="username" type="text" autocomplete="username" required><label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required><button type="submit">Sign in</button></form>`);
  }

  // A launch is looked at (not used up) while the consent page is shown: still open, for this app, and made by this same person.
  async function peekLaunch(v, user) {
    const r = (await pool.query('SELECT patient_id FROM emr.smart_launch WHERE launch_hash = $1 AND client_id = $2 AND user_id = $3 AND used_at IS NULL AND expires_at > $4',
      [sha256(v.params.launch), v.client.client_id, user.id, new Date(now())])).rows[0];
    if (!r) await auditAuth(pool, act(user, v.client), 'smart.authorize', 'refused', 'bad-launch');
    return r || null;
  }

  async function consentPage(res, v, user, msg) {
    if (!eligible(user.role) || !eligible(v.client.role)) { await auditAuth(pool, act(user, v.client), 'smart.authorize', 'refused', 'role-not-permitted'); return problem(res, 'This account has no clinical access, so it cannot be used with an app.', 403); }
    let picker = '';
    if (v.ehr) {
      const l = await peekLaunch(v, user);
      if (!l) return back(res, v, 'invalid_request', 'the launch is not valid, was already used, or has ended');
      await authorize(pool, user, 'read', 'Patient', { id: l.patient_id, patientId: l.patient_id });   // the person must be allowed to see this patient; audited
      const r = (await pool.query("SELECT r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version) WHERE c.type = 'Patient' AND c.id = $1 AND c.status <> 'entered-in-error'", [l.patient_id])).rows[0];
      if (!r) return back(res, v, 'invalid_request', 'the launch is not valid, was already used, or has ended');
      const n = (r.json.name || [])[0] || {};
      picker = `<p>Patient opened in the chart: <strong>${esc([(n.given || []).join(' '), n.family].filter(Boolean).join(' ') || '(no name)')}</strong> (${esc(l.patient_id)}). The app gets this patient only.</p>`;
    }
    if (v.needPatient) {
      await authorize(pool, user, 'read', 'Patient', {});   // the list of patients is a read of Patient: role checked and audited
      const rows = (await pool.query("SELECT r.id, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version) WHERE c.type = 'Patient' AND c.status <> 'entered-in-error' ORDER BY r.id LIMIT 200")).rows;
      const label = (r) => { const n = (r.json.name || [])[0] || {}; return [(n.given || []).join(' '), n.family].filter(Boolean).join(' ') || '(no name)'; };
      picker = `<label for="pt">Patient to share</label><select id="pt" name="patient" required><option value="">Choose a patient</option>${rows.map((r) => `<option value="${esc(r.id)}">${esc(label(r))} (${esc(r.id)})</option>`).join('')}</select>`;
    }
    // A browser holds a redirect after a form post to the page's form-action list, so the consent page (and only it) also names the registered return address of this app.
    res.set('Content-Security-Policy', `default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self' ${new URL(v.params.redirect_uri).origin}`);
    show(res, 200, 'Allow this app?', `${msg ? `<p class="err">${esc(msg)}</p>` : ''}<p>Signed in as <strong>${esc(user.username)}</strong> (${esc(user.role)}). The app <strong>${esc(v.client.name)}</strong> asks to:</p><ul>${v.scopes.map((g) => `<li>${esc(words(g, v.ehr))} <code>${esc(g.text)}</code></li>`).join('')}</ul>
<p>It can never see more than your role allows, and it can only read. Every read is written to the audit log.</p>
<form method="post" action="${esc(base)}/auth/authorize/decision">${hidden(v.params)}${picker}<button type="submit" name="decision" value="allow">Allow</button><button type="submit" name="decision" value="deny">Deny</button></form>`);
  }

  // Same-origin only for the two posts: a form on another site must not be able to sign a person in here or give consent for them.
  // The pages send Referrer-Policy: no-referrer, so a browser sends `Origin: null` on a form post from our own page: `null` is accepted only when the browser itself says same-origin (Sec-Fetch-Site).
  // Without that header (not a browser, or an old one) the Origin must be ours or absent. Found by the browser check (S19.09f); a plain HTTP client never shows it.
  const sameOrigin = (req) => {
    const o = req.headers.origin, f = req.headers['sec-fetch-site'];
    if (f !== undefined) return (f === 'same-origin' || f === 'none') && (o === undefined || o === origin || o === 'null');
    return o === undefined || o === origin;
  };
  const body = express.urlencoded({ extended: false, limit: '16kb', type: 'application/x-www-form-urlencoded' });

  function routes(app, ctx) {
    app.get('/api/fhir/auth/authorize', async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const v = validate(req.query, { registry, base });
      if (v.page) return problem(res, v.page);
      if (v.redirect) return back(res, v, ...v.redirect);
      const user = await ctx.sessionUser(req);
      return user ? consentPage(res, v, user) : loginPage(res, v);
    });
    app.post('/api/fhir/auth/authorize/login', body, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (!sameOrigin(req)) { await auditAuth(pool, null, 'smart.authorize', 'refused', 'bad-origin'); return problem(res, 'This form must be sent from the EMR itself.', 403); }
      const v = validate(req.body || {}, { registry, base });
      if (v.page) return problem(res, v.page);
      if (v.redirect) return back(res, v, ...v.redirect);
      const { username, password } = req.body;
      if (typeof username !== 'string' || typeof password !== 'string') return loginPage(res, v, 'Enter your user name and password.', 400);
      let r;
      try { r = await ctx.login(req, res, username, password); }
      catch (e) { if (e && e.name === 'AuthError') return loginPage(res, v, 'Wrong user name or password.', 401); throw e; }
      if (r.wait) { res.set('Retry-After', String(r.wait)); return problem(res, 'Too many failed sign-ins. Try again later.', 429); }
      return consentPage(res, v, r.user);
    });
    app.post('/api/fhir/auth/authorize/decision', body, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (!sameOrigin(req)) { await auditAuth(pool, null, 'smart.authorize', 'refused', 'bad-origin'); return problem(res, 'This form must be sent from the EMR itself.', 403); }
      const v = validate(req.body || {}, { registry, base });
      if (v.page) return problem(res, v.page);
      if (v.redirect) return back(res, v, ...v.redirect);
      const user = await ctx.sessionUser(req);
      if (!user) return loginPage(res, v, 'Your sign-in has ended. Sign in again.', 401);
      if (!eligible(user.role) || !eligible(v.client.role)) return consentPage(res, v, user);
      if (req.body.decision !== 'allow') {
        if (v.ehr) await pool.query('UPDATE emr.smart_launch SET used_at = $4 WHERE launch_hash = $1 AND client_id = $2 AND user_id = $3 AND used_at IS NULL', [sha256(v.params.launch), v.client.client_id, user.id, new Date(now())]);   // a launch is never left to be used later
        await auditAuth(pool, act(user, v.client), 'smart.authorize', 'refused', 'denied-by-user'); return back(res, v, 'access_denied', 'the person said no');
      }
      let patient = null;
      if (v.ehr) {   // the launch is used up here, atomically: one launch, one code
        const l = (await pool.query('UPDATE emr.smart_launch SET used_at = $4 WHERE launch_hash = $1 AND client_id = $2 AND user_id = $3 AND used_at IS NULL AND expires_at > $4 RETURNING patient_id',
          [sha256(v.params.launch), v.client.client_id, user.id, new Date(now())])).rows[0];
        if (!l) { await auditAuth(pool, act(user, v.client), 'smart.authorize', 'refused', 'bad-launch'); return back(res, v, 'invalid_request', 'the launch is not valid, was already used, or has ended'); }
        patient = l.patient_id;
        await authorize(pool, user, 'read', 'Patient', { id: patient, patientId: patient });
      }
      if (v.needPatient) {
        patient = typeof req.body.patient === 'string' && /^[A-Za-z0-9.-]{1,64}$/.test(req.body.patient) ? req.body.patient : null;
        const ok = patient && (await pool.query("SELECT 1 FROM emr.current WHERE type = 'Patient' AND id = $1 AND status <> 'entered-in-error'", [patient])).rowCount;
        if (!ok) return consentPage(res, v, user, 'Choose one of the patients in the list.');
        await authorize(pool, user, 'read', 'Patient', { id: patient, patientId: patient });   // the person must be allowed to see this patient; audited
      }
      const t = new Date(now());
      const code = crypto.randomBytes(32).toString('base64url');
      await pool.query('DELETE FROM emr.smart_code WHERE expires_at < $1', [new Date(t.getTime() - 3600 * 1000)]);
      await pool.query('INSERT INTO emr.smart_code (code_hash, client_id, user_id, redirect_uri, scope, patient_id, code_challenge, created_at, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [sha256(code), v.client.client_id, user.id, v.params.redirect_uri, v.scopes.filter((g) => g.kind === 'resource').map((g) => g.text).join(' '), patient, v.params.code_challenge, t, new Date(t.getTime() + CODE_SECONDS * 1000)]);
      await auditAuth(pool, act(user, v.client), 'smart.authorize', 'allowed', null);   // before the redirect: if it cannot be written, no code leaves
      const u = new URL(v.params.redirect_uri); u.searchParams.set('code', code); u.searchParams.set('state', v.params.state);
      res.redirect(302, u.toString());
    });
    // S19.09e: "Open app" in a chart. A signed-in person, from the EMR's own page, JSON only. Never a bearer token (this route is outside the FHIR layer).
    const launchable = (c) => c.enabled === true && APP_TYPES.includes(c.type) && c.launch_uri && registeredCovers(parseScopes(c.scopes.join(' ')).granted, { kind: 'launch' });
    app.get('/api/fhir/auth/launch-apps', async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const user = await ctx.sessionUser(req);
      if (!user) return res.status(401).json({ code: 'AUTH_REQUIRED', error: 'sign in required' });
      res.json({ apps: eligible(user.role) ? [...registry.values()].filter((c) => launchable(c) && eligible(c.role)).map((c) => ({ client_id: c.client_id, name: c.name })) : [] });
    });
    app.post('/api/fhir/auth/launch', express.json({ limit: '4kb' }), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const fail = (s, code, error) => res.status(s).json({ code, error });
      if (!sameOrigin(req) || req.headers.origin !== origin) { await auditAuth(pool, null, 'smart.launch', 'refused', 'bad-origin'); return fail(403, 'BAD_ORIGIN', 'this must be sent from the EMR itself'); }
      if (!req.is('application/json')) return fail(415, 'JSON_REQUIRED', 'send application/json');
      const user = await ctx.sessionUser(req);
      if (!user) return fail(401, 'AUTH_REQUIRED', 'sign in required');
      const { client_id: cid, patient } = req.body || {};
      const client = typeof cid === 'string' ? registry.get(cid) : null;
      if (!client || !launchable(client)) return fail(404, 'NOT_FOUND', 'this app cannot be opened from a chart');
      if (typeof patient !== 'string' || !/^[A-Za-z0-9.-]{1,64}$/.test(patient)) return fail(400, 'INVALID', 'patient is required');
      if (!eligible(user.role) || !eligible(client.role)) { await auditAuth(pool, act(user, client), 'smart.launch', 'refused', 'role-not-permitted'); return fail(403, 'FORBIDDEN', 'this account cannot open an app'); }
      await authorize(pool, user, 'read', 'Patient', { id: patient, patientId: patient });   // role checked and audited; a refusal is a 403 from the app's handler
      const ok = (await pool.query("SELECT 1 FROM emr.current WHERE type = 'Patient' AND id = $1 AND status <> 'entered-in-error'", [patient])).rowCount;
      if (!ok) return fail(404, 'NOT_FOUND', 'no such patient');
      const t = new Date(now());
      const launch = crypto.randomBytes(32).toString('base64url');
      await pool.query('DELETE FROM emr.smart_launch WHERE expires_at < $1', [new Date(t.getTime() - 3600 * 1000)]);
      await pool.query('INSERT INTO emr.smart_launch (launch_hash, client_id, user_id, patient_id, created_at, expires_at) VALUES ($1,$2,$3,$4,$5,$6)',
        [sha256(launch), client.client_id, user.id, patient, t, new Date(t.getTime() + LAUNCH_SECONDS * 1000)]);
      await auditAuth(pool, act(user, client), 'smart.launch', 'allowed', null);
      const u = new URL(client.launch_uri); u.searchParams.set('iss', base); u.searchParams.set('launch', launch);
      res.json({ url: u.toString() });
    });
    app.use('/api/fhir/auth/authorize', (err, req, res, next) => {
      if (res.headersSent) return next(err);
      if (err && err.status >= 400 && err.status < 500) return problem(res, 'The request could not be read.');
      next(err);
    });
  }
  return { routes };
}

module.exports = { createAuthorize, validate, CODE_SECONDS, LAUNCH_SECONDS, APP_TYPES };
