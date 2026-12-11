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
