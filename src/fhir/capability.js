'use strict';
// S19.03a (W09): the CapabilityStatement of our EMR as a FHIR R4 server. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
// It states only what is built. Today: read and search of the six types of D-19b (search parameters from search.js). SMART (S19.09) and write are not claimed, so they are not listed.
const FHIR_VERSION = '4.0.1';
const FHIR_TYPES = Object.freeze(['Patient', 'Encounter', 'Condition', 'Observation', 'MedicationRequest', 'AllergyIntolerance']);   // D-19b
const DATE = '2026-12-14';
const { searchParamsOf } = require('./search');
const SP_TYPE = { patient: 'reference', _id: 'token', code: 'token' };

// `types` is a list of {type, interactions: ['read', ...]}; the default is what is built now.
function capabilityStatement({ types = FHIR_TYPES.map((t) => ({ type: t, interactions: ['read', 'search-type'] })) } = {}) {
  return {
    resourceType: 'CapabilityStatement',
    status: 'draft',
    experimental: true,
    date: DATE,
    publisher: 'Vibe Rounds (prototype)',
    kind: 'instance',
    description: 'PROTOTYPE. Synthetic data only. Not for clinical use. Reads over the EMR resource store; every call needs a signed-in session, is permission checked and audited. No SMART on FHIR yet.',
    software: { name: 'Vibe Rounds EMR (FHIR edition)', version: '0.0.0' },
    implementation: { description: 'Vibe Rounds EMR prototype' },
    fhirVersion: FHIR_VERSION,
    format: ['application/fhir+json', 'json'],
    rest: [{
      mode: 'server',
      documentation: 'Identified records. A signed-in session cookie is required; the role decides which types can be read. Records entered in error are not returned (410).',
      security: { description: 'Session cookie (HttpOnly). SMART on FHIR is not built (S19.09).' },
      resource: types.map(({ type, interactions }) => ({
        type,
        interaction: interactions.map((code) => ({ code })),
        versioning: 'versioned',
        searchParam: interactions.includes('search-type') ? searchParamsOf(type).map((name) => ({ name, type: SP_TYPE[name] })) : undefined,
      })),
    }],
  };
}

module.exports = { capabilityStatement, FHIR_TYPES, FHIR_VERSION };
