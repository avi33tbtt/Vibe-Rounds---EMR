'use strict';
// S4.07d (E4.7): the Needs coding queue, read only. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET /api/coding/queue      (coding.queue.read: doctor, nurse)
// A coded element that has text and no code is never guessed (PLAN section 3); it is listed here. The queue is found from the current
// version of each resource (not entered in error) with validateResourceCodings(...).unmapped, so a coded element is never listed and an
// element that gets a code leaves the queue by itself. Each item: patientId, type, id, version, path, text, key, state.
// `text` is the clinician's own words, returned as text (JSON); a screen must set it as text. The queue shows clinical text, so the admin,
// who has no clinical access, is refused (S4.07b option C). Review state is always `proposed` until decisions exist (S4.07e).
// At most 500 items per call; `truncated` says there were more.
const { authorizeCoding } = require('../auth/guard');
const { validateResourceCodings } = require('../store/coding');

const LIMIT = 500;
const STEP = /^([A-Za-z][A-Za-z0-9]*)(?:\[(\d+)\])?$/;

// Follows a path such as `reaction[0].manifestation[1]` and returns the CodeableConcept text, or null.
function textAt(resource, path) {
  let v = resource;
  for (const part of path.split('.')) {
    const m = STEP.exec(part);
    if (!m || !v || typeof v !== 'object' || !Object.hasOwn(v, m[1])) return null;
    v = v[m[1]];
    if (m[2] !== undefined) { if (!Array.isArray(v)) return null; v = v[Number(m[2])]; }
  }
  return v && typeof v.text === 'string' ? v.text : null;
}

async function findQueue(db) {
  const r = await db.query(
    `SELECT c.type, c.id, c.patient_id, r.version, r.json
       FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
      WHERE c.status = 'active' AND r.json::text LIKE '%"text"%'
      ORDER BY c.type COLLATE "C", c.patient_id COLLATE "C", c.id COLLATE "C"`);
  const items = [];
  for (const row of r.rows) {
    for (const path of validateResourceCodings(row.json).unmapped) {
      const text = textAt(row.json, path);
      if (text === null) continue;
      items.push({ key: `${row.type}/${row.id}#${path}`, patientId: row.patient_id, type: row.type, id: row.id, version: row.version, path, text, state: 'proposed' });
    }
  }
  return items;
}

function codingQueueRoutes(pool, { limit = LIMIT } = {}) {
  return (api) => {
    api.get('/coding/queue', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.queue.read');
      const items = await findQueue(pool);
      res.json({ items: items.slice(0, limit), total: items.length, truncated: items.length > limit });
    });
  };
}

module.exports = { codingQueueRoutes, findQueue, textAt, LIMIT };
