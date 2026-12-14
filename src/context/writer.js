'use strict';
// S14.04: one captured element value -> Observation (measurement or complaint) with its Encounter, plus one Provenance, all or none.
// PROTOTYPE. Synthetic data only. Not for clinical use.
//   writeElement(client, user, { patientId, encounterId, element, value, effective }) -> { id, provenanceId }
// Doctor and nurse; a complaint also needs create on Condition, as the complaint screen does (O-3).
// Procedure and MedicationStatement are not written: no element needs them as inputs yet (O-5). Nothing here makes an order or a diagnosis.
// Demo (draft content) gating belongs to the caller.
const crypto = require('node:crypto');
const { authorize, ForbiddenError } = require('../auth/guard');
const S = require('../store/resources');
const { encounterRef } = require('../server/vitals');
const { timeOf } = require('../server/encounters');
const { CATEGORY: COMPLAINT } = require('../server/complaints');
const { fieldFor, toValue } = require('./field');

const LOINC = 'http://loinc.org';
const OBS_CATEGORY = 'http://terminology.hl7.org/CodeSystem/observation-category';
// The element format has no observation category, so the vital signs are named here; other LOINC measurements are laboratory results.
const VITAL_SIGNS = new Set(['core.body-temperature', 'core.body-height', 'core.body-weight', 'core.body-mass-index']);

// S14.09c: checks everything and builds the records, but writes nothing, so a caller can store them in the same transaction as other records.
// S20.04d2: `id` (optional) is the Observation's own id, for a record that arrives with one (VCF $extract); without it a new one is made, as before.
async function prepareElement(client, user, { patientId, encounterId, element, value, effective, id } = {}) {
  await authorize(client, user, 'create', 'Observation', { patientId });
  if (user.role !== 'doctor' && user.role !== 'nurse') throw new ForbiddenError('only a doctor or a nurse records elements');
  const field = fieldFor(element);
  if (field.input === 'none') throw new S.ValidationError(`${field.name}: ${field.reason}`);
  const complaint = field.input === 'presence';
  if (complaint) await authorize(client, user, 'create', 'Condition', { patientId });

  let typed;
  if (complaint) {
    if (value !== true) throw new S.ValidationError(`${field.name}: record it only when present`);
    typed = { valueBoolean: true };
  } else {
    const result = toValue(field, value);
    if (!result.ok) throw new S.ValidationError(result.error);
    typed = result.value;
  }
  const encounter = await encounterRef(client, user, patientId, encounterId);
  if (!encounter) throw new S.ValidationError('an encounter is required');

  const when = timeOf(effective, 'effective'), now = new Date().toISOString();
  const category = complaint ? [{ coding: [COMPLAINT] }]
    : field.code.system !== LOINC ? null
      : [{ coding: [{ system: OBS_CATEGORY, code: VITAL_SIGNS.has(field.id) ? 'vital-signs' : 'laboratory' }] }];
  const subject = 'Patient/' + patientId;
  const observation = { resourceType: 'Observation', id: id === undefined ? crypto.randomUUID() : id, status: 'final', ...(category ? { category } : {}),
    code: { coding: [{ ...field.code, display: field.name }] }, subject: { reference: subject }, encounter,
    effectiveDateTime: when, issued: now, ...typed };
  // The patient is the first target (the store reads it); `policy` names the element that asked for this record (S14.10).
  const provenance = { resourceType: 'Provenance', id: crypto.randomUUID(), recorded: now,
    target: [{ reference: subject }, { reference: 'Observation/' + observation.id }],
    policy: [`urn:vibe-rounds:element:${field.id}:${field.version}`], agent: [{ who: { display: user.username } }] };
  return { resources: [observation, provenance], id: observation.id, provenanceId: provenance.id };
}

async function writeElement(client, user, args = {}) {
  const prepared = await prepareElement(client, user, args);
  await S.createAll(client, user, prepared.resources);   // the coding rules are checked here
  return { id: prepared.id, provenanceId: prepared.provenanceId };
}

module.exports = { writeElement, prepareElement };
