'use strict';
// S19.03d (W09): samples from the read and search layer checked by the HL7 FHIR validator (R4, 4.0.1). PROTOTYPE. Synthetic data only. Not for clinical use.
// Needs EMR_TEST_ADMIN_URL (PostgreSQL) and EMR_FHIR_VALIDATOR_JAR (path to validator_cli.jar; Java 17 or later on the PATH).
// The validator loads hl7.fhir.r4.core from packages.fhir.org on its first run (network), then uses its cache. It runs with `-tx n/a`:
// it checks FHIR structure, cardinality, data types and invariants. It does NOT check that a code is in its code system (no terminology server),
// business rules, or clinical correctness. It is skipped only when the jar is not set. Where the package download is blocked (the Claude sandbox: tried 2026-12-14, it times out) it cannot pass; run it in CI or on a machine with access.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { makeFixtureStore, PW } = require('./helpers/fixture-store');
const S = require('../src/store/resources');

const JAR = process.env.EMR_FHIR_VALIDATOR_JAR;
const skip = !process.env.EMR_TEST_ADMIN_URL ? 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against'
  : !JAR || !fs.existsSync(JAR) ? 'EMR_FHIR_VALIDATOR_JAR is not set: no HL7 validator to run' : false;
const SNOMED = 'http://snomed.info/sct';
const ref = { reference: 'Patient/pt-fever-d' };
let db, pool, srv, base, cookie, dir;

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg'); const { createApp } = require('../src/server/app'); const { fhirRoutes } = require('../src/server/fhir');
  db = await makeFixtureStore();
  await S.create(db.client, db.users.doctor, { resourceType: 'AllergyIntolerance', id: crypto.randomUUID(), patient: ref, code: { coding: [{ system: SNOMED, code: '91936005', display: 'Allergy to penicillin' }] } });
  await S.create(db.client, db.users.doctor, { resourceType: 'MedicationRequest', id: crypto.randomUUID(), subject: ref, status: 'active', intent: 'order', medicationCodeableConcept: { coding: [{ system: SNOMED, code: '387517004', display: 'Paracetamol' }] } });
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => fhirRoutes(pool)(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const origin = `http://127.0.0.1:${srv.address().port}`; base = origin + '/api/fhir';
  const l = await fetch(origin + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-doctor', password: PW }) });
  cookie = l.headers.get('set-cookie').split(';')[0];
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fhir-samples-'));
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const TYPES = ['Patient', 'Encounter', 'Condition', 'Observation', 'MedicationRequest', 'AllergyIntolerance'];

test('one read sample and one search Bundle per type pass the HL7 validator (R4 4.0.1, no terminology server)', { skip, timeout: 600000 }, async () => {
  const files = [];
  for (const t of TYPES) {
    const s = await (await fetch(`${base}/${t}?${t === 'Patient' ? '_id=pt-fever-d' : 'patient=pt-fever-d'}&_count=5`, { headers: { cookie } })).json();
    assert.strictEqual(s.resourceType, 'Bundle', t + ' search answered a Bundle'); assert.ok(s.entry && s.entry.length, t + ' has a sample');
    const r = await (await fetch(`${base}/${t}/${s.entry[0].resource.id}`, { headers: { cookie } })).json();
    for (const [name, body] of [['search-' + t, s], ['read-' + t, r]]) { const f = path.join(dir, name + '.json'); fs.writeFileSync(f, JSON.stringify(body)); files.push(f); }
  }
  const cs = path.join(dir, 'capability.json'); fs.writeFileSync(cs, JSON.stringify(await (await fetch(base + '/metadata', { headers: { cookie } })).json())); files.push(cs);
  const out = spawnSync('java', ['-jar', JAR, ...files, '-version', '4.0.1', '-tx', 'n/a'], { encoding: 'utf8', timeout: 540000 });
  const text = (out.stdout || '') + (out.stderr || '');
  assert.ok(!/Unable to (load validationEngine|resolve package)/.test(text), 'the validator could not load R4 (package download blocked?):\n' + text.slice(-600));
  assert.strictEqual(out.status, 0, 'the validator reported errors:\n' + text.slice(-2500));
  assert.match(text, /Success: 0 errors/, text.slice(-600));
});
