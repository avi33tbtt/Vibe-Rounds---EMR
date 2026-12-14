'use strict';
// S19.03a, S19.03b (W09): the FHIR read layer over the resource store. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET /api/fhir/metadata        the CapabilityStatement (signed in; it holds no patient data)
//   GET /api/fhir/:Type/:id       read of one record, the six types of D-19b
//   GET /api/fhir/:Type?...       search (S19.03c): patient, _id (Patient), code, _count, _offset; a Bundle of type searchset, latest versions, entered in error left out
// The base is /api/fhir (not /fhir): every route sits behind the session gate of createApp; SMART on FHIR (S19.09c) adds a bearer token for this base only; scopes are checked in guard.authorize.
// A read goes through store.get: permission check and audit row first (so a refused role learns nothing about existence), then the latest version.
// A record entered in error is not returned (410 Gone). Errors are FHIR OperationOutcome. Nothing is stored or changed. 
const express = require('express');
const S = require('../store/resources');
const { capabilityStatement, FHIR_TYPES } = require('../fhir/capability');
const { parseSearch, CODE_PATH } = require('../fhir/search');
const { authorize } = require('../auth/guard');

const TYPE_SET = new Set(FHIR_TYPES);
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const outcome = (code, text) => ({ resourceType: 'OperationOutcome', issue: [{ severity: 'error', code, diagnostics: text }] });
const FHIR_JSON = 'application/fhir+json; charset=utf-8';
const STATUS = { ForbiddenError: [403, 'forbidden'], NotFoundError: [404, 'not-found'], ValidationError: [400, 'invalid'], ConflictError: [409, 'conflict'] };

// `smart` (optional): { tokenUrl } of the SMART token endpoint, so the CapabilityStatement says so (S19.09c).
const fhirRoutes = (pool, { smart } = {}) => (api) => {
  const r = express.Router();
  r.get('/metadata', (req, res) => {
    res.set('Content-Type', FHIR_JSON).send(JSON.stringify(capabilityStatement({ smart })));
  });
  r.get('/:type/:id', async (req, res) => {
    const { type, id } = req.params;
    if (!TYPE_SET.has(type)) return res.status(404).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome('not-supported', `${String(type).slice(0, 40)} is not served here`)));
    if (!ID.test(id)) return res.status(400).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome('invalid', 'the id must be 1 to 64 letters, digits, "-" or "."')));
    const cur = await S.get(pool, req.user, type, id);
    if (cur.status === 'entered-in-error') return res.status(410).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome('deleted', `${type}/${id} was entered in error`)));
    res.set({ 'Content-Type': FHIR_JSON, ETag: `W/"${cur.version}"` }).send(JSON.stringify(cur.json));
  });
  r.get('/:type', async (req, res) => {
    const { type } = req.params;
    if (!TYPE_SET.has(type)) return res.status(404).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome('not-supported', `${String(type).slice(0, 40)} is not served here`)));
    const p = parseSearch(type, req.query);
    if (!p.ok) return res.status(400).set('Content-Type', FHIR_JSON).send(JSON.stringify({ resourceType: 'OperationOutcome', issue: p.problems.map((d) => ({ severity: 'error', code: 'not-supported', diagnostics: d })) }));
    await authorize(pool, req.user, 'read', type, { patientId: p.patient || (type === 'Patient' && p.id ? p.id : undefined), interaction: 'search' });   // role first; one audit row per search
    const where = ["c.type = $1", "c.status <> 'entered-in-error'"], args = [type];
    if (p.patient) { args.push(p.patient); where.push(`c.patient_id = $${args.length}`); }
    if (p.id) { args.push(p.id); where.push(`c.id = $${args.length}`); }
    if (p.code) {
      const path = CODE_PATH[type];
      if (p.code.anySystem || p.code.system) {   // `code` (any system) or `system|code`
        args.push(JSON.stringify({ coding: [p.code.system ? { system: p.code.system, code: p.code.code } : { code: p.code.code }] }));
        where.push(`r.json->'${path}' @> $${args.length}::jsonb`);
      } else {                                   // `|code`: a coding with that code and no system
        args.push(p.code.code);
        where.push(`EXISTS (SELECT 1 FROM jsonb_array_elements(r.json->'${path}'->'coding') k WHERE k->>'code' = $${args.length} AND NOT (k ? 'system'))`);
      }
    }
    const from = 'FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version) WHERE ' + where.join(' AND ');
    const total = Number((await pool.query('SELECT count(*) AS n ' + from, args)).rows[0].n);
    const rows = (await pool.query(`SELECT r.id, r.json ${from} ORDER BY r.id LIMIT ${p.count} OFFSET ${p.offset}`, args)).rows;
    const qs = (off) => { const u = new URLSearchParams(Object.entries(req.query).filter(([k]) => k !== '_offset')); u.set('_offset', String(off)); return `${type}?${u}`; };
    const link = [{ relation: 'self', url: qs(p.offset) }];
    if (p.offset + rows.length < total) link.push({ relation: 'next', url: qs(p.offset + p.count) });
    res.set('Content-Type', FHIR_JSON).send(JSON.stringify({ resourceType: 'Bundle', type: 'searchset', total, link,
      entry: rows.map((x) => ({ fullUrl: `${type}/${x.id}`, resource: x.json, search: { mode: 'match' } })) }));
  });
  // FHIR clients expect an OperationOutcome, not the app's own {code, error}. Unknown errors fall through to the app's handler (no detail leaks).
  r.use((err, req, res, next) => {
    const known = STATUS[err && err.name];
    if (!known || res.headersSent) return next(err);
    res.status(known[0]).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome(known[1], err.message)));
  });
  api.use('/fhir', r);
};

module.exports = { fhirRoutes };
