'use strict';
// VENDORED. Do not edit between the BEGIN and END lines; a test (test/vendor-schema.test.js) fails if the block changes.
// Source:  https://github.com/avi33tbtt/VibeRounds-Case-Based-Clinical-Analytics-App
// Path:    server.js, lines 44 to 79 (FHIR_TABLES, ORG_TABLE, tableDdl, orgDdl, indexDdl, batchDdl)
// Commit:  0e569a3 (the same lines are unchanged at Case main dfbe133)
// Purpose: DDL for the analytics feed tables public.fhir_*_emr (EMR PLAN section 4.2). PROTOTYPE. Synthetic data only.
// ---- BEGIN VERBATIM (sha256 of the lines between the markers is in vendor/vendor-pin.json) ----
const FHIR_TABLES = [
  { type: 'patient',      tbl: 'fhir_patient',      res: 'Patient',            extra: 'gender VARCHAR(50), birth_date DATE, address JSONB', idx: [] },
  { type: 'encounter',    tbl: 'fhir_encounter',    res: 'Encounter',          extra: 'encounter_type VARCHAR(50), start_date TIMESTAMP, end_date TIMESTAMP', idx: [] },
  { type: 'observation',  tbl: 'fhir_observation',  res: 'Observation',        extra: 'code VARCHAR(50), code_system VARCHAR(255), value NUMERIC, unit VARCHAR(50), effective_date TIMESTAMP', idx: ['code'] },
  { type: 'diagnosis',    tbl: 'fhir_diagnosis',    res: 'Condition',          extra: 'code VARCHAR(50), code_system VARCHAR(255), onset_date DATE', idx: ['code'] },
  { type: 'procedure',    tbl: 'fhir_procedure',    res: 'Procedure',          extra: 'code VARCHAR(50), performed_date TIMESTAMP', idx: [] },
  { type: 'immunization', tbl: 'fhir_immunization', res: 'Immunization',       extra: 'vaccine_code VARCHAR(50), occurrence_date TIMESTAMP', idx: [] },
  { type: 'medication',   tbl: 'fhir_medication',   res: 'MedicationStatement', extra: 'medication_code VARCHAR(50), prescribed_date TIMESTAMP', idx: [] },
  { type: 'allergy',      tbl: 'fhir_allergy',      res: 'AllergyIntolerance', extra: 'substance VARCHAR(255), reaction VARCHAR(255), severity VARCHAR(50)', idx: [] }
];
const ORG_TABLE = 'fhir_organization';
const BATCH_TABLE_TYPES = [...FHIR_TABLES.map(t => t.type), 'organization'];
const LABELS = { patient: 'Patients', encounter: 'Encounters', observation: 'Observations', diagnosis: 'Conditions', procedure: 'Procedures', immunization: 'Immunizations', medication: 'Medications', allergy: 'Allergies' };

const tableDdl = (t, sfx) => `CREATE TABLE IF NOT EXISTS ${t.tbl}${sfx ? '_' + sfx : ''} (
  id SERIAL PRIMARY KEY,
  fhir_resource_id VARCHAR(255) UNIQUE NOT NULL,
  fhir_resource_type VARCHAR(50) NOT NULL DEFAULT '${t.res}',
  patient_id VARCHAR(255) NOT NULL,
  ${t.extra},
  json_content JSONB,
  imported_at TIMESTAMP DEFAULT NOW(),
  ingestion_batch_id VARCHAR(255)
);`;
const orgDdl = (sfx) => `CREATE TABLE IF NOT EXISTS ${ORG_TABLE}_${sfx} (
  id SERIAL PRIMARY KEY, fhir_resource_id VARCHAR(255) UNIQUE NOT NULL, name TEXT, city VARCHAR(255),
  state VARCHAR(50), zip VARCHAR(20), phone VARCHAR(50), json_content JSONB, ingestion_batch_id VARCHAR(255));`;
// One index name per table (the cohort app reused one name for every table, so most tables silently got no patient_id index).
const indexDdl = (t, sfx) => {
  const tbl = `${t.tbl}${sfx ? '_' + sfx : ''}`;
  const nm = (col) => `idx_fhir_${sfx ? sfx + '_' : ''}${t.type}_${col}`;
  return [`CREATE INDEX IF NOT EXISTS ${nm('patient_id')} ON ${tbl}(patient_id);`,
    `CREATE INDEX IF NOT EXISTS ${nm('batch')} ON ${tbl}(ingestion_batch_id);`,
    ...t.idx.map(c => `CREATE INDEX IF NOT EXISTS ${nm(c)} ON ${tbl}(${c});`)].join('\n');
};
const batchDdl = (sfx) => [...FHIR_TABLES.map(t => tableDdl(t, sfx) + '\n' + indexDdl(t, sfx)), orgDdl(sfx)];
// ---- END VERBATIM ----

module.exports = { FHIR_TABLES, ORG_TABLE, BATCH_TABLE_TYPES, tableDdl, orgDdl, indexDdl, batchDdl };
