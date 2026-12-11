'use strict';
// S8.13c: end to end on the whole stack: build the VCC connectome, activate VCF's relations in a throw-away copy, record in the EMR,
// see a form suggested, rebuild the feed, and see the patient in both analytics apps. Clones are not changed. Run: npm run stack:e2e
// Needs EMR_TEST_ADMIN_URL, EMR_VCF_DIR, EMR_VCC_DIR, EMR_CASE_DIR, EMR_COHORT_DIR and EMR_MARKET_DIR (a clean git clone).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Client } = require('pg');
const { plan, startStack } = require('../scripts/stack');
const { activatedRoot } = require('./helpers/real-vcf');

const NAMES = ['EMR_TEST_ADMIN_URL', 'EMR_VCF_DIR', 'EMR_VCC_DIR', 'EMR_CASE_DIR', 'EMR_COHORT_DIR', 'EMR_MARKET_DIR'];
const missing = NAMES.filter((n) => !process.env[n]);
const skip = missing.length ? `not set: ${missing.join(', ')}` : false;
const secret = () => crypto.randomBytes(18).toString('hex');

async function query(url, sql) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try { return await client.query(sql); } finally { await client.end(); }
}
// Signs in and returns call(path, body?) -> the JSON of a 2xx answer, with the session cookie.
async function signIn(base, credentials) {
  const send = (p, body, cookie) => fetch(base + p, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) } });
  const r = await send('/api/auth/login', credentials);
  assert.strictEqual(r.status, 200, `sign in at ${base}`);
  const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return async (p, body) => {
    const res = await send(p, body, cookie);
    const json = await res.json();
    assert.ok(res.ok, `${p}: ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
    return json;
  };
}

test('a fever recorded in the EMR brings a form suggestion and reaches both analytics apps', { skip, timeout: 180000 }, async () => {
  const { EMR_TEST_ADMIN_URL: admin, EMR_VCF_DIR: vcfDir, EMR_VCC_DIR: vccDir, EMR_CASE_DIR: caseDir, EMR_COHORT_DIR: cohortDir, EMR_MARKET_DIR: market } = process.env;
  const db = `vr_e2e_${process.pid}`;
  const url = new URL(admin);
  url.pathname = `/${db}`;
  const hadApp = (await query(admin, "SELECT 1 FROM pg_roles WHERE rolname = 'vibe_analytics'")).rowCount > 0;
  const hadRole = (await query(admin, "SELECT 1 FROM pg_roles WHERE rolname = 'vibe_readonly'")).rowCount > 0;
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-e2e-vcc-'));
  const doctor = { username: 'e2e-doctor', password: secret() };
  const analyst = { email: 'e2e@example.org', password: secret() };
  let stack, root;
  try {
    execFileSync(process.execPath, ['scripts/update-connectome.js', '--dir', path.resolve(market), '--cache', cache], { cwd: vccDir, stdio: 'pipe' });
    root = activatedRoot(path.resolve(vcfDir));
    const env = { STACK_DATABASE_URL: url.toString(), STACK_VCF_DIR: vcfDir, STACK_VCC_DIR: vccDir, STACK_CASE_DIR: caseDir, STACK_COHORT_DIR: cohortDir,
      STACK_MARKET_DIR: market, STACK_READONLY_PASSWORD: process.env.STACK_READONLY_PASSWORD || 'test-readonly-pw', STACK_ANALYTICS_PASSWORD: process.env.STACK_ANALYTICS_PASSWORD || 'test-analytics-pw',
      STACK_EMR_PORT: '3961', STACK_VCF_PORT: '3962', STACK_VCC_PORT: '3963', STACK_CASE_PORT: '3964', STACK_COHORT_PORT: '3965' };
    const p = plan(env);
    p.services[0].args.push('--root', root);
    p.services[1].args.push('--cache', cache);
    stack = await startStack(p, { log: () => {},
      env: { ...process.env, EMR_DOCTOR_USER: doctor.username, EMR_DOCTOR_PASSWORD: doctor.password, ADMIN_EMAIL: analyst.email, ADMIN_PASSWORD: analyst.password } });
    const base = (i) => p.services[i].health.replace(/\/(health)?$/, '');

    const graph = await (await fetch(`${base(1)}/connectome/status`)).json();
    assert.ok(graph.nodes.total > 0, 'VCC serves the built connectome');

    const emr = await signIn(base(2), doctor);
    const { patient } = await emr('/api/patients', { family: 'Synthetic', given: 'Endtoend', gender: 'female', birthDate: '1980-05-04' });
    await emr(`/api/patients/${patient.id}/problems`, { code: '386661006' });   // fever
    const suggested = await emr(`/api/patients/${patient.id}/suggest`, {});
    assert.ok(suggested.suggestions && suggested.suggestions.length, `no form suggested: ${JSON.stringify(suggested).slice(0, 300)}`);
    assert.match(JSON.stringify(suggested.suggestions), /body-temperature/);

    execFileSync(process.execPath, ['scripts/feed-rebuild.js'], { cwd: path.join(__dirname, '..'), stdio: 'pipe',
      env: { ...process.env, EMR_DATABASE_URL: url.toString(), EMR_FEED_KEY: secret(), EMR_FEED_READERS: 'vibe_readonly' } });

    for (const [i, name] of [[3, 'case'], [4, 'cohort']]) {
      const app = await signIn(base(i), analyst);
      const list = await app('/api/explorer/patients?batchId=emr');
      assert.strictEqual(list.total, 1, `${name}: the fed patient is listed`);
      const text = JSON.stringify(list);
      assert.ok(!text.includes('Endtoend') && !text.includes(patient.id), `${name}: no name and no EMR id`);
      const diagnoses = await query(p.services[i].env.DATABASE_READONLY_URL, "SELECT count(*)::int AS n FROM public.fhir_diagnosis_emr WHERE code = '386661006'");
      assert.strictEqual(diagnoses.rows[0].n, 1, `${name}: the fever reached the feed`);
    }
  } finally {
    if (stack) await stack.stop();
    if (root) fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(cache, { recursive: true, force: true });
    await query(admin, `DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
    if (!hadRole) await query(admin, 'DROP ROLE IF EXISTS vibe_readonly');
    if (!hadApp) await query(admin, 'DROP ROLE IF EXISTS vibe_analytics');
  }
});
