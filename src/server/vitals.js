'use strict';
// S4.04b (E4.4): vital signs (Observation, category vital-signs). PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/patients/:id/vitals                          current vitals (not entered in error), newest first
//   POST /api/patients/:id/vitals                          { kind: 'bp'|'hr'|'temp', systolic+diastolic | value, unit?, effective?, encounterId? }
//   POST /api/patients/:id/vitals/:obsId/entered-in-error  { expectedVersion }
// The server writes the LOINC code and display, the UCUM unit, the category and status `final`; the caller sends numbers only.
// bp = panel 85354-9 with components 8480-6 and 8462-4 (mm[Hg], no top-level value, as the S1.05 fixtures); hr = 8867-4 (/min);
// temp = 8310-5 (Cel, or [degF] if the caller says so). A number outside the sane range, or a unit other than the kind's, is refused (400).
// The permission matrix works on types, so the lab role could read and write any Observation; this module refuses lab (403, audited as
// an Observation request) because vital signs are not lab results. Doctor and nurse write; viewer reads.
const crypto = require('node:crypto');
const { authorize, ForbiddenError } = require('../auth/guard');
const S = require('../store/resources');
const { timeOf } = require('./encounters');

const LOINC = 'http://loinc.org', UCUM = 'http://unitsofmeasure.org', CAT = 'http://terminology.hl7.org/CodeSystem/observation-category';
const CODES = {
  panel: ['85354-9', 'Blood pressure panel with all children optional'], sys: ['8480-6', 'Systolic blood pressure'], dia: ['8462-4', 'Diastolic blood pressure'],
  hr: ['8867-4', 'Heart rate'], temp: ['8310-5', 'Body temperature'],
};
const RANGE = { sys: [50, 300], dia: [20, 200], hr: [20, 300], 'temp:Cel': [25, 45], 'temp:[degF]': [77, 113] };
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const cc = (key) => ({ coding: [{ system: LOINC, code: CODES[key][0], display: CODES[key][1] }] });
const quantity = (value, unit) => ({ value, unit, system: UCUM, code: unit });

const versionOf = (body) => {
  if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
  return body.expectedVersion;
};

function number(v, key, range, unitName) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new S.ValidationError(`${key} must be a number`);
  if (v < range[0] || v > range[1]) throw new S.ValidationError(`${key} ${v} is outside ${range[0]} to ${range[1]} ${unitName}`);
  return v;
}
function unitIs(given, want, key) {
  if (given !== undefined && given !== want) throw new S.ValidationError(`${key} unit must be ${want}`);
}

// Build the part of the Observation that depends on the kind; every number and unit is judged here.
function measurement(body) {
  const { kind } = body;
  if (kind === 'bp') {
    const sys = number(body.systolic, 'systolic', RANGE.sys, 'mm[Hg]'), dia = number(body.diastolic, 'diastolic', RANGE.dia, 'mm[Hg]');
    if (dia >= sys) throw new S.ValidationError('diastolic must be lower than systolic');
    unitIs(body.unit, 'mm[Hg]', 'blood pressure');
    return { code: cc('panel'), component: [{ code: cc('sys'), valueQuantity: quantity(sys, 'mm[Hg]') }, { code: cc('dia'), valueQuantity: quantity(dia, 'mm[Hg]') }] };
  }
  if (kind === 'hr') {
    unitIs(body.unit, '/min', 'heart rate');
    return { code: cc('hr'), valueQuantity: quantity(number(body.value, 'value', RANGE.hr, '/min'), '/min') };
  }
  if (kind === 'temp') {
    const unit = body.unit === undefined ? 'Cel' : body.unit;
    if (unit !== 'Cel' && unit !== '[degF]') throw new S.ValidationError('temperature unit must be Cel or [degF]');
    return { code: cc('temp'), valueQuantity: quantity(number(body.value, 'value', RANGE['temp:' + unit], unit), unit) };
  }
  throw new S.ValidationError('kind must be one of: bp, hr, temp');
}

const vital = (row) => {
  const r = row.json, c = (r.code && r.code.coding && r.code.coding[0]) || {};
  const one = (code, display, q) => ({ code, display, value: q ? q.value : null, unit: q ? q.code || q.unit || null : null });
  const values = Array.isArray(r.component)
    ? r.component.map((x) => { const k = (x.code && x.code.coding && x.code.coding[0]) || {}; return one(k.code || null, k.display || null, x.valueQuantity); })
    : [one(c.code || null, c.display || null, r.valueQuantity)];
  const enc = r.encounter && typeof r.encounter.reference === 'string' ? r.encounter.reference.replace(/^Encounter\//, '') : null;
  return { id: r.id, version: row.version, code: c.code || null, display: c.display || null, effective: r.effectiveDateTime || null, encounterId: enc, values };
};

const VITAL = JSON.stringify({ category: [{ coding: [{ system: CAT, code: 'vital-signs' }] }] });

function noLab(user) { if (user && user.role === 'lab') throw new ForbiddenError('vital signs are not open to the lab role'); }

// The record must be a vital sign of the patient in the address (a lab result is not found through this module).
async function vitalOf(client, user, action, req) {
  const { id, obsId } = req.params;
  await authorize(client, user, action, 'Observation', { id: obsId, patientId: id });
  noLab(user);
  const row = await S.get(client, user, 'Observation', obsId);
  const isVital = row.patient_id === id && (row.json.category || []).some((c) => (c.coding || []).some((k) => k.system === CAT && k.code === 'vital-signs'));
  if (!isVital) throw new S.NotFoundError('this patient has no such vital sign');
  return row;
}

// An optional link: the encounter must exist, be the same patient's and not be entered in error.
async function encounterRef(client, user, patientId, encounterId) {
  if (encounterId === undefined || encounterId === null) return null;
  const bad = new S.ValidationError('encounterId must be an encounter of this patient');
  if (typeof encounterId !== 'string' || !encounterId) throw bad;
  let row;
  try { row = await S.get(client, user, 'Encounter', encounterId); } catch (e) { if (e instanceof S.NotFoundError) throw bad; throw e; }
  if (row.patient_id !== patientId || row.status !== 'active') throw bad;
  return { reference: 'Encounter/' + encounterId };
}

function vitalRoutes(pool) {
  const withClient = (work) => async (req, res) => {
    const client = await pool.connect();
    try { await work(client, req, res); } finally { client.release(); }
  };
  return (api) => {
    api.get('/patients/:id/vitals', async (req, res) => {
      await authorize(pool, req.user, 'read', 'Observation', { patientId: req.params.id });
      noLab(req.user);
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'Observation' AND c.patient_id = $1 AND c.status = 'active' AND r.json @> $2::jsonb
         ORDER BY r.json->>'effectiveDateTime' DESC NULLS LAST, r.id`, [patient.id, VITAL]);
      res.json({ vitals: r.rows.map(vital) });
    });

    api.post('/patients/:id/vitals', withClient(async (client, req, res) => {
      await authorize(client, req.user, 'create', 'Observation', { patientId: req.params.id });
      noLab(req.user);
      const body = bodyOf(req), m = measurement(body);
      const effectiveDateTime = timeOf(body.effective, 'effective');
      const encounter = await encounterRef(client, req.user, req.params.id, body.encounterId);
      const rec = { resourceType: 'Observation', id: crypto.randomUUID(), status: 'final', category: [{ coding: [{ system: CAT, code: 'vital-signs', display: 'Vital Signs' }] }],
        ...m, subject: { reference: 'Patient/' + req.params.id }, effectiveDateTime };
      if (encounter) rec.encounter = encounter;
      const row = await S.create(client, req.user, rec);
      res.status(201).json({ id: row.id, version: row.version });
    }));

    api.post('/patients/:id/vitals/:obsId/entered-in-error', withClient(async (client, req, res) => {
      await vitalOf(client, req.user, 'mark_error', req);
      const row = await S.markEnteredInError(client, req.user, 'Observation', req.params.obsId, { expectedVersion: versionOf(bodyOf(req)) });
      res.json({ id: row.id, version: row.version });
    }));
  };
}

module.exports = { vitalRoutes, encounterRef, RANGE };
