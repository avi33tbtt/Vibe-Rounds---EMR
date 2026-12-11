'use strict';
// S12.17b: POST /api/import/stage converts an outside file first. The guard and the store are replaced by fakes, so no database is needed.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const http = require('node:http');
const express = require('express');

const guard = path.join(__dirname, '..', 'src', 'auth', 'guard.js'), store = path.join(__dirname, '..', 'src', 'store', 'import-staging.js');
require(guard); require(store);
let staged = null;
require.cache[guard].exports = { ...require.cache[guard].exports, authorizeChartImport: async () => {} };
require.cache[store].exports = { ...require.cache[store].exports, stage: async (c, { bundle }) => { staged = bundle; return { batchId: '7', entryCount: bundle.entry.length, checksum: 'x', sourcePatientId: 'p', unmapped: [] }; } };
const { importStageRoutes } = require('../src/server/import-stage');

const send = (port, url, body) => new Promise((resolve, reject) => {
  const b = Buffer.from(JSON.stringify(body));
  const rq = http.request({ port, path: url, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': b.length } }, (r) => { let t = ''; r.on('data', (d) => { t += d; }); r.on('end', () => resolve({ status: r.statusCode, body: JSON.parse(t) })); });
  rq.on('error', reject); rq.end(b);
});
const U = (n) => `urn:uuid:0000000${n}-0000-0000-0000-00000000000${n}`;
const tx = (patients) => ({ resourceType: 'Bundle', type: 'transaction', entry: [
  ...patients.map((n) => ({ fullUrl: U(n), resource: { resourceType: 'Patient', name: [{ family: 'P' + n }] } })),
  ...patients.map((n) => ({ fullUrl: `urn:uuid:c000000${n}-0000-0000-0000-00000000000${n}`, resource: { resourceType: 'Condition', subject: { reference: U(n) } } }))] });

test('a transaction Bundle with one Patient is converted and staged; changes are returned', async () => {
  const app = express(); app.use(express.json()); app.use((q, r, n) => { q.user = { username: 'doc' }; n(); });
  const router = express.Router(); importStageRoutes({ connect: async () => ({ release() {} }) })(router); app.use('/api', router);
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  try {
    const port = srv.address().port;
    const ok = await send(port, '/api/import/stage', tx([1]));
    assert.strictEqual(ok.status, 201);
    assert.strictEqual(staged.type, 'collection');
    assert.strictEqual(staged.entry[1].resource.subject.reference, 'Patient/00000001-0000-0000-0000-000000000001');
    assert.ok(Array.isArray(ok.body.changes) && ok.body.changes.length >= 2, 'changes listed');
    staged = null;
    const two = await send(port, '/api/import/stage', tx([1, 2]));
    assert.deepStrictEqual([two.status, two.body.code, two.body.choose.map((c) => c.id), staged], [409, 'CHOOSE_PATIENT', ['00000001-0000-0000-0000-000000000001', '00000002-0000-0000-0000-000000000002'], null], 'asks which; nothing staged');
    const pick = await send(port, '/api/import/stage?patient=' + encodeURIComponent('00000002-0000-0000-0000-000000000002'), tx([1, 2]));
    assert.strictEqual(pick.status, 201);
    assert.deepStrictEqual(staged.entry.map((e) => e.resource.resourceType), ['Patient', 'Condition']);
    assert.strictEqual(staged.entry[0].resource.id, '00000002-0000-0000-0000-000000000002');
    const bad = await send(port, '/api/import/stage', { resourceType: 'Bundle', type: 'document', entry: [{}] });
    assert.deepStrictEqual([bad.status, bad.body.code], [400, 'INVALID']);
    assert.match(bad.body.problems[0], /cannot be converted/);
  } finally { await new Promise((r) => srv.close(r)); }
});

// S12.18: what is left out is reported; a file with only skipped types stages nothing
test('left-out types are reported and not staged; a file of only skipped types says so and stages nothing', async () => {
  const app = express(); app.use(express.json()); app.use((q, r, n) => { q.user = { username: 'doc' }; n(); });
  const router = express.Router(); importStageRoutes({ connect: async () => ({ release() {} }) })(router); app.use('/api', router);
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  try {
    const port = srv.address().port;
    staged = null;
    const file = tx([1]); file.entry.push({ fullUrl: 'urn:uuid:d0000001-0000-0000-0000-000000000001', resource: { resourceType: 'Practitioner', name: [{ family: 'D' }] } }, { fullUrl: 'urn:uuid:d0000002-0000-0000-0000-000000000002', resource: { resourceType: 'Claim', status: 'active' } });
    const ok = await send(port, '/api/import/stage', file);
    assert.strictEqual(ok.status, 201);
    assert.deepStrictEqual([ok.body.leftOut.total, ok.body.leftOut.byType], [2, { Practitioner: 1, Claim: 1 }]);
    assert.deepStrictEqual(staged.entry.map((e) => e.resource.resourceType), ['Patient', 'Condition'], 'only what is taken is staged');
    staged = null;
    const none = await send(port, '/api/import/stage', { resourceType: 'Bundle', type: 'transaction', entry: [{ resource: { resourceType: 'Claim' } }, { resource: { resourceType: 'ExplanationOfBenefit' } }] });
    assert.deepStrictEqual([none.status, none.body.code, none.body.leftOut.total, staged], [400, 'NOTHING_TO_IMPORT', 2, null]);
    assert.match(none.body.error, /every item was left out/);
  } finally { await new Promise((r) => srv.close(r)); }
});
