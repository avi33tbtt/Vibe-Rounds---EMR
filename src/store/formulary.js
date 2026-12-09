'use strict';
// S4.07a (E4.7): the formulary store. A local product (for example a Nepal brand) is mapped to an RxNorm ingredient or clinical drug,
// and the mapping is reviewed by a named person. Table emr.formulary (migration 0006) is append only: a review is a new version.
//   add(client, { product })                                  -> row   (state proposed, no code, version 1)
//   get(client, id)                                           -> row | null          (current version)
//   list(client, { state? })                                  -> [row]               (current versions, by product)
//   review(client, id, { action, reviewer, code?, expectedVersion }, { catalog? }) -> row (the new version)
//     approve  proposed -> approved   needs reviewer and a code the RxNorm catalog knows
//     edit     approved or edited -> edited   needs reviewer and a different code the catalog knows
//     reject   proposed, approved or edited -> rejected   needs reviewer, no code (the product stays without a code)
// The server writes display and terminology release from the catalog; no code is ever guessed or taken without a lookup.
// No permission check here: who may read or review is S4.07b, and the routes (S4.07c) call guard.authorize.
// Call on a connection that is not inside a transaction. PROTOTYPE. Synthetic data only. Not for clinical use.
const rules = require('../../contracts/coding-rules.json');
const { ValidationError, NotFoundError, ConflictError } = require('./resources');

const RXNORM = rules.systems.rxnorm.uri;
const STATES = ['proposed', 'approved', 'edited', 'rejected'];
const COLS = 'id, version, product, state, code, display, terminology, reviewer, reviewed_at, created_at';
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

const shape = (r) => r && ({
  id: String(r.id), version: r.version, product: r.product, state: r.state, code: r.code, display: r.display,
  terminology: r.terminology, reviewer: r.reviewer, reviewedAt: r.reviewed_at, createdAt: r.created_at,
});

function text(v, name, min, max) {
  if (typeof v !== 'string') throw new ValidationError(`${name} must be text`);
  const t = v.replace(/\s+/g, ' ').trim();
  if (CONTROL.test(t) || t.length < min || t.length > max) throw new ValidationError(`${name} must be ${min} to ${max} characters of plain text`);
  return t;
}
function onlyKeys(o, allowed, what) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new ValidationError(`${what} must be an object`);
  const extra = Object.keys(o).filter((k) => !allowed.includes(k));
  if (extra.length) throw new ValidationError(`${what} has fields that are not allowed: ${extra.join(', ')}`);
}
function idOf(id) {
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return String(id);
  if (typeof id === 'string' && /^[1-9][0-9]{0,17}$/.test(id)) return id;
  throw new ValidationError('formulary id must be a positive whole number');
}

async function add(client, input) {
  onlyKeys(input, ['product'], 'a formulary product');
  const product = text(input.product, 'product', 1, 200);
  const r = await client.query(
    `INSERT INTO emr.formulary (id, version, product, state) VALUES (nextval('emr.formulary_id_seq'), 1, $1, 'proposed') RETURNING ${COLS}`, [product]);
  return shape(r.rows[0]);
}

async function currentRow(client, id) {
  const r = await client.query(`SELECT ${COLS} FROM emr.formulary WHERE id = $1 ORDER BY version DESC LIMIT 1`, [id]);
  return r.rows[0] || null;
}
async function get(client, id) { return shape(await currentRow(client, idOf(id))); }

async function list(client, opts = {}) {
  if (opts.state !== undefined && !STATES.includes(opts.state)) throw new ValidationError('state must be one of ' + STATES.join(', '));
  const r = await client.query(
    `SELECT ${COLS} FROM emr.formulary f WHERE version = (SELECT max(version) FROM emr.formulary WHERE id = f.id)
       AND ($1::text IS NULL OR state = $1) ORDER BY product COLLATE "C", id`, [opts.state || null]);
  return r.rows.map(shape);
}

async function defaultCatalog(client) { return require('../server/catalog').catalog(client, RXNORM); }

async function review(client, id, input, opts = {}) {
  const fid = idOf(id);
  onlyKeys(input, ['action', 'reviewer', 'code', 'expectedVersion'], 'a review');
  const { action } = input;
  if (!['approve', 'edit', 'reject'].includes(action)) throw new ValidationError('action must be approve, edit or reject');
  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) throw new ValidationError('expectedVersion is required (the version you saw)');
  const reviewer = text(input.reviewer === undefined ? null : input.reviewer, 'reviewer name', 2, 100);
  let code = null;
  if (action === 'reject') {
    if (input.code !== undefined) throw new ValidationError('a rejected product keeps no code');
  } else {
    code = text(input.code === undefined ? null : input.code, 'code', 1, 64);
  }
  const cur = await currentRow(client, fid);
  if (!cur) throw new NotFoundError('formulary product ' + fid + ' not found');
  if (cur.version !== input.expectedVersion) throw new ConflictError(`formulary product ${fid} is at version ${cur.version}, not ${input.expectedVersion}; read it again`);
  if (action === 'approve' && cur.state !== 'proposed') throw new ConflictError(`only a proposed product can be approved (this one is ${cur.state}); use edit to change its code`);
  if (action === 'edit' && !['approved', 'edited'].includes(cur.state)) throw new ConflictError(`only an approved or edited product can be edited (this one is ${cur.state})`);
  if (action === 'reject' && cur.state === 'rejected') throw new ConflictError('this product was already rejected');
  if (action === 'edit' && cur.code === code) throw new ValidationError('the new code is the same as the current one');
  let found = null;
  if (code !== null) {
    found = await (opts.catalog || await defaultCatalog(client)).lookup(code);
    if (!found) throw new ValidationError(`code ${code} is not in the RxNorm catalog`);
  }
  const state = { approve: 'approved', edit: 'edited', reject: 'rejected' }[action];
  try {
    const r = await client.query(
      `INSERT INTO emr.formulary (id, version, product, state, code, display, terminology, reviewer, reviewed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now()) RETURNING ${COLS}`,
      [fid, cur.version + 1, cur.product, state, found ? found.code : null, found ? found.display : null, found ? found.version : null, reviewer]);
    return shape(r.rows[0]);
  } catch (e) {
    if (e.code === '23505') throw new ConflictError(`formulary product ${fid} was changed by someone else; read it again`);
    throw e;
  }
}

module.exports = { add, get, list, review, STATES };
