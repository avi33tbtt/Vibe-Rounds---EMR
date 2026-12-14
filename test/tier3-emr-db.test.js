'use strict';
// S19.08d2 (W14): our EMR meets tier 3 with a real VCF and a SMART Backend Services token (system/Observation.c plus read scopes). PROTOTYPE. Synthetic data only. Not for clinical use.
// Needs EMR_TEST_ADMIN_URL (PostgreSQL) and EMR_VCF_DIR (a VCF checkout); otherwise skipped. The EMR is started as in tier1-emr-db.test.js; VCF as in scripts/vcf-hapi.js,
// with VCF_FHIR_SERVERS = our EMR's FHIR base. The check is src/interop/tier3.js, the same one run against HAPI.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { skipReason } = require('./helpers/fixture-store');
const { sign, form, ASSERTION_TYPE } = require('./helpers/smart-client');
const { startEmr } = require('../scripts/compare-sources');
const { startVcf } = require('../scripts/vcf-hapi');
const { checkTier3 } = require('../src/interop/tier3');

const skip = skipReason() || (process.env.EMR_VCF_DIR ? false : 'EMR_VCF_DIR is not set: no VCF to run against');
const READ = ['Patient', 'Encounter', 'Condition', 'Observation', 'MedicationRequest', 'AllergyIntolerance', 'QuestionnaireResponse'].map((t) => `system/${t}.rs`);   // VCF $populate reads the forms too (S20.04d4c2)
// The one installed element the write needs: body temperature, as VCF's form extracts it (LOINC 8310-5, Cel).
const elements = [{ id: 'core.body-temperature', version: '0.1.0', name: 'Body temperature', kind: 'observation', anchor: { codes: [{ system: 'http://loinc.org', code: '8310-5', version: 'demo-1' }] }, value: { valueType: 'quantity', unit: 'Cel', plausibleRange: { low: 25, high: 45 } } }];
let dir, emr, vcf, token;

async function tokenFor(auth, tokenUrl) {
  const key = { alg: auth.alg, kid: auth.kid, privateKey: crypto.createPrivateKey(auth.privateKey) };
  const r = await fetch(tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'client_credentials', client_assertion_type: ASSERTION_TYPE, client_assertion: sign(key, { clientId: auth.clientId, tokenUrl }), scope: auth.scope }) });
  assert.strictEqual(r.status, 200, 'the token endpoint gives a token');
  return (await r.json()).access_token;
}
const withToken = (t) => (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${t}` } });

test.before(async () => {
  if (skip) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tier3-'));
  emr = await startEmr(dir, { scopes: [...READ, 'system/Observation.c'], elements });
  token = await tokenFor(emr.connection.auth, `${emr.connection.baseUrl}/auth/token`);
  vcf = await startVcf(process.env.EMR_VCF_DIR, emr.connection.baseUrl);
});
test.after(async () => { if (vcf) vcf.stop(); if (emr) await emr.close(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

test('our EMR passes every tier 3 check with a real VCF and a SMART token', { skip }, async () => {
  const r = await checkTier3({ base: emr.connection.baseUrl, vcf: `http://127.0.0.1:${vcf.port}`, token, fetch: withToken(token), asOf: '2026-12-15' });
  assert.deepStrictEqual(r.checks.filter((c) => !c.ok), [], 'no check fails: ' + JSON.stringify(r.checks));
  assert.strictEqual(r.passed, true);
  for (const n of ['capability: transaction', 'write', 'read back', 'resend', 'all or none']) assert.ok(r.checks.some((c) => c.name === n && c.ok), 'ran and passed: ' + n);
});

test('without a token it does not pass, and nothing is written', { skip }, async () => {
  const before = Number((await emr.pool.query("SELECT count(*) AS n FROM emr.resource WHERE type = 'Observation'")).rows[0].n);
  const r = await checkTier3({ base: emr.connection.baseUrl, vcf: `http://127.0.0.1:${vcf.port}`, asOf: '2026-12-15' });
  assert.strictEqual(r.passed, false);
  assert.ok(r.checks.some((c) => !c.ok));
  assert.strictEqual(Number((await emr.pool.query("SELECT count(*) AS n FROM emr.resource WHERE type = 'Observation'")).rows[0].n), before);
});
