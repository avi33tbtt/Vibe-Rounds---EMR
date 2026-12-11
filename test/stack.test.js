'use strict';
// S8.13a, b: the stack script. The plan test needs nothing; the start test needs EMR_TEST_ADMIN_URL, EMR_VCF_DIR, EMR_VCC_DIR, EMR_CASE_DIR and EMR_COHORT_DIR.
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
  assert.throws(() => plan({ STACK_VCF_DIR: none, STACK_VCC_DIR: none, STACK_CASE_DIR: none, STACK_COHORT_DIR: none, STACK_EMR_PORT: 'x' }),
    (e) => ['STACK_DATABASE_URL', 'STACK_VCF_DIR', 'STACK_VCC_DIR', 'STACK_CASE_DIR', 'STACK_COHORT_DIR', 'STACK_EMR_PORT', 'STACK_READONLY_PASSWORD'].every((n) => e.message.includes(n)));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-stack-'));
  fs.mkdirSync(path.join(dir, 'src', 'server'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'server', 'app.js'), '');
  fs.writeFileSync(path.join(dir, 'server.js'), '');
  const env = { STACK_CASE_DIR: dir, STACK_COHORT_DIR: dir, STACK_READONLY_PASSWORD: 'test-readonly-pw', STACK_DATABASE_URL: 'postgres://u@127.0.0.1:5432/vr_stack', STACK_VCF_DIR: dir, STACK_VCC_DIR: dir };
  const [vcf, vcc, emr, caseApp, cohort] = plan(env).services;
  for (const s of [caseApp, cohort]) {
    assert.ok(s.args[1].endsWith('loopback-only.js'));
    assert.deepStrictEqual([s.env.REQUIRE_READONLY, s.env.AUTH_DISABLED], ['true', 'false']);
    assert.ok(s.env.DATABASE_READONLY_URL.startsWith('postgres://vibe_readonly:'));
  }
  assert.ok(vcf.args.includes('127.0.0.1') && !vcf.args.includes('--allow-admin'));
  assert.ok(vcc.args.includes('--allow-refresh'));
  assert.deepStrictEqual([emr.env.HOST, emr.env.EMR_VCF_URL, emr.env.EMR_EXPLORER_URL], ['127.0.0.1', 'http://127.0.0.1:8080', 'http://127.0.0.1:3000']);
  assert.ok(plan({ ...env, STACK_VCF_ADMIN: 'true' }).services[0].args.includes('--allow-admin'));
  assert.throws(() => plan({ ...env, STACK_VCC_PORT: '8080' }), /ports must differ/);
  fs.rmSync(dir, { recursive: true, force: true });
});

const { EMR_TEST_ADMIN_URL: admin, EMR_VCF_DIR: vcfDir, EMR_VCC_DIR: vccDir, EMR_CASE_DIR: caseDir, EMR_COHORT_DIR: cohortDir } = process.env;
const skip = admin && vcfDir && vccDir && caseDir && cohortDir ? false : 'EMR_TEST_ADMIN_URL, EMR_VCF_DIR, EMR_VCC_DIR, EMR_CASE_DIR and EMR_COHORT_DIR are not all set';
async function query(url, sql) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try { return await client.query(sql); } finally { await client.end(); }
}
test('the stack starts, all five answer on this machine only, and stop ends them all', { skip, timeout: 120000 }, async () => {
  const db = `vr_stack_${process.pid}`;
  const url = new URL(admin);
  url.pathname = `/${db}`;
  const hadRole = (await query(admin, "SELECT 1 FROM pg_roles WHERE rolname = 'vibe_readonly'")).rowCount > 0;
  const p = plan({ STACK_DATABASE_URL: url.toString(), STACK_VCF_DIR: vcfDir, STACK_VCC_DIR: vccDir, STACK_CASE_DIR: caseDir, STACK_COHORT_DIR: cohortDir,
    STACK_READONLY_PASSWORD: process.env.STACK_READONLY_PASSWORD || 'test-readonly-pw',
    STACK_EMR_PORT: '3971', STACK_VCF_PORT: '3972', STACK_VCC_PORT: '3973', STACK_CASE_PORT: '3974', STACK_COHORT_PORT: '3975' });
  const outside = Object.values(os.networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal);
  let stack;
  try {
    stack = await startStack(p, { log: () => {} });
    for (const s of p.services) {
      assert.strictEqual((await fetch(s.health)).status, 200, s.name);
      if (outside) await assert.rejects(fetch(s.health.replace('127.0.0.1', outside.address), { signal: AbortSignal.timeout(2000) }), `${s.name} is open to the network`);
    }
    const ro = p.services[3].env.DATABASE_READONLY_URL;
    assert.strictEqual((await query(ro, 'SELECT count(*)::int AS n FROM public.fhir_patient_emr')).rows[0].n, 0);
    for (const t of ['emr.resource', 'public.users', 'public.sessions', 'public.audit_log', 'public.case_sets', 'public.saved_sessions']) {
      await assert.rejects(query(ro, `SELECT 1 FROM ${t}`), /permission denied/, t);
    }
    await assert.rejects(startStack(p, { log: () => {} }), /already answers/);
    await stack.stop();
    for (const s of p.services) await assert.rejects(fetch(s.health), `${s.name} still answers`);
    stack = await startStack(p, { log: () => {} });   // a second start on the same database works too
  } finally {
    if (stack) await stack.stop();
    await query(admin, `DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
    if (!hadRole) await query(admin, 'DROP ROLE IF EXISTS vibe_readonly');
  }
});
