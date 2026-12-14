'use strict';
// S19.09f (W43): a small SMART test app. It is launched from the EMR ("Open app" in a chart), takes the patient from the launch, and then tries four reads, two inside and two outside its scopes.
// It is a separate site with its own address (not part of the EMR). Its server side does the token exchange and the reads, because the EMR gives no cross-site (CORS) access to the browser.
// Run:  EMR_FHIR_BASE=http://localhost:3070/api/fhir node scripts/smart-test-app.js   (PORT default 4000; client file smart-clients/test-app.json, switched on by its reviewer)
// PROTOTYPE. Synthetic data only. Not for clinical use. It holds no secret (a public app: PKCE only) and talks to one EMR only: the one named in EMR_FHIR_BASE.
const crypto = require('node:crypto');
const express = require('express');

const SCOPE = 'launch patient/Patient.r patient/Observation.rs';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title></head><body><p><strong>PROTOTYPE. Synthetic data only. Not for clinical use.</strong></p><h1>${esc(title)}</h1>${body}</body></html>`;

// fhirBase: the EMR's FHIR base (no trailing slash). redirectUri: this app's return address as written in its client file. pending: state -> { verifier, tokenEndpoint }, used once.
function createTestApp({ fhirBase, redirectUri, clientId = 'test-app', scope = SCOPE, now = () => Date.now() }) {
  if (!/^https?:\/\/[^/?#]+(\/[^?#]*)?$/.test(fhirBase || '') || fhirBase.endsWith('/')) throw new Error('fhirBase must be the FHIR base URL without a trailing slash');
  const app = express(); app.disable('x-powered-by');
  const pending = new Map();
  const problem = (res, status, msg) => res.status(status).type('html').send(page('This app could not continue', `<p id="error">${esc(msg)}</p>`));

  app.get('/', (req, res) => res.type('html').send(page('SMART test app', '<p>Open this app from a chart in the EMR ("Open app").</p>')));

  // The EMR opens this address with ?iss=<FHIR base>&launch=<one-time id>.
  app.get('/launch', async (req, res) => {
    const { iss, launch } = req.query;
    if (iss !== fhirBase) return problem(res, 400, 'This app only works with the EMR it is set up for.');
    if (typeof launch !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(launch)) return problem(res, 400, 'The launch parameter is missing or not valid.');
    let conf;
    try { const r = await fetch(`${fhirBase}/.well-known/smart-configuration`); if (!r.ok) throw new Error(String(r.status)); conf = await r.json(); } catch (e) { return problem(res, 502, 'The EMR discovery document could not be read.'); }
    if (!conf.authorization_endpoint || !conf.token_endpoint || !(conf.capabilities || []).includes('launch-ehr')) return problem(res, 502, 'The EMR does not offer EHR launch.');
    for (const [k, v] of pending) if (now() - v.at > 600000) pending.delete(k);   // forget unfinished starts after 10 minutes
    const verifier = crypto.randomBytes(48).toString('base64url'), state = crypto.randomBytes(16).toString('base64url');
    pending.set(state, { verifier, tokenEndpoint: conf.token_endpoint, at: now() });
    const u = new URL(conf.authorization_endpoint);
    for (const [k, v] of Object.entries({ response_type: 'code', client_id: clientId, redirect_uri: redirectUri, scope, state, aud: fhirBase, launch,
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' })) u.searchParams.set(k, v);
    res.redirect(302, u.toString());
  });

  // The EMR returns here with ?code&state, or ?error&state.
  app.get('/cb', async (req, res) => {
    const { code, state, error, error_description: why } = req.query;
    const p = typeof state === 'string' ? pending.get(state) : null;
    if (!p) return problem(res, 400, 'This return does not match a start made by this app.');
    pending.delete(state);   // a state is good once
    if (error) return problem(res, 400, `The EMR did not allow it: ${error}${why ? ' (' + why + ')' : ''}`);
    if (typeof code !== 'string') return problem(res, 400, 'No code came back.');
    const t = await fetch(p.tokenEndpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: p.verifier, client_id: clientId }).toString() });
    if (!t.ok) return problem(res, 400, `The token request was refused (${t.status}).`);
    const tok = await t.json();
    if (!tok.patient || !tok.access_token) return problem(res, 400, 'The EMR gave no patient.');
    const get = async (path, expect, why) => {
      const r = await fetch(`${fhirBase}/${path}`, { headers: { authorization: 'Bearer ' + tok.access_token } });
      const body = await r.json().catch(() => ({}));
      return { path, why, expect, status: r.status, ok: r.status === expect, resourceType: body.resourceType || null, total: typeof body.total === 'number' ? body.total : undefined };
    };
    const reads = [
      await get(`Patient/${tok.patient}`, 200, 'inside the scopes: the patient that was open'),
      await get(`Observation?patient=${encodeURIComponent(tok.patient)}`, 200, 'inside the scopes: that patient\'s observations'),
      await get(`Condition?patient=${encodeURIComponent(tok.patient)}`, 403, 'outside the scopes: Condition was never asked for'),
      await get('Observation', 403, 'outside the scopes: a search with no patient'),
    ];
    const result = { patient: tok.patient, scope: tok.scope, reads, allAsExpected: reads.every((r) => r.ok) };
    if ((req.headers.accept || '').includes('application/json')) return res.json(result);
    res.type('html').send(page('SMART test app', `<p>Patient: <code id="patient">${esc(tok.patient)}</code>. Scope: <code>${esc(tok.scope)}</code></p><table border="1"><tr><th>Read</th><th>Why</th><th>Answer</th><th>As expected</th></tr>${reads.map((r) => `<tr><td><code>${esc(r.path)}</code></td><td>${esc(r.why)}</td><td>${r.status}</td><td>${r.ok ? 'yes' : 'NO'}</td></tr>`).join('')}</table><p id="verdict">${result.allAsExpected ? 'Every read went as it should.' : 'Something did not go as it should.'}</p>`));
  });
  return app;
}

module.exports = { createTestApp, SCOPE };

if (require.main === module) {
  const { EMR_FHIR_BASE: fhirBase, PORT = '4000' } = process.env;
  if (!fhirBase) { console.error('Set EMR_FHIR_BASE, for example http://localhost:3070/api/fhir'); process.exit(1); }
  createTestApp({ fhirBase, redirectUri: `http://localhost:${PORT}/cb` }).listen(Number(PORT), '127.0.0.1', () => console.log(`SMART test app on http://localhost:${PORT} for ${fhirBase}`));
}
