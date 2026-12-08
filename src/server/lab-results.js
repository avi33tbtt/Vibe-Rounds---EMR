'use strict';
// S4.05b (E4.5): laboratory results (Observation, category laboratory, basedOn an order). PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/patients/:id/lab-results                           current lab results (not entered in error), newest first, each with its order
//   POST /api/patients/:id/lab-results                           { orderId, value, unit, effective? }  lab role only; the order must be an active lab order of this patient
//   POST /api/patients/:id/lab-results/:obsId/entered-in-error   { expectedVersion }                   lab role only
// The test code and display are taken from the order (the caller cannot choose them); the server writes status `final`, the category and the
// UCUM system. One current result per order: a wrong result is retired (entered in error) and entered again, as with vitals. The permission
// matrix works on types, so doctor and nurse could write any Observation; this module lets only the lab role write a lab result.
// Doctor, nurse, viewer and lab read; admin is refused. Acknowledgement (S4.05c) completes the order.
const crypto = require('node:crypto');
const { authorize, ForbiddenError } = require('../auth/guard');
const S = require('../store/resources');
const { timeOf } = require('./encounters');

const UCUM = 'http://unitsofmeasure.org', CAT = 'http://terminology.hl7.org/CodeSystem/observation-category';
const LABRES = JSON.stringify({ category: [{ coding: [{ system: CAT, code: 'laboratory' }] }] });
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};
const labOnly = (user) => { if (!user || user.role !== 'lab') throw new ForbiddenError('only the lab role enters or retires a lab result'); };
const isLabOrder = (json) => (json.category || []).some((c) => (c.coding || []).some((k) => k.code === 'laboratory'));
const refId = (ref, type) => (ref && typeof ref.reference === 'string' && ref.reference.startsWith(type + '/') ? ref.reference.slice(type.length + 1) : null);

const result = (row, orders) => {
  const r = row.json, c = (r.code && r.code.coding && r.code.coding[0]) || {}, q = r.valueQuantity || {};
  const orderId = refId((r.basedOn || [])[0], 'ServiceRequest'), o = orderId && orders.get(orderId);
  return { id: r.id, version: row.version, code: c.code || null, display: c.display || null, value: q.value === undefined ? null : q.value, unit: q.code || q.unit || null,
    effective: r.effectiveDateTime || null, orderId, orderStatus: o ? o.status : null };
};

function numberOf(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new S.ValidationError('value must be a number');
  if (Math.abs(v) > 1e9) throw new S.ValidationError('value is out of range');
  return v;
}
function unitOf(u) {
  if (typeof u !== 'string' || !/^[\x21-\x7e]{1,30}$/.test(u)) throw new S.ValidationError('unit must be a UCUM unit: 1 to 30 characters with no spaces');
  return u;
}

// The order must exist, belong to this patient, be a lab order that is not entered in error, and still be active.
async function activeOrder(client, user, patientId, orderId) {
  const bad = new S.ValidationError('orderId must be a lab order of this patient');
  if (typeof orderId !== 'string' || !orderId) throw bad;
  let row;
  try { row = await S.get(client, user, 'ServiceRequest', orderId); } catch (e) { if (e instanceof S.NotFoundError) throw bad; throw e; }
  if (row.patient_id !== patientId || row.status !== 'active' || !isLabOrder(row.json)) throw bad;
  if (row.json.status !== 'active') throw new S.ConflictError(`this order is ${row.json.status}; a result needs an active order`);
  return row;
}

function labResultRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/patients/:id/lab-results', async (req, res) => {
      await authorize(pool, req.user, 'read', 'Observation', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Observation' AND c.patient_id = $1 AND c.status = 'active' AND r.json @> $2::jsonb
         ORDER BY r.json->>'effectiveDateTime' DESC NULLS LAST, r.id`, [patient.id, LABRES]);
      const ids = r.rows.map((x) => refId((x.json.basedOn || [])[0], 'ServiceRequest')).filter(Boolean);
      const orders = new Map();
      if (ids.length) {
        const o = await pool.query(`SELECT r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
          WHERE c.type = 'ServiceRequest' AND c.patient_id = $1 AND c.id = ANY($2)`, [patient.id, ids]);
        o.rows.forEach((x) => orders.set(x.json.id, x.json));
      }
      res.json({ results: r.rows.map((x) => result(x, orders)) });
    });

    api.post('/patients/:id/lab-results', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'Observation', { patientId: req.params.id });
      labOnly(req.user);
      const body = bodyOf(req);
      const value = numberOf(body.value), unit = unitOf(body.unit), effectiveDateTime = timeOf(body.effective, 'effective');
      const order = await activeOrder(client, req.user, req.params.id, body.orderId);
      const dup = await client.query(
        `SELECT 1 FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Observation' AND c.patient_id = $1 AND c.status = 'active' AND r.json @> $2::jsonb LIMIT 1`,
        [req.params.id, JSON.stringify({ basedOn: [{ reference: 'ServiceRequest/' + order.id }] })]);
      if (dup.rowCount) throw new S.ConflictError('this order already has a result; retire it (entered in error) before entering another');
      const c = order.json.code.coding[0];
      const row = await S.create(client, req.user, { resourceType: 'Observation', id: crypto.randomUUID(), status: 'final',
        category: [{ coding: [{ system: CAT, code: 'laboratory', display: 'Laboratory' }] }],
        code: { coding: [{ system: c.system, code: c.code, display: c.display }] },
        subject: { reference: 'Patient/' + req.params.id }, basedOn: [{ reference: 'ServiceRequest/' + order.id }],
        effectiveDateTime, valueQuantity: { value, unit, system: UCUM, code: unit } });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/lab-results/:obsId/entered-in-error', withClient(async (client, req, res) => {
      const { id, obsId } = req.params;
      await authorize(client, req.user, 'mark_error', 'Observation', { id: obsId, patientId: id });
      labOnly(req.user);
      const row = await S.get(client, req.user, 'Observation', obsId);
      if (row.patient_id !== id || !(row.json.category || []).some((c) => (c.coding || []).some((k) => k.system === CAT && k.code === 'laboratory'))) {
        throw new S.NotFoundError('this patient has no such lab result');
      }
      const done = await S.markEnteredInError(client, req.user, 'Observation', obsId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: done.id, version: done.version });
    }));
  };
}

module.exports = { labResultRoutes };
