'use strict';
// S19.03a (W09): the CapabilityStatement of our EMR as a FHIR R4 server. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
// It states only what is built. Today: read and search of the six types of D-19b, and of QuestionnaireResponse (S20.04d4c2) (search parameters from search.js). SMART (S19.09) and write are not claimed, so they are not listed.
const FHIR_VERSION = '4.0.1';
const FHIR_TYPES = Object.freeze(['Patient', 'Encounter', 'Condition', 'Observation', 'MedicationRequest', 'AllergyIntolerance']);   // D-19b: the tier 1 baseline (the adapter and tier 1 check use this list)
// S20.04d4c2: also served, read and search only, because VCF $populate reads QuestionnaireResponse (tier 2). Not part of tier 1.
const FHIR_EXTRA_TYPES = Object.freeze(['QuestionnaireResponse']);
const SERVED_TYPES = Object.freeze([...FHIR_TYPES, ...FHIR_EXTRA_TYPES]);
const DATE = '2026-12-14';
const { searchParamsOf, includesOf } = require('./search');
const SP_TYPE = { patient: 'reference', _id: 'token', code: 'token' };

// `types` is a list of {type, interactions: ['read', ...]}; the default is what is built now.
// `smart` (optional) is { tokenUrl }: the instance also accepts a SMART bearer token (S19.09c) and says where to get one.
function capabilityStatement({ types = SERVED_TYPES.map((t) => ({ type: t, interactions: ['read', 'search-type'] })), smart } = {}) {
  return {
    resourceType: 'CapabilityStatement',
    status: 'draft',
    experimental: true,
    date: DATE,
    publisher: 'Vibe Rounds (prototype)',
    kind: 'instance',
    description: 'PROTOTYPE. Synthetic data only. Not for clinical use. Reads over the EMR resource store, and one write: a transaction Bundle of Observation PUT entries (POST /api/fhir). Every call is permission checked and audited. ' + (smart
        ? 'A call needs a signed-in session or a SMART Backend Services access token (reads need r or s scopes; the one write needs the scope system/Observation.c; the token\'s scopes and the client\'s role both apply). No app launch yet.'
        : 'Every call needs a signed-in session. No SMART on FHIR yet.'),
    software: { name: 'Vibe Rounds EMR (FHIR edition)', version: '0.0.0' },
    implementation: { description: 'Vibe Rounds EMR prototype' },
    fhirVersion: FHIR_VERSION,
    format: ['application/fhir+json', 'json'],
    rest: [{
      mode: 'server',
      interaction: [{ code: 'transaction', documentation: 'POST /api/fhir: a transaction Bundle of Observation PUT entries (VCF $extract), doctor or nurse (a signed-in session, or a token with system/Observation.c), all or none. Not batch; no other type. Each PUT is part of the transaction only: a stand-alone update (PUT Observation/<id>) is not built, so `update` is not claimed.' }],
      documentation: 'Identified records. A signed-in session cookie is required; the role decides which types can be read. Records entered in error are not returned (410).',
      security: smart
        ? { cors: false, description: 'Session cookie (HttpOnly) or a SMART Backend Services bearer token (client_credentials, signed JWT, system/ scopes: r and s to read and search, and system/Observation.c alone to send the $extract transaction; no other write).',
            service: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/restful-security-service', code: 'SMART-on-FHIR' }] }],
            extension: [{ url: 'http://fhir-registry.smarthealthit.org/StructureDefinition/oauth-uris', extension: [{ url: 'token', valueUri: smart.tokenUrl }] }] }
        : { description: 'Session cookie (HttpOnly). SMART on FHIR is not built (S19.09).' },
      resource: types.map(({ type, interactions }) => ({
        type,
        interaction: interactions.map((code) => ({ code })),
        versioning: 'versioned',
        searchInclude: interactions.includes('search-type') && includesOf(type).length ? includesOf(type) : undefined,
        searchParam: interactions.includes('search-type') ? searchParamsOf(type).map((name) => ({ name, type: SP_TYPE[name] })) : undefined,
      })),
    }],
  };
}

module.exports = { capabilityStatement, FHIR_TYPES, FHIR_EXTRA_TYPES, SERVED_TYPES, FHIR_VERSION };
