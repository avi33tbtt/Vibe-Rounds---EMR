'use strict';
// S8.12c2: staging store (src/store/import-staging.js, migration 0009). A good Bundle is held as staged items, a bad one stores nothing, no record is created. Needs EMR_TEST_ADMIN_URL.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeFixtureStore, skipReason } = require('./helpers/fixture-store');
const I = require('../src/store/import-staging');

const skip = skipReason() || false;
const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', 'fixtures', f), 'utf8'));
const chart = (f) => { const b = read(f); return { resourceType: 'Bundle', type: 'collection', entry: b.entry.filter((e) => !['Practitioner', 'Organization'].includes(e.resource.resourceType)) }; };
let db, c;
const counts = async () => Object.fromEntries(await Promise.all(['emr.resource', 'emr.current', 'emr.outbox', 'emr.import_batch', 'emr.import_item'].map(async (t) => [t, +(await c.query(`SELECT count(*) n FROM ${t}`)).rows[0].n])));

test.before(async () => { if (!skip) { db = await makeFixtureStore(); c = db.client; } });
test.after(async () => { if (db) await db.close(); });

test('a good Bundle is held as staged items and no record is created', { skip }, async () => {
  const before = await counts();
  const b = chart('pt-dm2htn-c.json');
  const r = await I.stage(c, { bundle: b, stagedBy: 'doc' });
  const after = await counts();
  assert.equal(after['emr.import_batch'], before['emr.import_batch'] + 1);
  assert.equal(after['emr.import_item'], before['emr.import_item'] + b.entry.length);
  for (const t of ['emr.resource', 'emr.current', 'emr.outbox']) assert.equal(after[t], before[t], t + ' unchanged');
  assert.equal(r.entryCount, b.entry.length);
  assert.match(r.checksum, /^[0-9a-f]{64}$/);
  const it = await I.items(c, r.batchId);
  assert.equal(it.length, b.entry.length);
  assert.ok(it.every((x, i) => x.entry === i && x.state === 'staged' && x.decidedBy === null));
  assert.deepStrictEqual(it[1].resource, b.entry[1].resource);
  assert.equal(await I.items(c, '999999'), null);
});

test('a bad Bundle is refused with every reason and nothing is stored', { skip }, async () => {
  const before = await counts();
  const b = chart('pt-htn-b.json');
  const i = b.entry.findIndex((e) => e.resource.resourceType === 'Condition');
  b.entry[i].resource.code = { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: 'I10' }] };
  b.entry.push({ resource: { resourceType: 'Practitioner', id: 'x', name: [{ family: 'Y' }] } });
  await assert.rejects(I.stage(c, { bundle: b, stagedBy: 'doc' }), (e) => e.name === 'ValidationError' && e.problems.length >= 2 && e.problems.some((m) => /ICD/.test(m)) && e.problems.some((m) => /Practitioner/.test(m)));
  await assert.rejects(I.stage(c, { bundle: chart('pt-htn-b.json'), stagedBy: ' ' }), { name: 'ValidationError' });
  assert.deepStrictEqual(await counts(), before);
});

test('a failure part way stores nothing (rolled back)', { skip }, async () => {
  const before = await counts();
  const b = chart('pt-fever-d.json');
  const bad = { query: async (sql, p) => (/INSERT INTO emr.import_item/.test(sql) && p[1] === 2 ? Promise.reject(new Error('disk full')) : c.query(sql, p)) };
  await assert.rejects(I.stage(bad, { bundle: b, stagedBy: 'doc' }), /disk full/);
  assert.deepStrictEqual(await counts(), before);
});

test('batches and staged resources are protected; an item can be decided once', { skip }, async () => {
  const r = await I.stage(c, { bundle: chart('pt-dm2-a.json'), stagedBy: 'doc' });
  await assert.rejects(c.query('UPDATE emr.import_batch SET staged_by = $1', ['x']), /append only/);
  await assert.rejects(c.query('DELETE FROM emr.import_item'), /never deleted/);
  await assert.rejects(c.query('TRUNCATE emr.import_item'), /append only/);
  await assert.rejects(c.query("UPDATE emr.import_item SET resource = '{}' WHERE batch_id = $1 AND entry = 0", [r.batchId]), /never changed/);
  await assert.rejects(c.query("UPDATE emr.import_item SET state = 'accepted' WHERE batch_id = $1 AND entry = 0", [r.batchId]));   // a decision needs who and when
  await c.query("UPDATE emr.import_item SET state = 'accepted', decided_by = 'doc', decided_at = now() WHERE batch_id = $1 AND entry = 0", [r.batchId]);
  await assert.rejects(c.query("UPDATE emr.import_item SET state = 'rejected', decided_by = 'doc', decided_at = now() WHERE batch_id = $1 AND entry = 0", [r.batchId]), /already decided/);
  assert.equal((await I.items(c, r.batchId))[0].state, 'accepted');
});

// ---- S8.12d1: accept and reject ----
const chartOf = chart;
const acceptAll = async (user, batchId, items) => { for (const x of items) await I.accept(c, user, { batchId, entry: x.entry }); };
const refsOf = (v, out = []) => { if (Array.isArray(v)) v.forEach((x) => refsOf(x, out)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'reference' && typeof x === 'string') out.push(x); else refsOf(x, out); } return out; };
const cur = async (type, id) => (await c.query('SELECT r.json, r.patient_id FROM emr.current k JOIN emr.resource r ON r.type = k.type AND r.id = k.id AND r.version = k.version WHERE k.type = $1 AND k.id = $2', [type, id])).rows[0];

test('accept: a later item is refused until the Patient is accepted, then everything is written under new ids with Provenance', { skip }, async () => {
  const b = chartOf('pt-dm2htn-c.json');
  const staged = await I.stage(c, { bundle: b, stagedBy: 'doc' });
  const items = await I.items(c, staged.batchId);
  const pat = items.find((x) => x.type === 'Patient'), other = items.find((x) => x.type !== 'Patient');
  const before = await counts();
  await assert.rejects(I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: other.entry }), (e) => e.name === 'ConflictError' && /accept Patient\/.* first/.test(e.message));
  assert.deepStrictEqual(await counts(), before);
  await assert.rejects(I.accept(c, db.users.viewer, { batchId: staged.batchId, entry: pat.entry }), { name: 'ForbiddenError' });   // the store's own create permission still applies (the route will be doctor only, S8.12d2)
  const p = await I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: pat.entry });
  assert.ok(p.id.startsWith('imp-') && p.id !== pat.id);
  assert.equal((await cur('Patient', pat.id)).json.meta.versionId, '1');   // the fixture's own patient of that id is untouched
  assert.equal(+(await c.query("SELECT count(*) n FROM emr.resource WHERE type = 'Patient' AND id = $1", [pat.id])).rows[0].n, 1);
  const prov = await cur('Provenance', p.provenanceId);
  assert.deepStrictEqual(prov.json.target, [{ reference: 'Patient/' + p.id }]);
  await assert.rejects(I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: pat.entry }), { name: 'ConflictError' });   // once
  await acceptAll(db.users.doctor, staged.batchId, items.filter((x) => x.type !== 'Patient'));
  const done = await I.items(c, staged.batchId);
  assert.ok(done.every((x) => x.state === 'accepted' && x.decidedBy === 'u-doctor'));
  // every item is a record under a new id of the new patient; no reference to an old id is left
  const oldIds = new Set(items.map((x) => `${x.type}/${x.id}`)), newIds = new Set();
  for (const x of items) {
    const id = I.newId(staged.batchId, x.type, x.id), row = await cur(x.type, id);
    assert.ok(row, `${x.type} written`); assert.equal(row.json.id, id); newIds.add(`${x.type}/${id}`);
    assert.equal(row.patient_id, p.id);
    assert.equal(row.json.meta.versionId, '1');
    const own = await cur('Provenance', I.newId(staged.batchId, x.type, x.id, 'provenance'));
    assert.ok(own, 'one Provenance each'); assert.ok(own.json.target.some((t) => t.reference === `${x.type}/${id}`));
    assert.match(own.json.entity[0].what.display, /import batch/);
    for (const r of refsOf(row.json)) assert.ok(!oldIds.has(r), `${x.type}: old reference ${r} left`);
  }
  const written = (await c.query("SELECT count(*) n FROM emr.current WHERE patient_id = $1", [p.id])).rows[0].n;
  assert.equal(+written, items.length * 2);
});

test('reject: nothing is written, the item cannot be accepted later, and an item that needs it is refused', { skip }, async () => {
  const staged = await I.stage(c, { bundle: chartOf('pt-dm2-a.json'), stagedBy: 'doc' });
  const items = await I.items(c, staged.batchId);
  const pat = items.find((x) => x.type === 'Patient');
  await I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: pat.entry });
  const other = items.find((x) => x.type !== 'Patient');
  const before = await counts();
  const r = await I.reject(c, db.users.doctor, { batchId: staged.batchId, entry: other.entry });
  assert.equal(r.id, other.id);
  assert.deepStrictEqual(await counts(), before);
  await assert.rejects(I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: other.entry }), { name: 'ConflictError' });
  await assert.rejects(I.reject(c, db.users.doctor, { batchId: staged.batchId, entry: other.entry }), { name: 'ConflictError' });
  await assert.rejects(I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: 9999 }), { name: 'NotFoundError' });
  // an item that refers to the rejected one is refused, in words
  const dep = items.find((x) => x !== other && x.type !== 'Patient' && refsOf(x.resource).includes(`${other.type}/${other.id}`));
  if (dep) await assert.rejects(I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: dep.entry }), /which is rejected/);
});

test('a half-finished Patient accept is finished by a retry, with no second Patient', { skip }, async () => {
  const staged = await I.stage(c, { bundle: chartOf('pt-htn-b.json'), stagedBy: 'doc' });
  const pat = (await I.items(c, staged.batchId)).find((x) => x.type === 'Patient');
  const flaky = { query: (sql, p) => (/INSERT INTO emr.resource/.test(sql) && p && p[0] === 'Provenance' ? Promise.reject(new Error('disk full')) : c.query(sql, p)) };
  await assert.rejects(I.accept(flaky, db.users.doctor, { batchId: staged.batchId, entry: pat.entry }), /disk full/);
  assert.equal((await I.items(c, staged.batchId))[pat.entry].state, 'staged');
  assert.ok(await cur('Patient', I.newId(staged.batchId, 'Patient', pat.id)), 'the Patient was written');
  await I.accept(c, db.users.doctor, { batchId: staged.batchId, entry: pat.entry });
  assert.equal((await I.items(c, staged.batchId))[pat.entry].state, 'accepted');
  assert.equal(+(await c.query("SELECT count(*) n FROM emr.resource WHERE type = 'Patient' AND id = $1", [I.newId(staged.batchId, 'Patient', pat.id)])).rows[0].n, 1);
});
