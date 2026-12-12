'use strict';
// S4.07d (E4.7): the Needs coding queue, read only. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/coding/queue            (coding.queue.read: doctor, nurse)
//   GET  /api/coding/queue/search?type=&id=&path=&resourceVersion=&q=[&system=]   (coding.review: doctor) S4.07i2a: codes the element may take (the systems the coding rules allow for it, never the caller's choice)
//   POST /api/coding/queue/apply      { type, id, path, resourceVersion, expectedVersion }   (coding.review: doctor) writes an approved or edited code into the resource (S4.07f)
//   POST /api/coding/queue/decision   { action: propose|approve|edit|reject, type, id, path, resourceVersion, expectedVersion, system?, code? }   (coding.review: doctor)
//   GET  /api/coding/pathway-steps    (coding.queue.read) S12.10d4: pathway steps that were saved without a terminology code. Read only: the code belongs
//        in the Marketplace pathway, not in one patient's answers, so there is no decide or apply. No patient data. A step is listed when its most
//        recently saved answer has no code; a step never filled in is not known here.
// A coded element that has text and no code is never guessed (PLAN section 3); it is listed here. The queue is found from the current
// version of each resource (not entered in error) with validateResourceCodings(...).unmapped, so a coded element is never listed and an
// element that gets a code leaves the queue by itself. Each item: patientId, type, id, version, path, text, key, state.
// `text` is the clinician's own words, returned as text (JSON); a screen must set it as text. The queue shows clinical text, so the admin,
// who has no clinical access, is refused (S4.07b option C). S4.07e2: each item carries the current decision of that element for the resource version
// shown (`state` is proposed when there is none; `decision` is null or { version, state, system, code, display, terminology, decidedBy, decidedAt }),
// so a screen sends `decision.version` (0 if none) as expectedVersion. The decision store is src/store/coding-review.js. The reviewer is the
// signed-in user, never taken from the caller. The resource itself is not changed by a decision (S4.07f applies it).
// At most 500 items per call; `truncated` says there were more.
const { authorizeCoding } = require('../auth/guard');
const { validateResourceCodings, isForbidden } = require('../store/coding');
const CR = require('../store/coding-review');
const { ValidationError, NotFoundError, ConflictError } = require('../store/resources');
const { catalog } = require('./catalog');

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
  return withDecisions(db, items);
}

// Adds the current decision of each element (for the resource version shown) to the items.
async function withDecisions(db, items) {
  if (!items.length) return items;
  const r = await db.query(
    `SELECT DISTINCT ON (resource_type, resource_id, path, resource_version) resource_type, resource_id, path, resource_version, version, state, system, code, display, terminology, decided_by, decided_at
       FROM emr.coding_review WHERE (resource_type, resource_id) IN (SELECT * FROM unnest($1::text[], $2::text[]))
      ORDER BY resource_type, resource_id, path, resource_version, version DESC`, [items.map((i) => i.type), items.map((i) => i.id)]);
  const by = new Map(r.rows.map((d) => [`${d.resource_type}/${d.resource_id}#${d.path}@${d.resource_version}`, d]));
  return items.map((i) => {
    const d = by.get(`${i.key}@${i.version}`);
    return d ? { ...i, state: d.state, decision: { version: d.version, state: d.state, system: d.system, code: d.code, display: d.display, terminology: d.terminology, decidedBy: d.decided_by, decidedAt: d.decided_at } } : { ...i, decision: null };
  });
}

const SYSTEMS = { 'http://snomed.info/sct': 'SNOMED CT', 'http://loinc.org': 'LOINC', 'http://www.nlm.nih.gov/research/umls/rxnorm': 'RxNorm' };
const SEARCH_LIMIT = 10;   // per system

// S4.07i2a: the element must be in the queue now, at the resource version the screen saw (same rules as a decision).
async function searchCodes(db, q) {
  const str = (v, name, max) => { if (typeof v !== 'string' || !v || v.length > max || /[\u0000-\u001f\u007f]/.test(v)) throw new ValidationError(`${name} is required`); return v; };
  const type = str(q.type, 'type', 40), id = str(q.id, 'id', 64), path = str(q.path, 'path', 200), text = str(q.q, 'q', 100);
  if (!/^[A-Za-z]+$/.test(type) || !/^[A-Za-z][A-Za-z0-9.[\]]*$/.test(path)) throw new ValidationError('type or path is not valid');
  const rv = Number(q.resourceVersion);
  if (!Number.isSafeInteger(rv) || rv < 1) throw new ValidationError('resourceVersion is required (the resource version you saw)');
  if (q.system !== undefined && typeof q.system !== 'string') throw new ValidationError('system must be text');
  const r = await db.query(
    `SELECT c.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
      WHERE c.type = $1 AND c.id = $2 AND c.status = 'active'`, [type, id]);
  if (!r.rows.length) throw new NotFoundError(`${type}/${id} not found`);
  if (r.rows[0].version !== rv) throw new ConflictError(`${type}/${id} is at version ${r.rows[0].version}, not ${rv}; read the queue again`);
  const resource = r.rows[0].json;
  if (!validateResourceCodings(resource).unmapped.includes(path)) throw new NotFoundError(`${type}/${id} has no element ${path} waiting for a code`);
  const allowed = CR.allowedSystems(resource, path);
  let use = allowed;
  if (q.system !== undefined) {
    if (isForbidden(q.system)) throw new ValidationError('ICD is never entered or stored (E-06)');
    if (!allowed.includes(q.system)) throw new ValidationError(`system ${q.system} is not allowed for ${path}`);
    use = [q.system];
  }
  const results = [];
  for (const system of use) {
    for (const c of await (await catalog(db, system)).search(text, { limit: SEARCH_LIMIT })) results.push({ system, systemName: SYSTEMS[system] || system, code: c.code, display: c.display, status: c.status });
  }
  return { systems: allowed.map((u) => ({ system: u, name: SYSTEMS[u] || u })), results };
}

async function uncodedSteps(db) {
  const r = await db.query(
    `SELECT * FROM (
       SELECT DISTINCT ON (r.json->>'questionnaire' COLLATE "C", i->>'linkId' COLLATE "C")
              r.json->>'questionnaire' AS questionnaire, i->>'linkId' AS link, i->>'text' AS text,
              jsonb_path_exists(i, '$.extension[*] ? (@.url == "urn:vibe-rounds:pathway-step-code")') AS coded
         FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         CROSS JOIN LATERAL jsonb_array_elements(r.json->'item') AS i
        WHERE c.type = 'QuestionnaireResponse' AND c.status = 'active' AND starts_with(r.json->>'questionnaire', 'Questionnaire/pathway-')
        ORDER BY r.json->>'questionnaire' COLLATE "C", i->>'linkId' COLLATE "C", r.recorded_at DESC
     ) latest WHERE NOT coded`);
  return r.rows.map((x) => ({ pathway: x.questionnaire.slice('Questionnaire/pathway-'.length), step: x.link.slice('step.'.length), text: x.text }));
}

const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

function codingQueueRoutes(pool, { limit = LIMIT } = {}) {
  return (api) => {
    api.get('/coding/queue', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.queue.read');
      const items = await findQueue(pool);
      res.json({ items: items.slice(0, limit), total: items.length, truncated: items.length > limit });
    });

    api.get('/coding/pathway-steps', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.queue.read');
      const items = await uncodedSteps(pool);
      res.json({ items: items.slice(0, limit), total: items.length, truncated: items.length > limit });
    });

    api.get('/coding/queue/search', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.review');
      res.json(await searchCodes(pool, req.query || {}));
    });

    api.post('/coding/queue/decision', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.review');
      const body = bodyOf(req);
      if ('decidedBy' in body || 'reviewer' in body) throw new ValidationError('the reviewer is the signed-in user; do not send a name');
      res.json({ decision: await CR.decide(pool, { ...body, decidedBy: req.user.username }) });
    });

    api.post('/coding/queue/apply', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.review');
      res.json(await CR.apply(pool, req.user, bodyOf(req)));
    });
  };
}

module.exports = { codingQueueRoutes, findQueue, textAt, LIMIT };
