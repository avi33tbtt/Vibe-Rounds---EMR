'use strict';
// S4.07e1 (E4.7): decisions on the Needs coding queue. Table emr.coding_review (migration 0007) is append only: a decision is a new version.
// An element is { type, id, path, resourceVersion } as the queue shows it (src/server/coding-queue.js). The resource is NOT changed here (S4.07f).
//   decide(client, { action, type, id, path, resourceVersion, expectedVersion, decidedBy, system?, code? }, { catalogFor? }) -> row (the new version)
//     propose  no decision yet, or rejected -> proposed   needs a code (and the system when the element allows more than one)
//     approve  proposed -> approved                       no code sent; the proposed code is looked up again
//     edit     proposed, approved or edited -> edited     needs a different code
//     reject   no decision yet, proposed, approved or edited -> rejected   no code
//   apply(client, user, { type, id, path, resourceVersion, expectedVersion }) -> { resource: { type, id, version }, decision }   (S4.07f)
//     writes the approved or edited code into the resource as a NEW version (store amend, so permission, validation and the coding rules run
//     again): the CodeableConcept keeps its text and gains coding [{ system, code, display, version }]; the old version stays in history.
//     expectedVersion is the decision version you saw; resourceVersion the resource version you saw; either stale gives ConflictError. The code,
//     display and release come from the stored decision, never from the caller. The element then has a code, so it leaves the queue.
//   get(client, element) -> row | null (current)      history(client, element) -> [row] (oldest first)
// expectedVersion is the decision version you saw (0 when there is none); resourceVersion is the resource version you saw. A mismatch is a conflict.
// A code is only taken after a lookup in the catalog of an allowed system for that element (coding-rules.json): nothing is ever guessed, and
// ICD can never be stored. The server writes display and release; decidedBy is the reviewer's name (the route will pass the signed-in user).
// No permission check here (the route uses guard.authorizeCoding 'coding.review'). Call on a connection that is not inside a transaction.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const rules = require('../../contracts/coding-rules.json');
const { ValidationError, NotFoundError, ConflictError, amend } = require('./resources');
const { validateResourceCodings, checkCodings, places, isForbidden } = require('./coding');

const ACTIONS = ['propose', 'approve', 'edit', 'reject'];
const CATALOG_URIS = ['snomed', 'loinc', 'rxnorm'].map((k) => rules.systems[k].uri);
const COLS = 'resource_type, resource_id, path, resource_version, version, state, system, code, display, terminology, decided_by, decided_at';
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

const shape = (r) => r && ({
  type: r.resource_type, id: r.resource_id, path: r.path, resourceVersion: r.resource_version, version: r.version, state: r.state,
  system: r.system, code: r.code, display: r.display, terminology: r.terminology, decidedBy: r.decided_by, decidedAt: r.decided_at,
});

function onlyKeys(o, allowed, what) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new ValidationError(`${what} must be an object`);
  const extra = Object.keys(o).filter((k) => !allowed.includes(k));
  if (extra.length) throw new ValidationError(`${what} has fields that are not allowed: ${extra.join(', ')}`);
}
function text(v, name, min, max) {
  if (typeof v !== 'string') throw new ValidationError(`${name} must be text`);
  const t = v.replace(/\s+/g, ' ').trim();
  if (CONTROL.test(t) || t.length < min || t.length > max) throw new ValidationError(`${name} must be ${min} to ${max} characters of plain text`);
  return t;
}
function element(o) {
  if (typeof o.type !== 'string' || !/^[A-Za-z]{1,40}$/.test(o.type)) throw new ValidationError('type must be a resource type name');
  if (typeof o.id !== 'string' || !o.id || o.id.length > 64 || CONTROL.test(o.id)) throw new ValidationError('id must be a resource id');
  if (typeof o.path !== 'string' || !/^[A-Za-z][A-Za-z0-9.[\]]{0,199}$/.test(o.path)) throw new ValidationError('path must be an element path such as code or reaction[0].manifestation[1]');
  if (!Number.isSafeInteger(o.resourceVersion) || o.resourceVersion < 1) throw new ValidationError('resourceVersion is required (the resource version you saw)');
  return { type: o.type, id: o.id, path: o.path, resourceVersion: o.resourceVersion };
}
const KEY = [' WHERE resource_type = $1 AND resource_id = $2 AND path = $3 AND resource_version = $4'];

async function currentRow(client, e) {
  const r = await client.query(`SELECT ${COLS} FROM emr.coding_review${KEY} ORDER BY version DESC LIMIT 1`, [e.type, e.id, e.path, e.resourceVersion]);
  return r.rows[0] || null;
}
async function get(client, input) { return shape(await currentRow(client, element(input))); }
async function history(client, input) {
  const e = element(input);
  const r = await client.query(`SELECT ${COLS} FROM emr.coding_review${KEY} ORDER BY version`, [e.type, e.id, e.path, e.resourceVersion]);
  return r.rows.map(shape);
}

// The catalog systems this element may take as its first coding (from the rules, not from the caller).
function allowedSystems(resource, path) {
  const pl = places(resource).find((p) => p.path === path);
  return pl ? CATALOG_URIS.filter((uri) => checkCodings({ element: pl.element, category: pl.category, codings: [{ system: uri }] }).ok) : [];
}
const defaultCatalogFor = (client, uri) => require('../server/catalog').catalog(client, uri);

const STEP = /^([A-Za-z][A-Za-z0-9]*)(?:\[(\d+)\])?$/;
// A copy of the resource with `coding` set on the CodeableConcept at `path` (it must have text and no coding), or null.
function withCoding(resource, path, coding) {
  const out = structuredClone(resource);
  let v = out;
  for (const part of path.split('.')) {
    const m = STEP.exec(part);
    if (!m || !v || typeof v !== 'object' || !Object.hasOwn(v, m[1])) return null;
    v = v[m[1]];
    if (m[2] !== undefined) { if (!Array.isArray(v)) return null; v = v[Number(m[2])]; }
  }
  if (!v || typeof v !== 'object' || typeof v.text !== 'string' || (Array.isArray(v.coding) && v.coding.length)) return null;
  v.coding = [coding];
  return out;
}

async function apply(client, user, input) {
  onlyKeys(input, ['type', 'id', 'path', 'resourceVersion', 'expectedVersion'], 'an apply request');
  const e = element(input);
  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) throw new ValidationError('expectedVersion is required (the decision version you saw)');
  const r = await client.query(
    `SELECT c.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
      WHERE c.type = $1 AND c.id = $2 AND c.status = 'active'`, [e.type, e.id]);
  if (!r.rows.length) throw new NotFoundError(`${e.type}/${e.id} not found`);
  if (r.rows[0].version !== e.resourceVersion) throw new ConflictError(`${e.type}/${e.id} is at version ${r.rows[0].version}, not ${e.resourceVersion}; read the queue again`);
  if (!validateResourceCodings(r.rows[0].json).unmapped.includes(e.path)) throw new NotFoundError(`${e.type}/${e.id} has no element ${e.path} waiting for a code`);
  const d = await currentRow(client, e);
  if (!d) throw new ConflictError('there is no decision to apply for this element');
  if (d.version !== input.expectedVersion) throw new ConflictError(`${e.type}/${e.id}#${e.path} is at decision version ${d.version}, not ${input.expectedVersion}; read it again`);
  if (!['approved', 'edited'].includes(d.state)) throw new ConflictError(`only an approved or edited code can be applied (this element is ${d.state})`);
  const next = withCoding(r.rows[0].json, e.path, { system: d.system, code: d.code, display: d.display, version: d.terminology });
  if (!next) throw new NotFoundError(`${e.type}/${e.id} has no element ${e.path} waiting for a code`);
  const w = await amend(client, user, next, { expectedVersion: e.resourceVersion });
  return { resource: { type: w.type, id: w.id, version: w.version }, decision: shape(d) };
}

async function decide(client, input, opts = {}) {
  onlyKeys(input, ['action', 'type', 'id', 'path', 'resourceVersion', 'expectedVersion', 'decidedBy', 'system', 'code'], 'a decision');
  const { action } = input;
  if (!ACTIONS.includes(action)) throw new ValidationError('action must be ' + ACTIONS.join(', '));
  const e = element(input);
  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0) throw new ValidationError('expectedVersion is required (the decision version you saw, 0 if none)');
  const by = text(input.decidedBy === undefined ? null : input.decidedBy, 'reviewer name', 2, 100);
  const wantsCode = action === 'propose' || action === 'edit';
  if (!wantsCode && (input.code !== undefined || input.system !== undefined)) throw new ValidationError(`${action} sends no code or system`);
  const code = wantsCode ? text(input.code === undefined ? null : input.code, 'code', 1, 64) : null;
  if (input.system !== undefined && typeof input.system !== 'string') throw new ValidationError('system must be text');

  const r = await client.query(
    `SELECT c.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
      WHERE c.type = $1 AND c.id = $2 AND c.status = 'active'`, [e.type, e.id]);
  if (!r.rows.length) throw new NotFoundError(`${e.type}/${e.id} not found`);
  if (r.rows[0].version !== e.resourceVersion) throw new ConflictError(`${e.type}/${e.id} is at version ${r.rows[0].version}, not ${e.resourceVersion}; read the queue again`);
  const resource = r.rows[0].json;
  if (!validateResourceCodings(resource).unmapped.includes(e.path)) throw new NotFoundError(`${e.type}/${e.id} has no element ${e.path} waiting for a code`);

  const cur = await currentRow(client, e);
  if ((cur ? cur.version : 0) !== input.expectedVersion) throw new ConflictError(`${e.type}/${e.id}#${e.path} is at decision version ${cur ? cur.version : 0}, not ${input.expectedVersion}; read it again`);
  const state = cur ? cur.state : null;
  if (action === 'propose' && state !== null && state !== 'rejected') throw new ConflictError(`a code is already ${state} for this element; use edit or reject`);
  if (action === 'approve' && state !== 'proposed') throw new ConflictError(`only a proposed code can be approved (this element is ${state || 'without a decision'})`);
  if (action === 'edit' && !['proposed', 'approved', 'edited'].includes(state)) throw new ConflictError(`there is no code to edit (this element is ${state || 'without a decision'}); use propose`);
  if (action === 'reject' && state === 'rejected') throw new ConflictError('this element was already rejected');

  let found = null, system = null;
  if (action !== 'reject') {
    const allowed = allowedSystems(resource, e.path);
    if (action === 'approve') system = cur.system;
    else if (input.system !== undefined) {
      if (isForbidden(input.system)) throw new ValidationError('ICD is never entered or stored (E-06)');
      if (!allowed.includes(input.system)) throw new ValidationError(`system ${input.system} is not allowed for ${e.path}`);
      system = input.system;
    } else if (allowed.length === 1) system = allowed[0];
    else throw new ValidationError(allowed.length ? `send system: one of ${allowed.join(', ')}` : `no code system can be used for ${e.path}`);
    found = await (opts.catalogFor || defaultCatalogFor)(client, system).then((cat) => cat.lookup(action === 'approve' ? cur.code : code));
    if (!found) throw new ValidationError(`code ${action === 'approve' ? cur.code : code} is not in the catalog of ${system}`);
    if (action === 'edit' && cur && cur.system === system && cur.code === found.code) throw new ValidationError('the new code is the same as the current one');
  }
  try {
    const w = await client.query(
      `INSERT INTO emr.coding_review (resource_type, resource_id, path, resource_version, version, state, system, code, display, terminology, decided_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING ${COLS}`,
      [e.type, e.id, e.path, e.resourceVersion, (cur ? cur.version : 0) + 1, { propose: 'proposed', approve: 'approved', edit: 'edited', reject: 'rejected' }[action],
        system, found ? found.code : null, found ? found.display : null, found ? found.version : null, by]);
    return shape(w.rows[0]);
  } catch (err) {
    if (err.code === '23505') throw new ConflictError(`${e.type}/${e.id}#${e.path} was decided by someone else; read it again`);
    throw err;
  }
}

module.exports = { decide, apply, get, history, allowedSystems, ACTIONS };
