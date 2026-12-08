'use strict';
// S4.05a (E4.5): laboratory test search and lab orders (ServiceRequest). PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/terminology/lab-tests?q=                         LOINC concepts (vital-sign codes left out); a loaded LOINC release replaces the demo subset
//   GET  /api/patients/:id/lab-orders                          current lab orders (not entered in error), newest first
//   POST /api/patients/:id/lab-orders                          { code }  a code the search knows; the server writes display, status, intent, category
//   POST /api/patients/:id/lab-orders/:orderId/status          { status: 'revoked', expectedVersion }  cancel an active order
//   POST /api/patients/:id/lab-orders/:orderId/entered-in-error { expectedVersion }
// Only a doctor orders (S2.02a matrix); nurse and viewer read, lab reads (to see what to report), admin is refused. An order is completed by the
// acknowledgement of its result (S4.05c), not here. expectedVersion is required on every change.
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');
const { catalog } = require('./catalog');

const LOINC = 'http://loinc.org', CAT = 'http://terminology.hl7.org/CodeSystem/observation-category';
const VITAL_CODES = new Set(['85354-9', '8480-6', '8462-4', '8867-4', '8310-5']);   // the vital signs of S4.04b are not lab tests
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const LAB = JSON.stringify({ category: [{ coding: [{ system: CAT, code: 'laboratory' }] }] });

const order = (row) => {
  const r = row.json, c = (r.code && r.code.coding && r.code.coding[0]) || {};
  return { id: r.id, version: row.version, code: c.code || null, display: c.display || null, status: r.status || null, authored: r.authoredOn || null };
};
const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};

// Permission first, then the record, which must be a lab order of the patient in the address.
async function orderOf(client, user, action, req) {
  const { id, orderId } = req.params;
  await authorize(client, user, action, 'ServiceRequest', { id: orderId, patientId: id });
  const row = await S.get(client, user, 'ServiceRequest', orderId);
  const isLab = row.patient_id === id && (row.json.category || []).some((c) => (c.coding || []).some((k) => k.code === 'laboratory'));
  if (!isLab) throw new S.NotFoundError('this patient has no such lab order');
  return row;
}

function labOrderRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/terminology/lab-tests', async (req, res) => {
      const q = req.query.q;
      if (typeof q !== 'string' || !q.trim() || q.length > 100) throw new S.ValidationError('q must be 1 to 100 characters');
      await authorize(pool, req.user, 'read', 'ServiceRequest');
      const found = (await (await catalog(pool, LOINC)).search(q, { limit: 40 })).filter((c) => !VITAL_CODES.has(c.code)).slice(0, 20);
      res.json({ concepts: found.map((c) => ({ code: c.code, display: c.display, status: c.status })) });
    });

    api.get('/patients/:id/lab-orders', async (req, res) => {
      await authorize(pool, req.user, 'read', 'ServiceRequest', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'ServiceRequest' AND c.patient_id = $1 AND c.status = 'active' AND r.json @> $2::jsonb
         ORDER BY r.json->>'authoredOn' DESC NULLS LAST, r.id`, [patient.id, LAB]);
      res.json({ orders: r.rows.map(order) });
    });

    api.post('/patients/:id/lab-orders', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'ServiceRequest', { patientId: req.params.id });
      const { code } = bodyOf(req);
      const concept = typeof code === 'string' && code.length <= 20 && !VITAL_CODES.has(code) ? await (await catalog(client, LOINC)).lookup(code) : null;
      if (!concept) throw new S.ValidationError('choose a LOINC lab test from the search');
      const row = await S.create(client, req.user, { resourceType: 'ServiceRequest', id: crypto.randomUUID(), status: 'active', intent: 'order',
        category: [{ coding: [{ system: CAT, code: 'laboratory', display: 'Laboratory' }] }],
        code: { coding: [{ system: LOINC, code: concept.code, display: concept.display }] },
        subject: { reference: 'Patient/' + req.params.id }, authoredOn: new Date().toISOString() });
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/lab-orders/:orderId/status', withClient(async (client, req, res) => {
      const cur = await orderOf(client, req.user, 'amend', req);
      const body = bodyOf(req), expectedVersion = versionOf(body);
      if (body.status !== 'revoked') throw new S.ValidationError('status must be: revoked (an order is completed by acknowledging its result)');
      if (cur.json.status !== 'active') throw new S.ConflictError(`this order is ${cur.json.status}; only an active order can be cancelled`);
      const row = await S.amend(client, req.user, { ...cur.json, status: 'revoked' }, { expectedVersion });
      res.json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/lab-orders/:orderId/entered-in-error', withClient(async (client, req, res) => {
      await orderOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'ServiceRequest', req.params.orderId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { labOrderRoutes, VITAL_CODES, LOINC };
