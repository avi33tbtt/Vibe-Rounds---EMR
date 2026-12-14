'use strict';
// S19.03a, S19.03b (W09): the FHIR read layer over the resource store. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET /api/fhir/metadata        the CapabilityStatement (signed in; it holds no patient data)
//   GET /api/fhir/:Type/:id       read of one record, the six types of D-19b
//   GET /api/fhir/:Type?...       search (S19.03c): patient, _id (Patient), code, _count, _offset; a Bundle of type searchset, latest versions, entered in error left out
// The base is /api/fhir (not /fhir): every route sits behind the session gate of createApp; SMART on FHIR (S19.09c) adds a bearer token for this base only; scopes are checked in guard.authorize.
// A read goes through store.get: permission check and audit row first (so a refused role learns nothing about existence), then the latest version.
// A record entered in error is not returned (410 Gone). Errors are FHIR OperationOutcome. Reads store nothing.
// S20.04d3a (W19): POST /api/fhir takes the transaction Bundle that VCF `$extract` makes: the d1 check, then d2 for every entry, then ONE createAll (all or none).
//   A signed-in session, or (S20.04d3b) a SMART backend token with the scope system/Observation.c; no other token can write. Role: doctor or nurse (prepareElement).
//   The encounter is the patient's one active encounter (none or several: 409). The reply is a transaction-response Bundle: 201 for a new record, 200 for one already stored with the same content.
const express = require('express');
const S = require('../store/resources');
const { capabilityStatement, SERVED_TYPES } = require('../fhir/capability');
const { parseSearch, CODE_PATH } = require('../fhir/search');
const { authorize } = require('../auth/guard');
const path = require('node:path');
const { checkExtractTransaction } = require('../fhir/extract-transaction');
const { prepareExtracted } = require('../context/extract-writer');
const { loadInstalled } = require('../context/content');

const TYPE_SET = new Set(SERVED_TYPES);
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const outcome = (code, text) => ({ resourceType: 'OperationOutcome', issue: [{ severity: 'error', code, diagnostics: text }] });
const FHIR_JSON = 'application/fhir+json; charset=utf-8';
const STATUS = { ForbiddenError: [403, 'forbidden'], NotFoundError: [404, 'not-found'], ValidationError: [400, 'invalid'], ConflictError: [409, 'conflict'] };

// `smart` (optional): { tokenUrl } of the SMART token endpoint, so the CapabilityStatement says so (S19.09c).
// `elements` (optional): a function returning the installed element files (default: EMR_CONTENT_DIR, as the context routes use), for the $extract write.
const DEFAULT_DIR = path.join(__dirname, '..', '..', 'content', 'installed');
const fhirRoutes = (pool, { smart, elements } = {}) => (api) => {
  const r = express.Router();
  const installed = elements || (() => loadInstalled(process.env.EMR_CONTENT_DIR || DEFAULT_DIR).filter((c) => c.type === 'encyclopedia-element').map((c) => c.json));
  const send = (res, status, body) => res.status(status).set('Content-Type', FHIR_JSON).send(JSON.stringify(body));
  r.post('/', express.json({ type: ['application/json', 'application/fhir+json'], limit: '1mb' }), async (req, res) => {
    const checked = checkExtractTransaction(req.body);
    if (!checked.ok) return send(res, 400, { resourceType: 'OperationOutcome', issue: checked.problems.map((p) => ({ severity: 'error', code: 'invalid', diagnostics: (p.resource ? p.resource + ': ' : '') + p.message, ...(p.entry !== null ? { expression: [`Bundle.entry[${p.entry}]`] } : {}) })) });
    const patientId = checked.patientId;
    await authorize(pool, req.user, 'create', 'Observation', { patientId });   // role, ceiling and (for a token) the scope system/Observation.c, audited, so a refused caller learns nothing about encounters
    // S20.04d3b: the scope is checked once, above. The steps below also read the Encounter and create the Provenance, which a token with only system/Observation.c could not do, so they run as the client's role (the ceiling was applied above).
    const actor = req.user && req.user.smart ? { ...req.user, smart: undefined } : req.user;
    let list;
    try { list = installed(); } catch (e) { return send(res, 503, outcome('transient', 'the installed content is not available')); }
    const active = (await pool.query("SELECT id FROM emr.current WHERE type = 'Encounter' AND patient_id = $1 AND status = 'active' ORDER BY id", [patientId])).rows;
    if (active.length !== 1) return send(res, 409, outcome('conflict', active.length ? 'the patient has more than one active encounter; cannot tell which one this is' : 'the patient has no active encounter'));
    const client = await pool.connect();
    try {
      const prepared = [];
      for (const observation of checked.observations) prepared.push(await prepareExtracted(client, actor, { patientId, encounterId: active[0].id, observation, elements: list }));
      const fresh = prepared.flatMap((p) => p.resources);
      if (fresh.length) await S.createAll(client, actor, fresh);   // one transaction: all or none
      send(res, 200, { resourceType: 'Bundle', type: 'transaction-response', entry: prepared.map((p) => ({ response: { status: p.existing ? '200 OK' : '201 Created', location: `Observation/${p.id}` } })) });
    } finally { client.release(); }
  });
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
