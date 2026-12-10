'use strict';
// S4.08c: a complaint reaches the case Bundle and the de-identified feed as a complaint (an Observation), never as a diagnosis, with no free text in the feed.
// Needs EMR_TEST_ADMIN_URL. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const { makeFixtureStore, skipReason } = require('./helpers/fixture-store');
const S = require('../src/store/resources');
const { buildPatientBundle } = require('../src/vcf/bundle');
const { ensureFeed } = require('../src/feed/schema');
const { projectPending } = require('../src/feed/project');
const { pseudonym } = require('../src/feed/deidentify');

const skip = skipReason() || false;
const KEY = 'test-feed-key-0123456789';
const PLANT = 'ZZPLANTEDTEXT';
const PID = 'pt-fever-d';
const CATEGORY = { system: 'urn:vibe-rounds:local:observation-category', code: 'complaint' };
let db;

test.before(async () => { if (!skip) db = await makeFixtureStore(); });
test.after(async () => { if (!skip) await db.close(); });

const complaint = (id, extra) => ({ resourceType: 'Observation', id, status: 'final', category: [{ coding: [CATEGORY] }],
  code: { coding: [{ system: 'http://snomed.info/sct', code: '49727002', display: 'Cough' }] }, subject: { reference: 'Patient/' + PID },
  issued: '2026-12-10T09:00:00.000Z', valueBoolean: true, ...extra });

test('a complaint is in the case Bundle as an Observation, not a Condition; one entered in error is not', { skip }, async () => {
  await S.create(db.client, db.users.doctor, complaint('cmp-onset', { effectivePeriod: { start: '2026-12-07' } }));
  await S.create(db.client, db.users.doctor, complaint('cmp-error', { effectiveDateTime: '2026-12-10T09:00:00.000Z' }));
  await S.markEnteredInError(db.client, db.users.doctor, 'Observation', 'cmp-error', { expectedVersion: 1 });
  for (const who of ['doctor', 'nurse']) {
    const b = await buildPatientBundle(db.client, db.users[who], PID);
    const isComplaint = (r) => r.resourceType === 'Observation' && (r.category || []).some((c) => c.coding.some((k) => k.system === CATEGORY.system && k.code === CATEGORY.code));
    const found = b.entry.map((e) => e.resource).filter(isComplaint);
    assert.deepStrictEqual(found.map((r) => r.id), ['cmp-onset'], who);
    assert.strictEqual(found[0].code.coding[0].code, '49727002');
    assert.strictEqual(found[0].effectivePeriod.start, '2026-12-07');
    assert.ok(!b.entry.some((e) => e.resource.resourceType === 'Condition' && e.resource.id.startsWith('cmp-')), 'no Condition made from a complaint');
  }
});

test('the feed has the complaint as an observation row with its category and onset date, no diagnosis row and no free text', { skip }, async () => {
  const c = db.client;
  await ensureFeed(c);
  await S.create(c, db.users.doctor, complaint('cmp-free', { effectiveDateTime: '2026-12-09T08:00:00Z', note: [{ text: PLANT }], valueString: PLANT,
    code: { coding: [{ system: 'http://snomed.info/sct', code: '25064002', display: 'Headache' }], text: PLANT } }));
  await projectPending(c, { key: KEY });
  const obsId = pseudonym(KEY, 'Observation', 'cmp-onset'), freeId = pseudonym(KEY, 'Observation', 'cmp-free');
  const rows = (await c.query('SELECT fhir_resource_id, code, code_system, to_char(effective_date, \'YYYY-MM-DD\') AS day, json_content FROM public.fhir_observation_emr WHERE fhir_resource_id = ANY($1) ORDER BY code', [[obsId, freeId]])).rows;
  assert.strictEqual(rows.length, 2);
  const cough = rows.find((r) => r.code === '49727002');
  assert.strictEqual(cough.code_system, 'http://snomed.info/sct');
  assert.strictEqual(cough.day, '2026-12-07', 'the onset is the feed date, not the time it was recorded');
  for (const r of rows) {
    const j = typeof r.json_content === 'string' ? JSON.parse(r.json_content) : r.json_content;
    assert.strictEqual(j.category[0].coding[0].code, 'complaint', 'the feed row says complaint');
    assert.ok(!JSON.stringify(j).includes(PLANT), 'no free text in json_content');
  }
  // nothing from a complaint in the diagnosis table, whatever the id
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM public.fhir_diagnosis_emr WHERE fhir_resource_id = ANY($1) OR code = ANY($2)", [[obsId, freeId], ['49727002', '25064002']])).rows[0].n, 0);
  // planted fault: the same codes as a Condition DO go to the diagnosis table, so the check above can fail
  await S.create(c, db.users.doctor, { resourceType: 'Condition', id: 'cond-probe', clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
    code: { coding: [{ system: 'http://snomed.info/sct', code: '49727002', display: 'Cough' }] }, subject: { reference: 'Patient/' + PID } });
  await projectPending(c, { key: KEY });
  assert.strictEqual(+(await c.query("SELECT count(*) n FROM public.fhir_diagnosis_emr WHERE code = '49727002'")).rows[0].n, 1);
});
