'use strict';
// S1.02a: the vendored feed DDL equals the Case app's at the pinned commit, and the feed tables have the columns the
// projector (E3.2) will write. A change to the vendored block or to any column fails here. No database needed.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'vendor/case-schema.js'), 'utf8');
const pin = JSON.parse(fs.readFileSync(path.join(root, 'vendor/vendor-pin.json'), 'utf8'));
const S = require('../vendor/case-schema');

const BEGIN = /^\/\/ ---- BEGIN VERBATIM.*\n/m;
const END = /^\/\/ ---- END VERBATIM ----$/m;

test('the verbatim block matches the pinned checksum', () => {
  const a = src.search(BEGIN), b = src.search(END);
  assert.ok(a >= 0 && b > a, 'markers missing');
  const block = src.slice(a + src.match(BEGIN)[0].length, b);
  const sha = crypto.createHash('sha256').update(block).digest('hex');
  assert.strictEqual(sha, pin.files['case-schema.js'].blockSha256, 'vendored block changed: re-sync from the Case app and update the pin on purpose');
  assert.strictEqual(pin.commit, '07b64c6');
});

const COMMON = ['id', 'fhir_resource_id', 'fhir_resource_type', 'patient_id', 'json_content', 'imported_at', 'ingestion_batch_id'];
const EXTRA = {
  patient: ['gender', 'birth_date', 'address'],
  encounter: ['encounter_type', 'start_date', 'end_date'],
  observation: ['code', 'code_system', 'value', 'unit', 'effective_date'],
  diagnosis: ['code', 'code_system', 'onset_date'],
  procedure: ['code', 'performed_date'],
  immunization: ['vaccine_code', 'occurrence_date'],
  medication: ['medication_code', 'prescribed_date'],
  allergy: ['substance', 'reaction', 'severity']
};

const columnsOf = (ddl) => {
  const body = ddl.slice(ddl.indexOf('(') + 1, ddl.lastIndexOf(')'));
  return body.split(/,(?![^(]*\))/).map(s => s.trim().split(/\s+/)[0]).filter(Boolean);
};

test('batch "emr" makes nine tables named fhir_<type>_emr (eight plus organization)', () => {
  const ddl = S.batchDdl('emr');
  assert.strictEqual(ddl.length, 9);
  const names = ddl.join('\n').match(/CREATE TABLE IF NOT EXISTS (\w+)/g).map(s => s.split(' ').pop());
  assert.deepStrictEqual(names.sort(), [
    'fhir_allergy_emr', 'fhir_diagnosis_emr', 'fhir_encounter_emr', 'fhir_immunization_emr', 'fhir_medication_emr',
    'fhir_observation_emr', 'fhir_organization_emr', 'fhir_patient_emr', 'fhir_procedure_emr']);
});

test('each feed table has the common columns and exactly its own extra columns', () => {
  for (const t of S.FHIR_TABLES) {
    const cols = columnsOf(S.tableDdl(t, 'emr'));
    assert.deepStrictEqual(cols, [...COMMON.slice(0, 4), ...EXTRA[t.type], ...COMMON.slice(4)], t.type);
  }
  assert.deepStrictEqual(S.FHIR_TABLES.map(t => t.type).sort(), Object.keys(EXTRA).sort());
});

test('fhir_resource_id is unique (upsert key) and every table is indexed on patient_id and batch', () => {
  for (const t of S.FHIR_TABLES) {
    assert.match(S.tableDdl(t, 'emr'), /fhir_resource_id VARCHAR\(255\) UNIQUE NOT NULL/);
    const idx = S.indexDdl(t, 'emr');
    assert.match(idx, new RegExp('idx_fhir_emr_' + t.type + '_patient_id ON ' + t.tbl + '_emr\\(patient_id\\)'));
    assert.match(idx, new RegExp('idx_fhir_emr_' + t.type + '_batch ON ' + t.tbl + '_emr\\(ingestion_batch_id\\)'));
  }
});

test('organization table keeps its own shape', () => {
  assert.deepStrictEqual(columnsOf(S.orgDdl('emr')), ['id', 'fhir_resource_id', 'name', 'city', 'state', 'zip', 'phone', 'json_content', 'ingestion_batch_id']);
});
