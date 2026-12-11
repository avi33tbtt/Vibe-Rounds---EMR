'use strict';
// S8.13a: the stack script. The plan test needs nothing; the start test needs EMR_TEST_ADMIN_URL, EMR_VCF_DIR and EMR_VCC_DIR.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Client } = require('pg');
const { plan, startStack } = require('../scripts/stack');

test('plan names every missing setting, and keeps every service on this machine', () => {
  const none = path.join(os.tmpdir(), 'vr-no-such-folder');
  assert.throws(() => plan({ STACK_VCF_DIR: none, STACK_VCC_DIR: none, STACK_EMR_PORT: 'x' }),
    (e) => ['STACK_DATABASE_URL', 'STACK_VCF_DIR', 'STACK_VCC_DIR', 'STACK_EMR_PORT'].every((n) => e.message.includes(n)));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-stack-'));
  fs.mkdirSync(path.join(dir, 'src', 'server'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'server', 'app.js'), '');
  const env = { STACK_DATABASE_URL: 'postgres://u@127.0.0.1:5432/vr_stack', STACK_VCF_DIR: dir, STACK_VCC_DIR: dir };
  const [vcf, vcc, emr] = plan(env).services;
  assert.ok(vcf.args.includes('127.0.0.1') && !vcf.args.includes('--allow-admin'));
  assert.ok(vcc.args.includes('--allow-refresh'));
  assert.deepStrictEqual([emr.env.HOST, emr.env.EMR_VCF_URL, emr.env.EMR_EXPLORER_URL], ['127.0.0.1', 'http://127.0.0.1:8080', 'http://127.0.0.1:3000']);
  assert.ok(plan({ ...env, STACK_VCF_ADMIN: 'true' }).services[0].args.includes('--allow-admin'));
  assert.throws(() => plan({ ...env, STACK_VCC_PORT: '8080' }), /ports must differ/);
  fs.rmSync(dir, { recursive: true, force: true });
});

const { EMR_TEST_ADMIN_URL: admin, EMR_VCF_DIR: vcfDir, EMR_VCC_DIR: vccDir } = process.env;
const skip = admin && vcfDir && vccDir ? false : 'EMR_TEST_ADMIN_URL, EMR_VCF_DIR and EMR_VCC_DIR are not all set';
test('the stack starts, every service answers, and stop ends them all', { skip, timeout: 90000 }, async () => {
  const db = `vr_stack_${process.pid}`;
  const url = new URL(admin);
  url.pathname = `/${db}`;
  const p = plan({ STACK_DATABASE_URL: url.toString(), STACK_VCF_DIR: vcfDir, STACK_VCC_DIR: vccDir, STACK_EMR_PORT: '3971', STACK_VCF_PORT: '3972', STACK_VCC_PORT: '3973' });
  let stack;
  try {
    stack = await startStack(p, { log: () => {} });
    for (const s of p.services) assert.strictEqual((await fetch(s.health)).status, 200, s.name);
    await assert.rejects(startStack(p, { log: () => {} }), /already answers/);
    await stack.stop();
    for (const s of p.services) await assert.rejects(fetch(s.health), `${s.name} still answers`);
  } finally {
    if (stack) await stack.stop();
    const client = new Client({ connectionString: admin });
    await client.connect();
    await client.query(`DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
    await client.end();
  }
});
