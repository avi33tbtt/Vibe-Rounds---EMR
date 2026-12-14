'use strict';
// S8.12c2 (E7.1): holds a checked FHIR Bundle as staged items (emr.import_batch and emr.import_item, migration 0009). PROTOTYPE. Synthetic data only. Not for clinical use.
//   stage(client, { bundle, stagedBy }) -> { batchId, entryCount, checksum, sourcePatientId, unmapped }
//     runs checkBundle first (src/import/check-bundle.js); a bad Bundle throws ValidationError with every reason (problems) and stores nothing.
//     Batch and items go in one transaction. No record is created: emr.resource, emr.current and the outbox are never touched.
//   accept(client, user, { batchId, entry }) -> { type, id, provenanceId }   S8.12d1: writes one staged item into the chart under a NEW EMR id
//   reject(client, user, { batchId, entry }) -> { type, id }                  the item is decided as rejected; nothing is written
//     Ids are made from the batch and the item (sha256), so they are the same on a retry and a half-finished accept cannot write twice. meta is reduced to its tags (the
//     store stamps versions). Every reference to another item of the batch is rewritten to its new id; a reference to anything else is left as it is.
//     The Patient item goes first (it becomes a NEW EMR patient; nothing is merged into an existing one). An item that refers to a staged or rejected item
//     is refused until that item is accepted. Each accepted item gets ONE Provenance (target: the new patient then the record; agent: the doctor; entity: the batch
//     and entry it came from). The record, its Provenance and the item's decision are written together (a Patient is created first, then its Provenance
//     and the decision together). The store checks (permission create, validation, coding rules, patient exists) run as for any new record.
//   acceptAll(client, user, { batchId }, acceptOne = accept) -> { accepted: n, failed: [{ entry, type, id, error }], remaining: n }   S21.05a: accepts every still-staged item, the Patient first, then the rest
//     in passes (an item that refers to one not yet accepted is tried again after it). Each item is its own accept(), so a failure leaves only that item staged; nothing is rolled back and a retry
//     goes on where it stopped. An item that fails for another reason (validation, permission) is listed with its reason, never skipped silently.
//   batches(client, { limit }) -> [{ id, sourcePatientId, entryCount, checksum, stagedBy, stagedAt, staged, accepted, rejected }] newest first (default 50, at most 200)
//   items(client, batchId) -> [{ entry, type, id, state, resource, decidedBy, decidedAt }] by entry; null when there is no such batch
// No permission check here (the route will use a guard, S8.12c3). Call on a connection that is not already inside a transaction.
const crypto = require('node:crypto');
const { checkBundle } = require('../import/check-bundle');
const S = require('./resources');
const { ValidationError, ConflictError, NotFoundError } = S;

async function stage(client, { bundle, stagedBy } = {}) {
  if (typeof stagedBy !== 'string' || !stagedBy.trim()) throw new ValidationError('stagedBy must be the name of the person staging');
  const r = checkBundle(bundle);
  if (!r.ok) {
    const msgs = r.problems.map((p) => (p.resource ? `${p.resource}: ` : '') + p.message);
    throw new ValidationError(`the Bundle was refused: ${msgs.length} problem(s)`, msgs);
  }
  const checksum = crypto.createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
  const source = bundle.entry.find((e) => e.resource.resourceType === 'Patient').resource.id;
  try {
    await client.query('BEGIN');
    const b = await client.query(
      'INSERT INTO emr.import_batch (source_patient_id, entry_count, checksum, staged_by) VALUES ($1, $2, $3, $4) RETURNING id',
      [source, bundle.entry.length, checksum, stagedBy]);
    const batchId = String(b.rows[0].id);
    for (const x of r.resources) {
      await client.query(
        'INSERT INTO emr.import_item (batch_id, entry, resource_type, resource_id, resource) VALUES ($1, $2, $3, $4, $5)',
        [batchId, x.entry, x.type, x.id, JSON.stringify(bundle.entry[x.entry].resource)]);
    }
    await client.query('COMMIT');
    return { batchId, entryCount: bundle.entry.length, checksum, sourcePatientId: source, unmapped: r.unmapped };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

async function items(client, batchId) {
  const b = await client.query('SELECT 1 FROM emr.import_batch WHERE id = $1', [batchId]);
  if (!b.rows.length) return null;
  const r = await client.query('SELECT entry, resource_type, resource_id, state, resource, decided_by, decided_at FROM emr.import_item WHERE batch_id = $1 ORDER BY entry', [batchId]);
  return r.rows.map((x) => ({ entry: x.entry, type: x.resource_type, id: x.resource_id, state: x.state, resource: x.resource, decidedBy: x.decided_by, decidedAt: x.decided_at }));
}

const newId = (batchId, type, id, tag = '') => 'imp-' + crypto.createHash('sha256').update(`${batchId}/${type}/${id}/${tag}`).digest('hex').slice(0, 32);
const REF = /^([A-Za-z]+)\/([A-Za-z0-9.-]{1,64})$/;

// Deep copy with every `reference` that names an item of the batch pointing at its new id. `seen` collects the items referred to.
function rewrite(v, batchId, known, seen) {
  if (Array.isArray(v)) return v.map((x) => rewrite(x, batchId, known, seen));
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    const m = k === 'reference' && typeof x === 'string' ? REF.exec(x) : null;
    if (m && known.has(x)) { seen.add(x); out[k] = `${m[1]}/${newId(batchId, m[1], m[2])}`; } else out[k] = rewrite(x, batchId, known, seen);
  }
  return out;
}

async function load(client, batchId, entry) {
  const r = await client.query('SELECT entry, resource_type, resource_id, state, resource FROM emr.import_item WHERE batch_id = $1 AND entry = $2', [batchId, entry]);
  if (!r.rows.length) throw new NotFoundError(`no staged item ${entry} in batch ${batchId}`);
  return r.rows[0];
}
const decide = async (client, user, batchId, entry, state) => {
  const r = await client.query(
    "UPDATE emr.import_item SET state = $3, decided_by = $4, decided_at = now() WHERE batch_id = $1 AND entry = $2 AND state = 'staged'", [batchId, entry, state, user.username]);
  if (r.rowCount !== 1) throw new ConflictError(`item ${entry} of batch ${batchId} was already decided`);
};

async function reject(client, user, { batchId, entry } = {}) {
  const it = await load(client, batchId, entry);
  if (it.state !== 'staged') throw new ConflictError(`${it.resource_type}/${it.resource_id} was already ${it.state}`);
  await decide(client, user, batchId, entry, 'rejected');
  return { type: it.resource_type, id: it.resource_id };
}

async function accept(client, user, { batchId, entry } = {}) {
  const it = await load(client, batchId, entry);
  if (it.state !== 'staged') throw new ConflictError(`${it.resource_type}/${it.resource_id} was already ${it.state}`);
  const all = (await client.query('SELECT resource_type, resource_id, state FROM emr.import_item WHERE batch_id = $1', [batchId])).rows;
  const state = new Map(all.map((x) => [`${x.resource_type}/${x.resource_id}`, x.state]));
  const self = `${it.resource_type}/${it.resource_id}`, seen = new Set();
  const resource = rewrite(it.resource, batchId, state, seen);
  seen.delete(self);
  for (const ref of seen) if (state.get(ref) !== 'accepted') throw new ConflictError(`${self} refers to ${ref}, which is ${state.get(ref) === 'rejected' ? 'rejected' : 'not accepted yet'}: accept ${ref} first`);
  const id = newId(batchId, it.resource_type, it.resource_id);
  const tag = resource.meta && resource.meta.tag;          // keep tags (for example synthetic); the store stamps the version itself
  if (tag) resource.meta = { tag }; else delete resource.meta;
  resource.id = id;
  const pid = it.resource_type === 'Patient' ? id : S.patientIdOf(resource);
  const provenance = { resourceType: 'Provenance', id: newId(batchId, it.resource_type, it.resource_id, 'provenance'), recorded: new Date().toISOString(),
    target: it.resource_type === 'Patient' ? [{ reference: 'Patient/' + id }] : [{ reference: 'Patient/' + pid }, { reference: `${it.resource_type}/${id}` }],
    agent: [{ who: { display: user.username } }],
    entity: [{ role: 'source', what: { display: `import batch ${batchId}, entry ${entry}: ${self}` } }] };
  const mark = (c) => decide(c, user, batchId, entry, 'accepted');
  if (it.resource_type === 'Patient') {
    const there = await client.query("SELECT 1 FROM emr.current WHERE type = 'Patient' AND id = $1", [id]);
    if (!there.rows.length) await S.create(client, user, resource);          // a Patient is created on its own; a retry finds it and goes on
    await S.createAll(client, user, [provenance], { also: mark });
  } else {
    await S.createAll(client, user, [resource, provenance], { also: mark });
  }
  return { type: it.resource_type, id, provenanceId: provenance.id };
}

async function acceptAll(client, user, { batchId } = {}, acceptOne = accept) {
  const r = await client.query('SELECT entry, resource_type, resource_id FROM emr.import_item WHERE batch_id = $1 AND state = $2 ORDER BY (resource_type = $3) DESC, entry', [batchId, 'staged', 'Patient']);
  const NEEDS_FIRST = /accept .* first/, why = new Map();      // entry -> why its last try failed (removed when it is accepted)
  let todo = r.rows, accepted = 0;
  for (let pass = 0; pass < 8 && todo.length; pass++) {
    const waiting = [];
    for (const it of todo) {
      try { await acceptOne(client, user, { batchId, entry: it.entry }); accepted++; why.delete(it.entry); }
      catch (e) { why.set(it.entry, e.message); if (e instanceof ConflictError && NEEDS_FIRST.test(e.message)) waiting.push(it); }
    }
    if (waiting.length === todo.length) break;                  // no progress: what is left cannot be accepted now
    todo = waiting;
  }
  const failed = r.rows.filter((it) => why.has(it.entry)).map((it) => ({ entry: it.entry, type: it.resource_type, id: it.resource_id, error: why.get(it.entry) }));
  return { accepted, failed, remaining: failed.length };
}

async function batches(client, { limit = 50 } = {}) {
  const n = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  const r = await client.query(
    `SELECT b.id, b.source_patient_id, b.entry_count, b.checksum, b.staged_by, b.staged_at,
            count(*) FILTER (WHERE i.state = 'staged') AS staged, count(*) FILTER (WHERE i.state = 'accepted') AS accepted, count(*) FILTER (WHERE i.state = 'rejected') AS rejected
       FROM emr.import_batch b LEFT JOIN emr.import_item i ON i.batch_id = b.id GROUP BY b.id ORDER BY b.id DESC LIMIT $1`, [n]);
  return r.rows.map((x) => ({ id: String(x.id), sourcePatientId: x.source_patient_id, entryCount: x.entry_count, checksum: x.checksum, stagedBy: x.staged_by, stagedAt: x.staged_at,
    staged: +x.staged, accepted: +x.accepted, rejected: +x.rejected }));
}

module.exports = { stage, items, batches, accept, acceptAll, reject, newId };
