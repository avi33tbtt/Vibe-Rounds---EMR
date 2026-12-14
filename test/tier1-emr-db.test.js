'use strict';
// S19.08b (W14): our EMR meets tier 1, through SMART Backend Services, on a real PostgreSQL and a real HTTP server. PROTOTYPE. Synthetic data only. Not for clinical use.
// Needs EMR_TEST_ADMIN_URL. The EMR is started as in scripts/compare-sources.js; the check is src/interop/tier1.js, the same one run against HAPI.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { skipReason } = require('./helpers/fixture-store');
const { sign, form, ASSERTION_TYPE } = require('./helpers/smart-client');
const { startEmr } = require('../scripts/compare-sources');
const { checkTier1 } = require('../src/interop/tier1');

const skip = skipReason() || false;
let dir, emr, token;

async function tokenFor(auth, tokenUrl) {
  const key = { alg: auth.alg, kid: auth.kid, privateKey: crypto.createPrivateKey(auth.privateKey) };
  const assertion = sign(key, { clientId: auth.clientId, tokenUrl });
  const r = await fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: assertion, scope: auth.scope }) });
  assert.strictEqual(r.status, 200, 'the token endpoint gives a token');
  return (await r.json()).access_token;
}

test.before(async () => {
  if (skip) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tier1-'));
  emr = await startEmr(dir);
  token = await tokenFor(emr.connection.auth, `${emr.connection.baseUrl}/auth/token`);
});
test.after(async () => { if (emr) await emr.close(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

const withToken = (t) => (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${t}` } });

test('our EMR passes every tier 1 check with a SMART token', { skip }, async () => {
  const r = await checkTier1({ base: emr.connection.baseUrl, patientId: 'pt-dm2-a', fetch: withToken(token) });
  assert.deepStrictEqual(r.checks.filter((c) => !c.ok), [], 'no check fails');
  assert.strictEqual(r.passed, true);
});

test('without a token it does not pass (the check cannot read) and says which checks failed', { skip }, async () => {
  const r = await checkTier1({ base: emr.connection.baseUrl, patientId: 'pt-dm2-a' });
  assert.strictEqual(r.passed, false);
  assert.ok(r.checks.some((c) => c.name === 'read patient' && !c.ok));
});
