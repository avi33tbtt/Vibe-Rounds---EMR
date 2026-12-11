'use strict';
// S8.14b: HTTPS in front of the stack. Needs openssl; the stack test also needs EMR_TEST_ADMIN_URL and the four clones.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { Client } = require('pg');
const { plan, startStack } = require('../scripts/stack');

const NAMES = ['EMR_TEST_ADMIN_URL', 'EMR_VCF_DIR', 'EMR_VCC_DIR', 'EMR_CASE_DIR', 'EMR_COHORT_DIR'];
const missing = NAMES.filter((n) => !process.env[n]);
const skip = missing.length ? `not set: ${missing.join(', ')}` : false;

async function query(url, sql) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try { return await client.query(sql); } finally { await client.end(); }
}

test('the four browser apps answer over HTTPS, sign-in works and cookies are Secure', { skip, timeout: 120000 }, async () => {
  const { EMR_TEST_ADMIN_URL: admin, EMR_VCF_DIR: vcf, EMR_VCC_DIR: vcc, EMR_CASE_DIR: caseDir, EMR_COHORT_DIR: cohort } = process.env;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-tls-'));
  const certFile = path.join(dir, 'cert.pem'), keyFile = path.join(dir, 'key.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-keyout', keyFile, '-out', certFile], { stdio: 'pipe' });
  const ca = fs.readFileSync(certFile);
  const call = (port, p, { body, headers = {} } = {}) => new Promise((resolve, reject) => {
    const req = https.request({ host: '127.0.0.1', port, path: p, ca, agent: false, method: body ? 'POST' : 'GET',
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...headers } }, (res) => {
      let text = '';
      res.on('data', (d) => { text += d; });
      res.on('end', () => resolve({ status: res.statusCode, cookies: res.headers['set-cookie'] || [], text }));
    });
    req.on('error', reject);
    req.end(body && JSON.stringify(body));
  });
  const db = `vr_tls_${process.pid}`;
  const url = new URL(admin);
  url.pathname = `/${db}`;
  const hadApp = (await query(admin, "SELECT 1 FROM pg_roles WHERE rolname = 'vibe_analytics'")).rowCount > 0;
  const hadRole = (await query(admin, "SELECT 1 FROM pg_roles WHERE rolname = 'vibe_readonly'")).rowCount > 0;
  const password = crypto.randomBytes(18).toString('hex');
  let stack;
  try {
    const env = { STACK_DATABASE_URL: url.toString(), STACK_VCF_DIR: vcf, STACK_VCC_DIR: vcc, STACK_CASE_DIR: caseDir, STACK_COHORT_DIR: cohort,
      STACK_READONLY_PASSWORD: process.env.STACK_READONLY_PASSWORD || 'test-readonly-pw', STACK_ANALYTICS_PASSWORD: process.env.STACK_ANALYTICS_PASSWORD || 'test-analytics-pw', STACK_TLS_CERT: certFile, STACK_TLS_KEY: keyFile,
      STACK_EMR_PORT: '3951', STACK_VCF_PORT: '3952', STACK_VCC_PORT: '3953', STACK_CASE_PORT: '3954', STACK_COHORT_PORT: '3955',
      STACK_EMR_HTTPS_PORT: '3956', STACK_VCC_HTTPS_PORT: '3957', STACK_CASE_HTTPS_PORT: '3958', STACK_COHORT_HTTPS_PORT: '3959' };
    assert.throws(() => plan({ ...env, STACK_TLS_KEY: '' }), /STACK_TLS_KEY/);
    stack = await startStack(plan(env), { log: () => {},
      env: { ...process.env, EMR_DOCTOR_USER: 'tls-doctor', EMR_DOCTOR_PASSWORD: password, ADMIN_EMAIL: 'tls@example.org', ADMIN_PASSWORD: password } });
    for (const port of [3956, 3957]) assert.strictEqual((await call(port, '/')).status, 200, `port ${port}`);
    for (const [port, who] of [[3956, { username: 'tls-doctor' }], [3958, { email: 'tls@example.org' }], [3959, { email: 'tls@example.org' }]]) {
      const origin = { Origin: `https://127.0.0.1:${port}` };
      const login = await call(port, '/api/auth/login', { body: { ...who, password }, headers: origin });
      assert.strictEqual(login.status, 200, `sign in on ${port}: ${login.text.slice(0, 200)}`);
      assert.match(login.cookies.join('\n'), /; *Secure/i, `Secure cookie on ${port}`);
      const me = await call(port, '/api/auth/me', { headers: { Cookie: login.cookies.map((c) => c.split(';')[0]).join('; ') } });
      assert.strictEqual(me.status, 200);
      assert.match(me.text, new RegExp(who.username || who.email), `session on ${port}`);
    }
    await stack.stop();
    await assert.rejects(call(3956, '/'), 'the HTTPS port is closed after stop');
  } finally {
    if (stack) await stack.stop();
    fs.rmSync(dir, { recursive: true, force: true });
    await query(admin, `DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
    if (!hadRole) await query(admin, 'DROP ROLE IF EXISTS vibe_readonly');
    if (!hadApp) await query(admin, 'DROP ROLE IF EXISTS vibe_analytics');
  }
});
