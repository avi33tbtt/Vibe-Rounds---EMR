'use strict';
// S19.09b (W43): the registry of SMART clients: one version-controlled JSON file per client in a folder. Pure apart from reading that folder.
// PROTOTYPE. Synthetic data only. Not for clinical use. No dynamic registration: a client exists only because a person added and reviewed its file.
// loadClients(dir) -> { clients: Map(client_id -> client), problems: [words] }. A bad file is refused whole and named; the others still load.
// A file holds PUBLIC keys only. A secret, a private key member or a key URL is refused: the server never fetches a URL for keys (no outbound calls) and never stores a secret.
const fs = require('node:fs');
const path = require('node:path');
const { ROLES, can } = require('../auth/permissions');
const { FHIR_TYPES } = require('../fhir/capability');
const { parseScopes } = require('./scopes');

const TYPES = Object.freeze(['backend', 'confidential-app', 'public-app']);
const ID = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const PRIVATE_JWK = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'k', 'oth'];
const ALGS = ['RS384', 'ES384'];                                  // the two the SMART Backend Services profile requires
const CURVES = { 'ES384': 'P-384' };
const FORBIDDEN_FIELDS = ['client_secret', 'secret', 'password', 'jwks_uri'];

const loopback = (h) => ['localhost', '127.0.0.1', '[::1]'].includes(h);
function redirectProblem(u) {
  let x; try { x = new URL(u); } catch (e) { return 'is not a URL'; }
  if (x.hash) return 'must not have a fragment';
  if (u.includes('*')) return 'must not have a wildcard (redirect URIs are matched exactly)';
  if (x.protocol === 'https:' || (x.protocol === 'http:' && loopback(x.hostname))) return null;
  return 'must be https (http only for localhost, 127.0.0.1 or [::1])';
}

function jwkProblems(k, i) {
  const at = `jwks.keys[${i}]`;
  if (!k || typeof k !== 'object' || Array.isArray(k)) return [`${at} must be an object`];
  const out = [];
  for (const f of PRIVATE_JWK) if (f in k) out.push(`${at} has the private member "${f}": a client file holds public keys only`);
  if (out.length) return out;
  if (typeof k.kid !== 'string' || !/^[\w.:-]{1,128}$/.test(k.kid)) out.push(`${at}.kid is required (1 to 128 plain characters)`);
  if (!ALGS.includes(k.alg)) out.push(`${at}.alg must be ${ALGS.join(' or ')}`);
  if (k.use !== undefined && k.use !== 'sig') out.push(`${at}.use must be "sig" when given`);
  if (k.alg === 'RS384') { if (k.kty !== 'RSA' || typeof k.n !== 'string' || typeof k.e !== 'string') out.push(`${at} must be an RSA key with n and e`); else if (Buffer.from(k.n, 'base64url').length < 256) out.push(`${at} RSA key must be at least 2048 bits`); }
  if (k.alg === 'ES384') { if (k.kty !== 'EC' || k.crv !== CURVES.ES384 || typeof k.x !== 'string' || typeof k.y !== 'string') out.push(`${at} must be an EC P-384 key with x and y`); }
  return out;
}

function validateClient(c) {
  const p = [];
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['the file must hold one JSON object'];
  for (const f of FORBIDDEN_FIELDS) if (f in c) p.push(`"${f}" is not allowed: the server stores no secret and fetches no key URL`);
  if (typeof c.client_id !== 'string' || !ID.test(c.client_id)) p.push('client_id must be 3 to 64 characters: lower case letters, digits, dot, underscore, hyphen');
  if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 120) p.push('name is required (up to 120 characters)');
  if (!TYPES.includes(c.type)) p.push(`type must be one of ${TYPES.join(', ')}`);
  if (typeof c.enabled !== 'boolean') p.push('enabled must be true or false (a new client starts as false until reviewed)');
  if (typeof c.reviewed_by !== 'string' || !c.reviewed_by.trim()) { if (c.enabled === true) p.push('an enabled client needs reviewed_by (the person who reviewed this file)'); }
  if (!ROLES.includes(c.role) || c.role === 'admin') p.push('role must be one of doctor, nurse, lab, viewer (the most this client can ever read, whatever its scopes say)');
  else if (!FHIR_TYPES.some((t) => can(c.role, 'read', t))) p.push(`role ${c.role} can read none of the served types`);
  if (!Array.isArray(c.scopes) || !c.scopes.length) p.push('scopes must list the scopes this client may ask for');
  else {
    const r = parseScopes(c.scopes.join(' '));
    for (const u of r.unsupported) p.push(`scope "${u.scope}": ${u.reason}`);
    for (const g of r.granted) {
      if (g.kind !== 'resource') continue;
      if (c.type === 'backend' && g.context !== 'system') p.push(`scope ${g.text}: a backend client may only ask for system/ scopes`);
      if (c.type !== 'backend' && g.context === 'system') p.push(`scope ${g.text}: an app may not ask for system/ scopes`);
    }
    if (c.type === 'backend' && r.granted.some((g) => g.kind !== 'resource')) p.push('a backend client has no user: launch, openid and fhirUser are not allowed');
  }
  if (c.type === 'backend' || c.type === 'confidential-app') {
    const ks = c.jwks && c.jwks.keys;
    if (!Array.isArray(ks) || !ks.length) p.push('jwks.keys is required: the public key(s) the client signs with');
    else { ks.forEach((k, i) => p.push(...jwkProblems(k, i))); const ids = ks.map((k) => k && k.kid); if (new Set(ids).size !== ids.length) p.push('jwks.keys has a repeated kid'); }
  } else if (c.jwks !== undefined) p.push('a public-app has no keys (it proves itself with PKCE only)');
  if (c.type === 'backend') { if (c.redirect_uris !== undefined) p.push('a backend client has no redirect_uris'); }
  else {
    if (!Array.isArray(c.redirect_uris) || !c.redirect_uris.length) p.push('redirect_uris is required for an app');
    else c.redirect_uris.forEach((u, i) => { const r = typeof u === 'string' ? redirectProblem(u) : 'is not a string'; if (r) p.push(`redirect_uris[${i}] ${r}`); });
    if (c.launch_uri !== undefined && (typeof c.launch_uri !== 'string' || redirectProblem(c.launch_uri))) p.push('launch_uri must be an https URL (http only for loopback)');
  }
  return p;
}

function loadClients(dir) {
  const clients = new Map(), problems = [];
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort(); } catch (e) { return { clients, problems: [`cannot read the client folder: ${e.code || e.message}`] }; }
  for (const f of files) {
    let c;
    try { c = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { problems.push(`${f}: not valid JSON`); continue; }
    const p = validateClient(c);
    if (p.length) { problems.push(...p.map((x) => `${f}: ${x}`)); continue; }
    if (clients.has(c.client_id)) { problems.push(`${f}: client_id ${c.client_id} is already used by another file`); continue; }
    if (f !== c.client_id + '.json') { problems.push(`${f}: the file name must be <client_id>.json`); continue; }
    clients.set(c.client_id, Object.freeze(c));
  }
  return { clients, problems };
}

module.exports = { validateClient, loadClients, TYPES };
