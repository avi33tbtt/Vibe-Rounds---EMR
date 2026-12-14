'use strict';
// S18.02: Marketplace sync into a verified cache. No database. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { syncMarket, currentMarket } = require('../src/context/market-sync');
const { offered } = require('../src/context/market-install');

// S25.05c: sign a test Marketplace with a throwaway key; the trusted list sits outside the source.
function sign(m) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  if (!fs.existsSync(path.join(m.from, 'refresh.json'))) put(m.from, 'refresh.json', '{"refresh":[]}');
  const files = ['index.json', 'install-list.json', 'encyclopedia/index.json', 'fhir/manifest.json', 'refresh.json'].map((p) => ({ path: p, sha256: hex(fs.readFileSync(path.join(m.from, p))) }));
  const text = JSON.stringify({ format: 'vibe-market-release/1', publisher: 'vibe-rounds', files });
  put(m.from, 'release.json', text);
  put(m.from, 'release.sig.json', JSON.stringify({ algorithm: 'ed25519', keyId: 'test', signature: crypto.sign(null, Buffer.from(text), privateKey).toString('base64') }));
  put(m.root, 'trusted.json', JSON.stringify({ keys: [{ keyId: 'test', status: 'active', publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }) }] }));
  return path.join(m.root, 'trusted.json');
}

const hex = (s) => crypto.createHash('sha256').update(s).digest('hex');
const put = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };

// A small Marketplace: an empty VCC part (index.json, fhir/manifest.json) plus encyclopedia/index.json and install-list.json.
function market() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emr-ms-')), from = path.join(root, 'market');
  put(from, 'index.json', JSON.stringify({ format: 'ccis-market/1', entries: [] }));
  put(from, 'fhir/manifest.json', JSON.stringify({ format: 'vibe-market-fhir/1', files: [] }));
  const entry = (rel, id, body, extra) => { const text = JSON.stringify(body); put(from, rel, text); return { id, version: '0.1.0', status: 'draft', path: rel, checksum: 'sha256:' + hex(text), ...extra }; };
  const e1 = entry('encyclopedia/encyclopedia-element/e1/0.1.0.json', 'e1', { n: 1 }, { type: 'encyclopedia-element' });
  const pack = entry('packs/p1/pack.json', 'p1', { parts: { elements: [{ id: 'e1', version: '0.1.0', checksum: e1.checksum }] } }, { kind: 'pack' });
  const write = (elements) => put(from, 'encyclopedia/index.json', JSON.stringify({ format: 'vibe-encyclopedia/1', entries: elements }));
  write([e1]);
  put(from, 'install-list.json', JSON.stringify({ format: 'vibe-market-install-list/1', entries: [pack] }));
  return { from, cache: path.join(root, 'cache'), root, e1, write, entry };
}
const at = (n) => () => new Date(Date.UTC(2026, 11, 14, 10, n));

test('first, up to date, then updated; the cache feeds market-install', async () => {
  const m = market();
  const a = await syncMarket({ cacheDir: m.cache, source: m.from, now: at(0) });
  assert.strictEqual(a.status, 'first');
  assert.deepStrictEqual(offered(a.dir, path.join(m.root, 'installed')).map((i) => i.key).sort(), ['encyclopedia-element|e1|0.1.0', 'pack|p1|0.1.0']);
  const b = await syncMarket({ cacheDir: m.cache, source: m.from, now: at(1) });
  assert.strictEqual(b.status, 'up-to-date');
  assert.strictEqual(b.dir, a.dir);
  m.write([m.e1, m.entry('encyclopedia/encyclopedia-element/e2/0.1.0.json', 'e2', { n: 2 }, { type: 'encyclopedia-element' })]);
  const c = await syncMarket({ cacheDir: m.cache, source: m.from, now: at(2) });
  assert.strictEqual(c.status, 'updated');
  assert.notStrictEqual(c.dir, a.dir);
  assert.strictEqual(currentMarket(m.cache).dir, c.dir);
  assert.ok(fs.existsSync(a.dir), 'the earlier snapshot is kept');
});

test('a bad checksum keeps the earlier snapshot', async () => {
  const m = market();
  const a = await syncMarket({ cacheDir: m.cache, source: m.from, now: at(0) });
  m.write([m.e1, m.entry('encyclopedia/encyclopedia-element/e2/0.1.0.json', 'e2', { n: 2 }, { type: 'encyclopedia-element' })]);
  put(m.from, 'encyclopedia/encyclopedia-element/e2/0.1.0.json', '{"n":999}');
  await assert.rejects(syncMarket({ cacheDir: m.cache, source: m.from, now: at(1) }), /checksum does not match/);
  assert.strictEqual(currentMarket(m.cache).dir, a.dir);
  assert.deepStrictEqual(fs.readdirSync(path.join(m.cache, 'content')).filter((n) => n.startsWith('.tmp')), []);
});

test('first check: a snapshot without the two lists stops and says so', async () => {
  const m = market();
  fs.unlinkSync(path.join(m.from, 'install-list.json'));
  await assert.rejects(syncMarket({ cacheDir: m.cache, source: m.from, now: at(0) }), (e) => e.code === 'missing-lists' && /install-list\.json/.test(e.message));
  assert.strictEqual(currentMarket(m.cache), null);
});

test('S25.05c: unsigned, verified, unchecked, not trusted and tampered are each said in words', async () => {
  const m = market();
  const sync = (n, trustedKeys) => syncMarket({ cacheDir: m.cache, source: m.from, trustedKeys, now: at(n) });
  put(m.from, 'refresh.json', '{"refresh":[]}');      // present from the start, so signing later adds only the signature files
  const a = await sync(0);
  assert.strictEqual(a.signature.state, 'unsigned');
  assert.match(a.signature.words, /not signed/);
  const trusted = sign(m);
  const b = await sync(1, trusted);
  assert.strictEqual(b.status, 'up-to-date');
  assert.strictEqual(b.signature.state, 'verified');
  assert.strictEqual(currentMarket(m.cache).state.signature.state, 'verified', 'the stored answer follows');
  assert.strictEqual((await sync(2)).signature.state, 'unchecked');
  put(m.root, 'other.json', '{"keys":[]}');
  assert.strictEqual((await sync(3, path.join(m.root, 'other.json'))).signature.state, 'not-trusted');
  fs.appendFileSync(path.join(m.from, 'install-list.json'), '\n');   // a list changes after signing
  await assert.rejects(sync(4, trusted), (e) => e.code === 'signature' && /differ from what was signed/.test(e.message));   // S25.06b
  assert.strictEqual(currentMarket(m.cache).dir, a.dir, 'the earlier snapshot stays');
});

test('S25.06b: a tampered source is refused whatever the mode, also on the first sync, and nothing is cached', async () => {
  const before = process.env.EMR_MARKET_MODE;
  try {
    for (const mode of ['demo', 'regular']) {
      process.env.EMR_MARKET_MODE = mode;
      const m = market();
      put(m.from, 'refresh.json', '{"refresh":[]}');
      const trusted = sign(m);
      fs.appendFileSync(path.join(m.from, 'release.json'), ' ');
      await assert.rejects(syncMarket({ cacheDir: m.cache, source: m.from, trustedKeys: trusted, now: at(0) }), (e) => e.code === 'signature' && /Nothing was changed/.test(e.message), mode);
      assert.strictEqual(currentMarket(m.cache), null);
    }
  } finally { if (before === undefined) delete process.env.EMR_MARKET_MODE; else process.env.EMR_MARKET_MODE = before; }
});
