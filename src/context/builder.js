'use strict';
// S14.05: the patient's current resources -> the facts the engine reads. Pure. PROTOTYPE. Synthetic data only. Not for clinical use.
//   buildContext(bundle, { patientId, asOf }) -> VCF's context (vendor/vcf/src/runtime/context.js)
// The resolver is VCF's own, unchanged, so both read a record the same way (O-2).
// The bundle comes from buildPatientBundle (src/vcf/bundle.js): the EMR marks "entered in error" on the stored row, not inside the
// resource, so records marked that way are left out there, before they reach this function.
const { resolveContext } = require('../../vendor/vcf/src/runtime/context');

function buildContext(bundle, { patientId, asOf } = {}) {
  if (!patientId || !asOf) throw new TypeError('patientId and asOf are required');
  return resolveContext(bundle, { patientId, asOf });
}

module.exports = { buildContext };
