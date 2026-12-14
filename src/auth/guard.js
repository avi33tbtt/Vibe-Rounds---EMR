'use strict';
// S2.02c: the one place that asks the permission matrix and writes the audit row. Every call goes through here.
// Fail closed: the audit row is written BEFORE the answer is returned, and if it cannot be written the call is not allowed.
// `user` is what checkSession returned ({ id, username, role }) or null/undefined when nobody is signed in.
// Note for callers: write the check on the connection you use for the audit, but do not put it inside a transaction
// you may roll back, or a refusal's row is rolled back with it (use a separate connection or call it before BEGIN).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const { allows } = require('../smart/scopes');
const { canMarketAdmin, canReadContext, canFillPathway, can, canAdmin, canCoding, canSaveForm, canExportCase, canExportChart, canImportChart } = require('./permissions');

class ForbiddenError extends Error {
  constructor(m) { super(m); this.name = 'ForbiddenError'; this.code = 'FORBIDDEN'; }
}
const str = (v) => (typeof v === 'string' && v.length <= 200 ? v : null);
// pg returns a bigint id as a string, so accept a safe integer or a string of digits
const id = (v) => (Number.isSafeInteger(v) && v > 0 ? String(v) : typeof v === 'string' && /^[1-9][0-9]{0,17}$/.test(v) ? v : null);

async function write(client, user, action, type, ref, outcome, reason) {
  await client.query(
    `INSERT INTO emr.audit_log (user_id, username, role, action, resource_type, resource_id, patient_id, outcome, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id(user && user.id), str(user && user.username), str(user && user.role),
      str(action) || 'invalid', str(type), str(ref.id), str(ref.patientId), outcome, reason]);
}

// Resolves true when allowed; throws ForbiddenError when refused. Both outcomes are written first.
// S19.09c, S19.09d: a SMART client (user.smart = { scopes, ceiling, patient }) is held to its person's role (or the backend client's role), the client's own role ceiling AND its scopes, read only.
// Scope grants: system/ and user/ scopes reach what the roles allow; patient/ scopes reach only the one patient chosen by the person (smart.patient): ref.patientId must be that patient.
// ref.interaction 'search' needs the s scope, otherwise r. Every other authorize* function below treats such a client as not signed in: a bearer token reaches /api/fhir only.
function smartGrant(smart, type, interaction) {
  if (['system', 'user'].some((c) => allows(smart.scopes, c, type, interaction))) return 'any';
  return allows(smart.scopes, 'patient', type, interaction) ? 'patient' : null;
}
async function authorize(client, user, action, type, ref = {}) {
  const signedIn = !!(user && typeof user.role === 'string');
  const sm = signedIn && user.smart;
  const roleOk = signedIn && can(user.role, action, type) && (!sm || !sm.ceiling || can(sm.ceiling, action, type));
  const grant = !sm ? 'any' : action === 'read' ? smartGrant(sm, type, ref.interaction === 'search' ? 'search' : 'read') : action === 'create' && allows(sm.scopes, 'system', type, 'create') ? 'any' : null;   // S20.04d3b: create only by a system scope
  const scopeOk = grant === 'any' || (grant === 'patient' && typeof sm.patient === 'string' && ref.patientId === sm.patient);
  const ok = roleOk && scopeOk;
  await write(client, user, action, type, ref, ok ? 'allowed' : 'refused', ok ? null : (!signedIn ? 'not-signed-in' : !roleOk ? 'role-not-permitted' : 'scope-not-granted'));
  if (!ok) throw new ForbiddenError(!signedIn ? 'not signed in' : !roleOk ? `${user.role} may not ${action} ${type}` : `the token's scopes do not allow ${ref.interaction === 'search' ? 'searching' : action} ${type}${grant === 'patient' ? ' outside the chosen patient' : ''}`);
  return true;
}

// Same for administration permissions: users.manage, audit.read, feed.status.
async function authorizeAdmin(client, user, permission) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canAdmin(user.role, permission);
  await write(client, user, permission, null, {}, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not ${permission}` : 'not signed in');
  return true;
}

// Same for the coding permissions (S4.07b): coding.formulary.read, coding.queue.read, coding.review.
async function authorizeCoding(client, user, permission) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canCoding(user.role, permission);
  await write(client, user, permission, null, {}, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not ${permission}` : 'not signed in');
  return true;
}

// Same for saving a reviewed form (S5.07d2): forms.save.
async function authorizeFormSave(client, user, patientId) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canSaveForm(user.role);
  await write(client, user, 'forms.save', null, { patientId }, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not forms.save` : 'not signed in');
  return true;
}

// Same for filling a suggested pathway (S12.10b): pathway.fill, one audit row per call.
async function authorizePathwayFill(client, user, patientId) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canFillPathway(user.role);
  await write(client, user, 'pathway.fill', null, { patientId }, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not pathway.fill` : 'not signed in');
  return true;
}

// Same for the encounter's context (S14.07): context.read, one audit row per call.
async function authorizeContext(client, user, patientId) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canReadContext(user.role);
  await write(client, user, 'context.read', null, { patientId }, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not context.read` : 'not signed in');
  return true;
}

// Same for downloading a case as a Bundle file (S5.08a): case.export, one audit row per call.
async function authorizeCaseExport(client, user, patientId) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canExportCase(user.role);
  await write(client, user, 'case.export', null, { patientId }, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not case.export` : 'not signed in');
  return true;
}

// Same for downloading a whole chart as a Bundle file (S8.12a): chart.export, doctor only, one audit row per call.
async function authorizeChartExport(client, user, patientId) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canExportChart(user.role);
  await write(client, user, 'chart.export', null, { patientId }, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not chart.export` : 'not signed in');
  return true;
}

// Same for staging a Bundle for import (S8.12c3): chart.import, doctor only, one audit row per call. The Bundle's patient is not an EMR patient yet, so no patient id.
async function authorizeChartImport(client, user) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && canImportChart(user.role);
  await write(client, user, 'chart.import', null, {}, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not chart.import` : 'not signed in');
  return true;
}

// Same for the Marketplace tab (S18.03): permission market:admin, admin only. One audit row per call, action market.items | market.sync | market.install | market.uninstall,
// the item key (if any) in resource_id. The row is written before any lookup, so a role that may not ask learns nothing about the Marketplace.
const MARKET_OPS = Object.freeze(['items', 'sync', 'install', 'uninstall']);
async function authorizeMarket(client, user, op, key) {
  const signedIn = !!(user && typeof user.role === 'string') && !user.smart;
  const ok = signedIn && MARKET_OPS.includes(op) && canMarketAdmin(user.role);
  await write(client, user, 'market.' + op, null, { id: typeof key === 'string' ? key : null }, ok ? 'allowed' : 'refused', ok ? null : (signedIn ? 'role-not-permitted' : 'not-signed-in'));
  if (!ok) throw new ForbiddenError(signedIn ? `${user.role} may not market:admin` : 'not signed in');
  return true;
}

// The audit log is read through the same check, so reading it is itself audited. Newest first, at most 500 rows.
async function readAudit(client, user, { limit = 100, patientId, userId } = {}) {
  await authorizeAdmin(client, user, 'audit.read');
  const n = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
  const r = await client.query(
    `SELECT * FROM emr.audit_log WHERE ($1::text IS NULL OR patient_id = $1) AND ($2::bigint IS NULL OR user_id = $2::bigint)
     ORDER BY id DESC LIMIT $3`, [str(patientId), id(userId), n]);
  return r.rows;
}

// S8.15g1 (finding 3): one audit row for a sign-in, a failed sign-in, a throttled attempt or a sign-out. `user` is the account when known;
// `typedName` is the user name that was typed (never the password). Fail closed for a successful sign-in: the caller writes this before it hands out a session.
async function auditAuth(client, user, action, outcome, reason, typedName) {
  const who = user || { username: typeof typedName === 'string' ? typedName.toLowerCase().slice(0, 64) : null };
  await write(client, who, action, null, {}, outcome, reason);
}

module.exports = { authorizeMarket, authorizeContext, authorizePathwayFill, auditAuth, authorizeFormSave, authorizeCaseExport, authorizeChartExport, authorizeChartImport, authorize, authorizeAdmin, authorizeCoding, readAudit, ForbiddenError };
