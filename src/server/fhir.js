'use strict';
// S19.03a, S19.03b (W09): the FHIR read layer over the resource store. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET /api/fhir/metadata        the CapabilityStatement (signed in; it holds no patient data)
//   GET /api/fhir/:Type/:id       read of one record, the six types of D-19b
// The base is /api/fhir (not /fhir): every route sits behind the session gate of createApp; SMART on FHIR (S19.09) changes login later.
// A read goes through store.get: permission check and audit row first (so a refused role learns nothing about existence), then the latest version.
// A record entered in error is not returned (410 Gone). Errors are FHIR OperationOutcome. Nothing is stored or changed. Search is S19.03c.
const express = require('express');
const S = require('../store/resources');
const { capabilityStatement, FHIR_TYPES } = require('../fhir/capability');

const TYPE_SET = new Set(FHIR_TYPES);
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const outcome = (code, text) => ({ resourceType: 'OperationOutcome', issue: [{ severity: 'error', code, diagnostics: text }] });
const FHIR_JSON = 'application/fhir+json; charset=utf-8';
const STATUS = { ForbiddenError: [403, 'forbidden'], NotFoundError: [404, 'not-found'], ValidationError: [400, 'invalid'], ConflictError: [409, 'conflict'] };

const fhirRoutes = (pool) => (api) => {
  const r = express.Router();
  r.get('/metadata', (req, res) => {
    res.set('Content-Type', FHIR_JSON).send(JSON.stringify(capabilityStatement()));
  });
  r.get('/:type/:id', async (req, res) => {
    const { type, id } = req.params;
    if (!TYPE_SET.has(type)) return res.status(404).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome('not-supported', `${String(type).slice(0, 40)} is not served here`)));
    if (!ID.test(id)) return res.status(400).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome('invalid', 'the id must be 1 to 64 letters, digits, "-" or "."')));
    const cur = await S.get(pool, req.user, type, id);
    if (cur.status === 'entered-in-error') return res.status(410).set('Content-Type', FHIR_JSON).send(JSON.stringify(outcome('deleted', `${type}/${id} was entered in error`)));
    res.set({ 'Content-Type': FHIR_JSON, ETag: `W/"${cur.version}"` }).send(JSON.stringify(cur.json));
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
