'use strict';
// S21.05a: accept every staged item of a batch. The store function gets a fake connection and a fake single-item accept; the route gets a fake guard and store. No database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const { ConflictError, ValidationError } = require('../src/store/resources');
const { acceptAll } = require('../src/store/import-staging');

test('acceptAll: Patient first, an item waits for what it refers to, a bad item stays staged with its reason', async () => {
  const rows = [{ entry: 0, resource_type: 'Patient', resource_id: 'p' }, { entry: 1, resource_type: 'Observation', resource_id: 'o' }, { entry: 2, resource_type: 'Condition', resource_id: 'c' }, { entry: 3, resource_type: 'Condition', resource_id: 'bad' }];
  const client = { query: async (sql, args) => { assert.match(sql, /state = \$2/); assert.deepStrictEqual(args, ['9', 'staged', 'Patient']); return { rows }; } };
  const done = new Set(), order = [];
  const acceptOne = async (c, u, { entry }) => {
    order.push(entry);
    if (entry === 3) throw new ValidationError('Condition needs a code');
    if (entry === 1 && !done.has(2)) throw new ConflictError('Observation/o refers to Condition/c, which is not accepted yet: accept Condition/c first');
    done.add(entry);
  };
  const r = await acceptAll(client, { username: 'doc' }, { batchId: '9' }, acceptOne);
  assert.deepStrictEqual(order, [0, 1, 2, 3, 1]);               // Observation tried, waited, tried again after the Condition
  assert.strictEqual(r.accepted, 3);
  assert.deepStrictEqual(r.failed, [{ entry: 3, type: 'Condition', id: 'bad', error: 'Condition needs a code' }]);
  assert.strictEqual(r.remaining, 1);
});

test('acceptAll: an item whose dependency never gets accepted is listed, not looped on', async () => {
  const rows = [{ entry: 1, resource_type: 'Observation', resource_id: 'o' }];
  const acceptOne = async () => { throw new ConflictError('Observation/o refers to Condition/c, which is rejected: accept Condition/c first'); };
  const r = await acceptAll({ query: async () => ({ rows }) }, {}, { batchId: '1' }, acceptOne);
  assert.deepStrictEqual([r.accepted, r.remaining], [0, 1]);
  assert.match(r.failed[0].error, /rejected/);
});

test('POST /api/import/batches/:id/accept-all: doctor route, 404 for no batch, 400 for a bad id', async () => {
  const guard = path.join(__dirname, '..', 'src', 'auth', 'guard.js'), store = path.join(__dirname, '..', 'src', 'store', 'import-staging.js');
  require.cache[guard].exports = { ...require.cache[guard].exports, authorizeChartImport: async () => {} };
  const calls = [];
  require.cache[store].exports = { ...require.cache[store].exports, items: async (c, id) => (id === '5' ? [] : null), acceptAll: async (c, u, a) => { calls.push([u.username, a.batchId]); return { accepted: 2, failed: [], remaining: 0 }; } };
  delete require.cache[require.resolve('../src/server/import-stage')];
  const { importStageRoutes } = require('../src/server/import-stage');
  const app = express(); app.use(express.json()); app.use((q, r, n) => { q.user = { username: 'doc' }; n(); });
  const router = express.Router(); importStageRoutes({ connect: async () => ({ release() {} }) })(router); app.use('/api', router);
  app.use((e, q, r, n) => r.status(e.name === 'NotFoundError' ? 404 : e.name === 'ValidationError' ? 400 : 500).json({ error: e.message }));
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const post = (p) => new Promise((resolve, reject) => { const rq = http.request({ port: srv.address().port, path: p, method: 'POST' }, (r) => { let t = ''; r.on('data', (d) => { t += d; }); r.on('end', () => resolve({ status: r.statusCode, body: JSON.parse(t) })); }); rq.on('error', reject); rq.end(); });
  try {
    const ok = await post('/api/import/batches/5/accept-all');
    assert.deepStrictEqual([ok.status, ok.body.accepted, calls], [200, 2, [['doc', '5']]]);
    assert.strictEqual((await post('/api/import/batches/6/accept-all')).status, 404);
    assert.strictEqual((await post('/api/import/batches/x/accept-all')).status, 400);
  } finally { srv.close(); }
});
