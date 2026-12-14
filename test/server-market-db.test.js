'use strict';
// S18.03: /api/market/* on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const { can, canAdmin, canMarketAdmin, ROLES } = require('../src/auth/permissions');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const hex = (s) => crypto.createHash('sha256').update(s).digest('hex');
const put = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
let admin, pool, srv, base, dbName, dir, from, cache, installed;

// The same small Marketplace as test/market-sync.test.js: one element and a pack that holds it.
function makeMarket() {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-mr-')); from = path.join(dir, 'market'); cache = path.join(dir, 'cache'); installed = path.join(dir, 'installed');
  put(from, 'index.json', JSON.stringify({ format: 'ccis-market/1', entries: [] }));
  put(from, 'fhir/manifest.json', JSON.stringify({ format: 'vibe-market-fhir/1', files: [] }));
  const entry = (rel, id, body, extra) => { const t = JSON.stringify(body); put(from, rel, t); return { id, version: '0.1.0', status: 'draft', path: rel, checksum: 'sha256:' + hex(t), ...extra }; };
  const e1 = entry('encyclopedia/encyclopedia-element/e1/0.1.0.json', 'e1', { n: 1 }, { type: 'encyclopedia-element' });
  const pack = entry('packs/p1/pack.json', 'p1', { parts: { elements: [{ id: 'e1', version: '0.1.0', checksum: e1.checksum }] } }, { kind: 'pack' });
  put(from, 'encyclopedia/index.json', JSON.stringify({ format: 'vibe-encyclopedia/1', entries: [e1] }));
  put(from, 'install-list.json', JSON.stringify({ format: 'vibe-market-install-list/1', entries: [pack] }));
}

test.before(async () => {
  if (skip) return;
  const { Client, Pool } = require('pg');
  const { createApp } = require('../src/server/app');
  makeMarket();
  dbName = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  admin = new Client({ connectionString: ADMIN }); await admin.connect();
  await admin.query('CREATE DATABASE ' + dbName);
  const u = new URL(ADMIN); u.pathname = '/' + dbName;
  pool = new Pool({ connectionString: u.toString() });
  const c = await pool.connect(); await migrate(c); c.release();
  for (const role of ROLES) await A.createUser(pool, { username: role, password: PW, role });
  const { marketRoutes } = require('../src/server/market');
  srv = createApp({ pool, routes: (api) => marketRoutes(pool, { cacheDir: cache, installedDir: installed, source: from, mode: 'demo', logger: { error() {} } })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await admin.query('DROP DATABASE ' + dbName); await admin.end(); fs.rmSync(dir, { recursive: true, force: true }); });

const call = async (who, method, p, body) => {
  let headers = { 'content-type': 'application/json' };
  if (who) {
    const login = await fetch(base + '/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: who, password: PW }) });
    headers = { ...headers, cookie: login.headers.get('set-cookie').split(';')[0] };
  }
  const r = await fetch(base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const audit = async (action) => (await pool.query('SELECT username, outcome, resource_id FROM emr.audit_log WHERE action = $1 ORDER BY id', [action])).rows;

test('market:admin is admin only, in the permission table', () => {
  for (const r of ROLES) assert.strictEqual(canMarketAdmin(r), r === 'admin', r);
  assert.strictEqual(canMarketAdmin('nobody'), false);
  assert.strictEqual(canMarketAdmin(undefined), false);
  assert.strictEqual(canAdmin('admin', 'market:admin'), false, 'it is not one of the older admin permissions');
  assert.strictEqual(can('admin', 'read', 'Observation'), false, 'the admin still has no clinical access');
});

test('doctor, nurse, lab, viewer: 403 on all four routes before any lookup; signed out 401; each refusal audited', { skip }, async () => {
  const routes = [['GET', '/market/items'], ['POST', '/market/sync', {}], ['POST', '/market/install', { key: 'pack|p1|0.1.0' }], ['POST', '/market/uninstall', { key: 'pack|p1|0.1.0' }]];
  for (const who of ['doctor', 'nurse', 'lab', 'viewer']) {
    for (const [m, p, b] of routes) { const r = await call(who, m, p, b); assert.strictEqual(r.status, 403, who + ' ' + p); }
  }
  for (const [m, p, b] of routes) assert.strictEqual((await call(null, m, p, b)).status, 401, p);
  assert.ok(!fs.existsSync(cache), 'a refused call touched nothing');
  assert.ok(!fs.existsSync(installed));
  for (const op of ['items', 'sync', 'install', 'uninstall']) {
    const rows = await audit('market.' + op);
    assert.strictEqual(rows.filter((x) => x.outcome === 'refused').length, 4, op + ' refused rows (doctor, nurse, lab, viewer)');
    assert.strictEqual(rows.filter((x) => x.outcome === 'allowed').length, 0, op);
  }
});

test('a bad body is refused in words (400) for the admin; a role that may not ask gets 403 even with a bad body', { skip }, async () => {
  for (const b of [undefined, {}, { key: 5 }, { key: 'x' }, { key: 'a|b|c', more: 1 }, { key: 'a|b|c|d' }]) {
    const r = await call('admin', 'POST', '/market/install', b);
    assert.strictEqual(r.status, 400, JSON.stringify(b));
    assert.match(r.body.error, /key/);
  }
  assert.strictEqual((await call('doctor', 'POST', '/market/install', { key: 'x' })).status, 403);
  assert.strictEqual((await call('viewer', 'POST', '/market/uninstall', {})).status, 403);
});

test('admin: items before a sync say so; sync; items; install a pack; uninstall refused while the pack holds a part; then clean', { skip }, async () => {
  let r = await call('admin', 'GET', '/market/items');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual([r.body.status, r.body.items.length], ['not-synced', 0]);
  r = await call('admin', 'POST', '/market/install', { key: 'pack|p1|0.1.0' });
  assert.strictEqual(r.status, 409);
  assert.match(r.body.error, /sync first/);
  r = await call('admin', 'POST', '/market/sync', {});
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.status, 'first');
  assert.ok(!JSON.stringify(r.body).includes(dir), 'no server path in the answer');
  r = await call('admin', 'GET', '/market/items');
  assert.strictEqual(r.body.status, 'ok');
  assert.deepStrictEqual(r.body.items.map((i) => [i.key, i.installed]).sort(), [['encyclopedia-element|e1|0.1.0', false], ['pack|p1|0.1.0', false]]);
  assert.ok(r.body.items.every((i) => i.draft === true && !('buf' in i)));
  r = await call('admin', 'POST', '/market/sync', {});
  assert.strictEqual(r.body.status, 'up-to-date');
  r = await call('admin', 'POST', '/market/install', { key: 'pack|p1|0.1.0' });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual([r.body.status, r.body.added.sort()], ['installed', ['encyclopedia-element|e1|0.1.0', 'pack|p1|0.1.0']]);
  assert.strictEqual((await call('admin', 'POST', '/market/install', { key: 'pack|p1|0.1.0' })).body.status, 'unchanged');
  assert.ok((await call('admin', 'GET', '/market/items')).body.items.every((i) => i.installed));
  r = await call('admin', 'POST', '/market/uninstall', { key: 'encyclopedia-element|e1|0.1.0' });
  assert.strictEqual(r.status, 409);
  assert.match(r.body.error, /part of an installed pack/);
  assert.strictEqual((await call('admin', 'POST', '/market/uninstall', { key: 'pack|p1|0.1.0' })).body.status, 'uninstalled');
  assert.strictEqual((await call('admin', 'POST', '/market/uninstall', { key: 'encyclopedia-element|e1|0.1.0' })).body.status, 'uninstalled');
  r = await call('admin', 'POST', '/market/uninstall', { key: 'pack|p1|0.1.0' });
  assert.strictEqual(r.status, 409); assert.match(r.body.error, /not installed/);
  r = await call('admin', 'POST', '/market/install', { key: 'pack|nope|0.1.0' });
  assert.strictEqual(r.status, 409); assert.match(r.body.error, /not offered/);
});

test('every admin call is audited with the key and the installer is named in the history', { skip }, async () => {
  const rows = await audit('market.install');
  assert.ok(rows.some((x) => x.username === 'admin' && x.outcome === 'allowed' && x.resource_id === 'pack|p1|0.1.0'));
  const record = JSON.parse(fs.readFileSync(path.join(installed, 'installed.json'), 'utf8'));
  assert.ok(record.history.some((h) => h.op === 'install' && h.by === 'admin'));
  assert.ok(record.history.some((h) => h.op === 'uninstall' && h.by === 'admin'));
});

test('a Marketplace that fails its check is refused in words and the earlier cache stays (409)', { skip }, async () => {
  const bad = path.join(from, 'encyclopedia/encyclopedia-element/e1/0.1.0.json');
  const good = fs.readFileSync(bad);
  const before = JSON.parse(fs.readFileSync(path.join(cache, 'market-state.json'), 'utf8')).current;
  // a changed file under an unchanged list entry: the checksum no longer matches
  fs.writeFileSync(bad, '{"n":999}');
  const r = await call('admin', 'POST', '/market/sync', {});
  fs.writeFileSync(bad, good);
  assert.strictEqual(r.status, 409);
  assert.match(r.body.error, /checksum does not match/);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(cache, 'market-state.json'), 'utf8')).current, before);
});
