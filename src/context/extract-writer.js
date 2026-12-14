'use strict';
// S20.04d2 (W19): write one Observation that VCF `$extract` made (already passed through src/fhir/extract-transaction.js) as a real record. PROTOTYPE. Synthetic data only. Not for clinical use.
//   prepareExtracted(client, user, { patientId, encounterId, observation, elements }) -> { resources, id, provenanceId, existing }
//   writeExtracted(client, user, args)                                              -> { id, provenanceId?, existing }
// `observation` is one item of checkExtractTransaction(...).observations; `elements` the installed element files (content.js loadInstalled, `.json`).
// Rules:
//   - the LOINC code must belong to exactly one installed element that takes a number; no element, or two: refused
//   - the unit must be the element's own unit (UCUM code or its label); no conversion, a different unit is refused
//   - status `amended` is refused for now (the writer records `final` only)
//   - same checks as the element writer (role doctor or nurse, an active encounter of this patient, plausible range, coding rules), because it is the same code (prepareElement)
//   - the Observation keeps its own id, so sending it again is not a second record: the same content gives `existing: true` and writes nothing (no second Provenance);
//     a different value, code, time, patient or encounter under that id is a ConflictError (409). An id that belongs to another resource type is not touched.
const S = require('../store/resources');
const { fieldFor } = require('./field');
const { prepareElement } = require('./writer');

const anchorOf = (el) => (el && el.anchor && Array.isArray(el.anchor.codes) ? el.anchor.codes[0] : null);

function elementFor(elements, { system, code }) {
  const found = (elements || []).filter((el) => { const a = anchorOf(el); return a && a.system === system && a.code === code; });
  if (!found.length) throw new S.ValidationError(`no installed element for ${system} ${code}`);
  if (found.length > 1) throw new S.ValidationError(`${found.length} installed elements share ${system} ${code}; cannot tell which one this is`);
  return found[0];
}

async function prepareExtracted(client, user, { patientId, encounterId, observation, elements } = {}) {
  if (!observation || typeof observation !== 'object') throw new S.ValidationError('an observation is required');
  if (observation.status !== 'final') throw new S.ValidationError(`status "${observation.status}" is not accepted yet; only "final"`);
  const element = elementFor(elements, observation);
  const field = fieldFor(element);
  if (field.input !== 'number') throw new S.ValidationError(`${field.name}: takes ${field.input === 'none' ? 'no value here' : 'no number'}, so a quantity cannot be recorded`);
  if (observation.unit !== field.unit && observation.unit !== field.unitLabel) throw new S.ValidationError(`${field.name}: unit "${observation.unit}" is not "${field.unit}"; no conversion is done`);
  const prepared = await prepareElement(client, user, { patientId, encounterId, element, value: observation.value, effective: observation.effective, id: observation.id });

  // Same id already stored? (read only after the role and encounter checks above, so a refused role learns nothing)
  let cur = null;
  try { cur = await S.get(client, user, 'Observation', observation.id); } catch (e) { if (!(e instanceof S.NotFoundError)) throw e; }
  if (!cur) return { ...prepared, existing: false };
  const a = cur.json, b = prepared.resources[0];
  const same = cur.patient_id === patientId && a.code.coding[0].code === b.code.coding[0].code && a.code.coding[0].system === b.code.coding[0].system
    && a.valueQuantity && a.valueQuantity.value === b.valueQuantity.value && a.valueQuantity.code === b.valueQuantity.code
    && Date.parse(a.effectiveDateTime) === Date.parse(b.effectiveDateTime) && a.encounter && a.encounter.reference === b.encounter.reference && cur.status !== 'entered-in-error';
  if (!same) throw new S.ConflictError(`Observation/${observation.id} already exists with other content; send a new id to record a new result`);
  return { resources: [], id: observation.id, provenanceId: null, existing: true };
}

async function writeExtracted(client, user, args = {}) {
  const prepared = await prepareExtracted(client, user, args);
  if (!prepared.existing) await S.createAll(client, user, prepared.resources);   // the coding rules are checked here
  return { id: prepared.id, ...(prepared.provenanceId ? { provenanceId: prepared.provenanceId } : {}), existing: prepared.existing };
}

module.exports = { prepareExtracted, writeExtracted, elementFor };
