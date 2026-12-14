'use strict';
// S20.04d3a (W19): POST /api/fhir takes VCF's $extract transaction Bundle, all or none, on a real PostgreSQL. Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeFixtureStore, skipReason, PW } = require('./helpers/fixture-store');
const S = require('../src/store/resources');

const skip = skipReason() || false;
let db, pool, srv, root, base, patientId, encounterId, twoId; const cookies = {};
const bundle = () => { const b = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', 'fixtures', 'vcf-extract-transaction.json'), 'utf8')); b.entry.forEach((e) => { e.resource.subject.reference = 'Patient/' + patientId; }); return b; };   // the stored fixture names a patient our test database does not have
const el = (id, code, unit) => ({ id, version: '0.1.0', name: id, kind: 'observation', anchor: { codes: [{ system: 'http://loinc.org', code, version: 'demo-1' }] }, value: { valueType: 'quantity', unit } });
const elements = [el('core.body-temperature', '8310-5', 'Cel'), el('core.heart-rate', '8867-4', '/min')];

test.before(async () => {
  if (skip) return;
  const { Pool } = require('pg'); const { createApp } = require('../src/server/app'); const { fhirRoutes } = require('../src/server/fhir');
  db = await makeFixtureStore();
  patientId = 'pt-dm2-a'; twoId = 'pt-htn-b';   // each fixture patient has one active encounter
  encounterId = (await db.client.query("SELECT id FROM emr.current WHERE type = 'Encounter' AND patient_id = $1 AND status = 'active'", [patientId])).rows[0].id;
  await S.create(db.client, db.users.doctor, { resourceType: 'Encounter', id: 'enc-two', status: 'in-progress', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' }, subject: { reference: 'Patient/' + twoId } });
  const u = new URL(process.env.EMR_TEST_ADMIN_URL); u.pathname = '/' + db.dbName;
  pool = new Pool({ connectionString: u.toString() });
  srv = createApp({ pool, routes: (api) => fhirRoutes(pool, { elements: () => elements })(api), logger: { error() {} } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  root = `http://127.0.0.1:${srv.address().port}`; base = root + '/api/fhir';
  for (const role of ['doctor', 'nurse', 'viewer']) {
    const l = await fetch(root + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'u-' + role, password: PW }) });
    cookies[role] = l.headers.get('set-cookie').split(';')[0];
  }
});
test.after(async () => { if (skip) return; srv.close(); await pool.end(); await db.close(); });

const post = (who, body, type = 'application/fhir+json') => fetch(base, { method: 'POST', headers: { 'content-type': type, ...(who ? { cookie: cookies[who] } : {}) }, body: JSON.stringify(body) });
const stored = async () => Number((await pool.query("SELECT count(*) AS n FROM emr.resource WHERE type IN ('Observation', 'Provenance') AND id LIKE 'vcf-%' OR type = 'Provenance'")).rows[0].n);

test('the VCF fixture is accepted (201), read back by GET, and sent again changes nothing (200)', { skip }, async () => {
  const id = bundle().entry[0].resource.id;
  const r = await post('nurse', bundle());
  assert.strictEqual(r.status, 200);
  const out = await r.json();
  assert.strictEqual(out.type, 'transaction-response'); assert.strictEqual(out.entry[0].response.status, '201 Created'); assert.strictEqual(out.entry[0].response.location, 'Observation/' + id);
  const g = await fetch(`${base}/Observation/${id}`, { headers: { cookie: cookies.doctor } });
  assert.strictEqual(g.status, 200);
  const o = await g.json(); assert.strictEqual(o.valueQuantity.value, 38.6); assert.strictEqual(o.encounter.reference, 'Encounter/' + encounterId);
  const before = await stored();
  const again = await (await post('doctor', bundle())).json();
  assert.strictEqual(again.entry[0].response.status, '200 OK'); assert.strictEqual(await stored(), before, 'no second record, no second Provenance');
});

test('refused cases store nothing: viewer 403, not signed in 401, broken Bundle 400, other value under the same id 409', { skip }, async () => {
  const before = await stored();
  assert.strictEqual((await post('viewer', bundle())).status, 403);
  assert.strictEqual((await post(null, bundle())).status, 401);
  const broken = bundle(); broken.type = 'batch';
  const r400 = await post('doctor', broken); assert.strictEqual(r400.status, 400); assert.strictEqual((await r400.json()).resourceType, 'OperationOutcome');
  const other = bundle(); other.entry[0].resource.valueQuantity.value = 39.9;
  const r409 = await post('doctor', other); assert.strictEqual(r409.status, 409); assert.strictEqual((await r409.json()).resourceType, 'OperationOutcome');
  assert.strictEqual(await stored(), before);
});

test('all or none: a second entry that cannot be written stops the first', { skip }, async () => {
  const b = bundle(), first = b.entry[0].resource;
  const a = JSON.parse(JSON.stringify(b.entry[0])); a.resource.id = 'vcf-all-or-none-1'; a.request.url = 'Observation/vcf-all-or-none-1';
  const bad = JSON.parse(JSON.stringify(a)); bad.resource.id = 'vcf-all-or-none-2'; bad.request.url = 'Observation/vcf-all-or-none-2'; bad.resource.code.coding[0] = { system: 'http://loinc.org', code: '99999-9', display: 'No such element' };
  const before = await stored();
  const r = await post('doctor', { resourceType: 'Bundle', type: 'transaction', entry: [a, bad] });
  assert.ok([400, 422].includes(r.status), 'refused, got ' + r.status);
  assert.strictEqual(await stored(), before);
  assert.strictEqual((await fetch(`${base}/Observation/vcf-all-or-none-1`, { headers: { cookie: cookies.doctor } })).status, 404);
  assert.ok(first.id);
});

test('a patient with two active encounters gets 409 and nothing is stored', { skip }, async () => {
  const b = bundle(); b.entry[0].resource.subject.reference = 'Patient/' + twoId; b.entry[0].resource.id = 'vcf-two-1'; b.entry[0].request.url = 'Observation/vcf-two-1';
  const before = await stored();
  const r = await post('doctor', b); assert.strictEqual(r.status, 409); assert.strictEqual(await stored(), before);
});

test('metadata says transaction', { skip }, async () => {
  const m = await (await fetch(base + '/metadata', { headers: { cookie: cookies.viewer } })).json();
  assert.deepStrictEqual(m.rest[0].interaction.map((i) => i.code), ['transaction']);
});
