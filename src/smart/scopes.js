'use strict';
// S19.09b (W43): SMART on FHIR scopes (SMART App Launch 2.x, "permission-v2" syntax). Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
// parseScopes(text) -> { granted: [...], unsupported: [{ scope, reason }] }. The caller refuses a request that has any unsupported scope (invalid_scope); nothing is dropped silently.
//   resource scope:  <context>/<Type or *>.<perms>   context system | patient | user; Type is one of the served types (the six of D-19b and QuestionnaireResponse, S20.04d4c2); perms is r, s or rs (read, search)
//   other:           launch (EHR launch), launch/patient (standalone: ask which patient), openid, fhirUser
// S20.04d3b: the one write scope is system/Observation.c (the VCF $extract transaction); alone, not with r or s, no wildcard.
// Not supported, so refused with a reason: any other create, update, delete (the layer is read only), SMART v1 scopes (read, write), granular scope
// parameters (?category=...), offline_access and online_access (no refresh tokens yet), and any type that is not served.
const { SERVED_TYPES } = require('../fhir/capability');

const CONTEXTS = Object.freeze(['system', 'patient', 'user']);
const OTHER = Object.freeze(['launch', 'launch/patient', 'openid', 'fhirUser']);
const RES = /^(system|patient|user)\/([A-Za-z]+|\*)\.([a-z]+)(\?.*)?$/;

function parseOne(s) {
  if (OTHER.includes(s)) return { scope: { kind: s } };
  if (/^(patient|user|system)\/[A-Za-z*]+\.(read|write|\*)$/.test(s)) return { reason: 'SMART v1 scopes are not supported; use the v2 form, for example patient/Observation.rs' };
  if (s === 'offline_access' || s === 'online_access') return { reason: 'refresh tokens are not supported yet' };
  const m = RES.exec(s);
  if (!m) return { reason: 'not a scope this server knows' };
  const [, context, type, perms, params] = m;
  if (params) return { reason: 'granular scopes (search parameters on a scope) are not supported' };
  if (type !== '*' && !SERVED_TYPES.includes(type)) return { reason: `${type} is not served here (served: ${SERVED_TYPES.join(', ')})` };
  if (/[ud]/.test(perms) || (/c/.test(perms) && perms !== 'c')) return { reason: 'this server is read only: only r and s (read, search) are supported, and c alone on system/Observation (S20.04d3b)' };
  if (perms === 'c') {   // the one write: VCF $extract transaction. System context, Observation only, no wildcard, never mixed with r or s.
    if (context === 'system' && type === 'Observation') return { scope: { kind: 'resource', context, type, read: false, search: false, create: true } };
    return { reason: 'this server is read only; the one write scope is system/Observation.c' };
  }
  if (!['r', 's', 'rs'].includes(perms)) return { reason: 'permissions must be r, s or rs, in that order' };
  return { scope: { kind: 'resource', context, type, read: perms.includes('r'), search: perms.includes('s') } };
}

function parseScopes(text) {
  const granted = [], unsupported = [];
  if (typeof text !== 'string' || !text.trim() || text.length > 2000 || /[^\x20-\x7e]/.test(text)) return { granted, unsupported: [{ scope: '', reason: 'scope must be a non-empty space separated list of plain text' }] };
  for (const s of new Set(text.trim().split(/ +/))) {
    const r = parseOne(s);
    if (r.scope) granted.push({ text: s, ...r.scope }); else unsupported.push({ scope: s.slice(0, 80), reason: r.reason });
  }
  return { granted, unsupported };
}

// May these (already parsed) scopes do `interaction` ('read' or 'search') on `type`? `context` is 'system', 'patient' or 'user' (what the token is for).
// A wildcard covers the served types only, and never create (that is system/Observation.c by name). Deny by default.
function allows(scopes, context, type, interaction) {
  if (!CONTEXTS.includes(context) || !SERVED_TYPES.includes(type) || !['read', 'search', 'create'].includes(interaction)) return false;
  return scopes.some((s) => s.kind === 'resource' && s.context === context && (interaction === 'create' ? s.type === type && s.create : (s.type === '*' || s.type === type) && (interaction === 'read' ? s.read : s.search)));
}

module.exports = { parseScopes, allows, CONTEXTS, OTHER };
