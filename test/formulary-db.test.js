'use strict';
// S4.07a: the formulary store (src/store/formulary.js, migration 0006). Needs EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const F = require('../src/store/formulary');
const { makeCatalog } = require('../src/terminology/index');
const T = require('../src/terminology/store');
const rules = require('../contracts/coding-rules.json');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const RX = rules.systems.rxnorm.uri;
const urlFor = (name) => { const u = new URL(ADMIN); u.pathname = '/' + name; return u.toString(); };
let admin, c, dbName;
const count = async () => +(await c.query('SELECT count(*) n FROM emr.formulary')).rows[0].n;

test.before(async () => {
  if (skip) return;
  const { Client } = require('pg');
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  c = new Client({ connectionString: urlFor(dbName) }); await c.connect();
  await migrate(c);
});
test.after(async () => { if (skip) return; await c.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); });

const DEMO_CODES = () => require('../src/terminology').demo().all().filter((x) => x.system === RX).map((x) => x.code);

test('a new product starts as proposed with no code, no reviewer and version 1; text is cleaned and checked', { skip }, async () => {
  const p = await F.add(c, { product: '  Metform   500\tmg  ' });
  assert.deepStrictEqual([p.version, p.state, p.code, p.display, p.terminology, p.reviewer, p.reviewedAt], [1, 'proposed', null, null, null, null, null]);
  assert.strictEqual(p.product, 'Metform 500 mg');
  assert.deepStrictEqual(await F.get(c, p.id), p);
  assert.strictEqual(await F.get(c, '999999'), null);
  const before = await count();
  for (const bad of [{}, { product: '' }, { product: '   ' }, { product: 5 }, { product: 'x'.repeat(201) }, { product: 'a\u0007b' }, { product: 'ok', state: 'approved' }, { product: 'ok', code: '6809' }, null, 'Metform'])
    await assert.rejects(F.add(c, bad), (e) => e.name === 'ValidationError', JSON.stringify(bad));
  assert.strictEqual(await count(), before, 'nothing stored by a refused add');
  assert.strictEqual((await F.add(c, { product: '<b>Glycomet</b>' })).product, '<b>Glycomet</b>', 'kept as text, never run');
});

test('approve needs a reviewer name and a code the RxNorm catalog knows; the server writes display and release', { skip }, async () => {
  const code = DEMO_CODES()[0];
  const p = await F.add(c, { product: 'Brand A' });
  const base = { action: 'approve', code, expectedVersion: 1 };
  for (const bad of [{ ...base }, { ...base, reviewer: '' }, { ...base, reviewer: ' ' }, { ...base, reviewer: 'x' }, { ...base, reviewer: 'Dr A\u0000' }, { ...base, reviewer: 5 }])
    await assert.rejects(F.review(c, p.id, bad), (e) => e.name === 'ValidationError', JSON.stringify(bad));
  for (const bad of [{ reviewer: 'Dr Rai', action: 'approve', expectedVersion: 1 }, { ...base, reviewer: 'Dr Rai', code: 'not-a-code' }, { ...base, reviewer: 'Dr Rai', code: '' }, { ...base, reviewer: 'Dr Rai', code: 12 }])
    await assert.rejects(F.review(c, p.id, bad), (e) => e.name === 'ValidationError', JSON.stringify(bad));
  await assert.rejects(F.review(c, p.id, { ...base, reviewer: 'Dr Rai', display: 'Made up' }), (e) => e.name === 'ValidationError', 'display cannot be sent');
  await assert.rejects(F.review(c, p.id, { ...base, reviewer: 'Dr Rai', code: 'http://snomed.info/sct|44054006' }), (e) => e.name === 'ValidationError', 'a SNOMED CT code is not an RxNorm code');
  assert.strictEqual((await F.get(c, p.id)).state, 'proposed', 'every refusal left the product as it was');
  const done = await F.review(c, p.id, { ...base, reviewer: '  Dr   Rai ' });
  const known = require('../src/terminology').lookup(RX, code);
  assert.deepStrictEqual([done.version, done.state, done.code, done.display, done.terminology, done.reviewer, done.product], [2, 'approved', code, known.display, known.version, 'Dr Rai', 'Brand A']);
  assert.ok(done.reviewedAt instanceof Date);
});

test('a product with no match stays without a code: reject takes a reviewer and no code', { skip }, async () => {
  const p = await F.add(c, { product: 'Local herbal syrup' });
  await assert.rejects(F.review(c, p.id, { action: 'reject', expectedVersion: 1 }), (e) => e.name === 'ValidationError', 'reviewer needed');
  await assert.rejects(F.review(c, p.id, { action: 'reject', reviewer: 'Dr Rai', code: DEMO_CODES()[0], expectedVersion: 1 }), (e) => e.name === 'ValidationError', 'a rejected product keeps no code');
  const r = await F.review(c, p.id, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 1 });
  assert.deepStrictEqual([r.state, r.code, r.display, r.terminology, r.reviewer, r.version], ['rejected', null, null, null, 'Dr Rai', 2]);
  await assert.rejects(F.review(c, p.id, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 2 }), (e) => e.name === 'ConflictError', 'rejected twice');
  await assert.rejects(F.review(c, p.id, { action: 'approve', reviewer: 'Dr Rai', code: DEMO_CODES()[0], expectedVersion: 2 }), (e) => e.name === 'ConflictError', 'a rejected product is not approved again');
  const stays = await F.add(c, { product: 'Unmatched tonic' });
  assert.strictEqual((await F.get(c, stays.id)).code, null, 'left alone it keeps no code');
});

test('edit changes an approved code to a different known code; every version stays in the table', { skip }, async () => {
  const [a, b] = DEMO_CODES();
  assert.ok(b, 'the demo subset has at least two RxNorm codes');
  const p = await F.add(c, { product: 'Brand B' });
  await assert.rejects(F.review(c, p.id, { action: 'edit', reviewer: 'Dr Rai', code: a, expectedVersion: 1 }), (e) => e.name === 'ConflictError', 'a proposed product is approved, not edited');
  await F.review(c, p.id, { action: 'approve', reviewer: 'Dr Rai', code: a, expectedVersion: 1 });
  await assert.rejects(F.review(c, p.id, { action: 'approve', reviewer: 'Dr Rai', code: b, expectedVersion: 2 }), (e) => e.name === 'ConflictError', 'approve once');
  await assert.rejects(F.review(c, p.id, { action: 'edit', reviewer: 'Dr Rai', code: a, expectedVersion: 2 }), (e) => e.name === 'ValidationError', 'same code is not an edit');
  const e1 = await F.review(c, p.id, { action: 'edit', reviewer: 'Dr Sharma', code: b, expectedVersion: 2 });
  assert.deepStrictEqual([e1.state, e1.code, e1.reviewer, e1.version], ['edited', b, 'Dr Sharma', 3]);
  const e2 = await F.review(c, p.id, { action: 'edit', reviewer: 'Dr Rai', code: a, expectedVersion: 3 });
  assert.strictEqual(e2.version, 4);
  const hist = (await c.query('SELECT version, state, code, reviewer FROM emr.formulary WHERE id = $1 ORDER BY version', [p.id])).rows;
  assert.deepStrictEqual(hist.map((h) => [h.version, h.state, h.code, h.reviewer]), [[1, 'proposed', null, null], [2, 'approved', a, 'Dr Rai'], [3, 'edited', b, 'Dr Sharma'], [4, 'edited', a, 'Dr Rai']]);
  const rj = await F.review(c, p.id, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 4 });
  assert.deepStrictEqual([rj.state, rj.code], ['rejected', null], 'an approved mapping can be withdrawn');
});

test('a stale version is refused, a missing one too; unknown id; bad action or extra field', { skip }, async () => {
  const code = DEMO_CODES()[0];
  const p = await F.add(c, { product: 'Brand C' });
  await F.review(c, p.id, { action: 'approve', reviewer: 'Dr Rai', code, expectedVersion: 1 });
  await assert.rejects(F.review(c, p.id, { action: 'reject', reviewer: 'Dr Sharma', expectedVersion: 1 }), (e) => e.name === 'ConflictError' && /read it again/.test(e.message));
  assert.strictEqual((await F.get(c, p.id)).state, 'approved', 'the stale review changed nothing');
  for (const bad of [{ action: 'reject', reviewer: 'Dr Rai' }, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: '2' }, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 0 }, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 1.5 }, { action: 'delete', reviewer: 'Dr Rai', expectedVersion: 2 }, { reviewer: 'Dr Rai', expectedVersion: 2 }, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 2, state: 'approved' }])
    await assert.rejects(F.review(c, p.id, bad), (e) => e.name === 'ValidationError', JSON.stringify(bad));
  await assert.rejects(F.review(c, '424242', { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 1 }), (e) => e.name === 'NotFoundError');
  for (const id of ['abc', '0', '-1', '1.5', '', null, '1; DROP TABLE emr.formulary']) await assert.rejects(F.review(c, id, { action: 'reject', reviewer: 'Dr Rai', expectedVersion: 1 }), (e) => e.name === 'ValidationError', String(id));
  // two reviewers at once on the same version: one wins, the other is told
  const q = await F.add(c, { product: 'Brand D' });
  const { Client } = require('pg');
  const c2 = new Client({ connectionString: urlFor(dbName) }); await c2.connect();
  try {
    const r = await Promise.allSettled([F.review(c, q.id, { action: 'approve', reviewer: 'Dr A1', code, expectedVersion: 1 }), F.review(c2, q.id, { action: 'reject', reviewer: 'Dr B2', expectedVersion: 1 })]);
    assert.strictEqual(r.filter((x) => x.status === 'fulfilled').length, 1);
    assert.strictEqual(r.find((x) => x.status === 'rejected').reason.name, 'ConflictError');
    assert.strictEqual((await F.get(c, q.id)).version, 2);
  } finally { await c2.end(); }
});

test('list gives the current version of each product, can filter by state, in product order', { skip }, async () => {
  const code = DEMO_CODES()[0];
  const all = await F.list(c);
  assert.strictEqual(new Set(all.map((x) => x.id)).size, all.length, 'one row per product');
  const names = all.map((x) => x.product);
  assert.deepStrictEqual(names, [...names].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)), 'by product');
  const p = all.find((x) => x.product === 'Brand A');
  assert.strictEqual(p.state, 'approved', 'the newest version, not the first');
  for (const s of F.STATES) assert.ok((await F.list(c, { state: s })).every((x) => x.state === s));
  assert.strictEqual((await F.list(c, { state: 'proposed' })).some((x) => x.product === 'Brand A'), false, 'an approved product is no longer in the proposed list');
  assert.ok((await F.list(c, { state: 'proposed' })).some((x) => x.product === 'Unmatched tonic'));
  await assert.rejects(F.list(c, { state: 'done' }), (e) => e.name === 'ValidationError');
  assert.ok(code);
});

test('a code is checked against a loaded RxNorm release when there is one, not the demo subset', { skip }, async () => {
  const demoCode = DEMO_CODES()[0];
  const cat = makeCatalog([{ system: RX, code: '990001', display: 'Synthetic ingredient', version: 'rxnorm-01012099', status: 'verified' }]);
  await T.saveRelease(c, cat);
  const p = await F.add(c, { product: 'Brand E' });
  await assert.rejects(F.review(c, p.id, { action: 'approve', reviewer: 'Dr Rai', code: demoCode, expectedVersion: 1 }), (e) => e.name === 'ValidationError', 'the demo code is not in the loaded release');
  const ok = await F.review(c, p.id, { action: 'approve', reviewer: 'Dr Rai', code: '990001', expectedVersion: 1 });
  assert.deepStrictEqual([ok.code, ok.display, ok.terminology], ['990001', 'Synthetic ingredient', 'rxnorm-01012099']);
});

test('the table is append only and refuses rows that break the review rules, even by raw SQL', { skip }, async () => {
  const p = await F.add(c, { product: 'Brand F' });
  const refused = (sql, args) => assert.rejects(c.query(sql, args), (e) => ['23001', '23514', '23505'].includes(e.code), sql);
  await refused("UPDATE emr.formulary SET product = 'Changed' WHERE id = $1", [p.id]);
  await refused('DELETE FROM emr.formulary WHERE id = $1', [p.id]);
  await refused('TRUNCATE emr.formulary');
  await refused("INSERT INTO emr.formulary (id, version, product, state) VALUES ($1, 1, 'Dup', 'proposed')", [p.id]);
  await refused("INSERT INTO emr.formulary (id, version, product, state, code, display, terminology) VALUES ($1, 2, 'x', 'approved', '6809', 'm', 'v')", [p.id]); // no reviewer
  await refused("INSERT INTO emr.formulary (id, version, product, state, reviewer, reviewed_at) VALUES ($1, 2, 'x', 'approved', 'Dr Rai', now())", [p.id]); // no code
  await refused("INSERT INTO emr.formulary (id, version, product, state, code, display, terminology, reviewer, reviewed_at) VALUES ($1, 2, 'x', 'proposed', '6809', 'm', 'v', 'Dr Rai', now())", [p.id]);
  await refused("INSERT INTO emr.formulary (id, version, product, state, code, reviewer, reviewed_at) VALUES ($1, 2, 'x', 'rejected', '6809', 'Dr Rai', now())", [p.id]);
  await refused("INSERT INTO emr.formulary (id, version, product, state) VALUES (999999, 1, 'x', 'bogus')");
  await refused("INSERT INTO emr.formulary (id, version, product, state) VALUES (999999, 0, 'x', 'proposed')");
  await refused("INSERT INTO emr.formulary (id, version, product, state) VALUES (999999, 1, ' padded ', 'proposed')");
});
