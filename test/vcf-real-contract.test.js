'use strict';
// S5.06d1: the EMR's VCF client against a REAL VCF started with --demo. Skipped, with the reason, unless env EMR_VCF_DIR names a VCF clone.
// Run: EMR_VCF_DIR=/path/to/VCF node --test test/vcf-real-contract.test.js
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { createVcfClient } = require('../src/vcf/client');
const { startRealVcf, skipReason, RealVcfError } = require('./helpers/real-vcf');

const skip = skipReason() || false;
const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
const bundle = (id) => JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
const closed = (port) => new Promise((resolve) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); resolve(false); }); s.once('error', () => resolve(true)); });

test('a folder that is not a VCF clone gives a plain message (needs no VCF)', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'not-vcf-'));
  await assert.rejects(startRealVcf(d), (e) => e instanceof RealVcfError && /does not look like a VCF clone/.test(e.message));
  await assert.rejects(startRealVcf(path.join(d, 'missing')), (e) => e instanceof RealVcfError && /not a folder/.test(e.message));
  fs.writeFileSync(path.join(d, 'package.json'), '{}');
  fs.mkdirSync(path.join(d, 'src', 'server'), { recursive: true });
  fs.writeFileSync(path.join(d, 'src', 'server', 'app.js'), 'process.exit(3);');
  await assert.rejects(startRealVcf(d), (e) => e instanceof RealVcfError && /stopped at start-up \(exit 3\)/.test(e.message));
});

test('skip reason names the variable', () => {
  assert.match(skipReason({}), /EMR_VCF_DIR is not set/);
  assert.strictEqual(skipReason({ EMR_VCF_DIR: '/x' }), null);
});

test('a real VCF --demo starts on loopback, answers the EMR client, and is gone afterwards', { skip }, async () => {
  const vcf = await startRealVcf(process.env.EMR_VCF_DIR);
  let stopped = false;
  try {
    assert.match(vcf.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
    const client = createVcfClient({ baseUrl: vcf.baseUrl });
    const r = await client.suggest(bundle('pt-dm2-a'), { patientId: 'pt-dm2-a', asOf: '2026-12-08' });
    assert.notStrictEqual(r.status, 'unavailable', r.reason);
    assert.strictEqual(r.status, 'ok');
    assert.strictEqual(r.demo, true);
    assert.strictEqual(r.asOf, '2026-12-08');
  } finally { await vcf.stop(); stopped = true; }
  assert.ok(stopped);
  assert.strictEqual(await closed(vcf.port), true, 'the port is still open after stop');
  const after = await createVcfClient({ baseUrl: vcf.baseUrl, timeoutMs: 2000 }).suggest(bundle('pt-dm2-a'), { patientId: 'pt-dm2-a', asOf: '2026-12-08' });
  assert.strictEqual(after.status, 'unavailable');
});
