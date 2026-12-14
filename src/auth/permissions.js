'use strict';
// S2.02a (E1.2): who may do what. Pure data and one function, no database, no network.
// Deny by default: an unknown role, action or resource type is refused.
// Roles come from PLAN section 6: admin, doctor, nurse, lab, viewer.
// PROTOTYPE. Synthetic data only. Not for clinical use. Roles are a working proposal, not clinically reviewed.

const ROLES = Object.freeze(['admin', 'doctor', 'nurse', 'lab', 'viewer']);
const ACTIONS = Object.freeze(['read', 'create', 'amend', 'mark_error', 'acknowledge']);
// amend = write a new version; mark_error = write a new version with status entered-in-error (S2.01).
// acknowledge = sign off a result (E4.5).

const DIRECTORY = ['Practitioner', 'Organization']; // not about one patient; kept by the admin
const CLINICAL = [
  'Patient', 'Condition', 'Observation', 'DiagnosticReport', 'ServiceRequest', 'MedicationRequest',
  'MedicationStatement', 'AllergyIntolerance', 'Encounter', 'Procedure', 'Immunization',
  'DocumentReference', 'QuestionnaireResponse', 'Provenance'];
const TYPES = Object.freeze([...CLINICAL, ...DIRECTORY]);

const ADMIN_PERMISSIONS = Object.freeze(['users.manage', 'audit.read', 'feed.status']);

// Provenance is only ever added, never changed, so it has no amend or mark_error for anyone.
const WRITABLE = (list) => list.filter(t => t !== 'Provenance');

const RULES = {
  // The admin runs accounts and reads the audit log; no access to clinical content (separation of duties).
  admin: {
    read: DIRECTORY, create: DIRECTORY, amend: DIRECTORY, mark_error: DIRECTORY, acknowledge: [],
    admin: ADMIN_PERMISSIONS,
  },
  doctor: {
    read: TYPES, create: CLINICAL, amend: WRITABLE(CLINICAL), mark_error: WRITABLE(CLINICAL),
    acknowledge: ['Observation', 'DiagnosticReport'], admin: [],
  },
  // A nurse records care and vitals; does not diagnose, order or prescribe.
  nurse: {
    read: TYPES,
    create: ['Patient', 'Observation', 'Encounter', 'AllergyIntolerance', 'Immunization', 'Procedure',
      'DocumentReference', 'QuestionnaireResponse', 'Provenance'],
    amend: ['Patient', 'Observation', 'Encounter', 'AllergyIntolerance', 'Immunization', 'Procedure',
      'DocumentReference', 'QuestionnaireResponse'],
    mark_error: ['Patient', 'Observation', 'Encounter', 'AllergyIntolerance', 'Immunization', 'Procedure',
      'DocumentReference', 'QuestionnaireResponse'],
    acknowledge: [], admin: [],
  },
  // Lab staff see what they need to report results, and write results only.
  lab: {
    read: ['Patient', 'Observation', 'DiagnosticReport', 'ServiceRequest', ...DIRECTORY],
    create: ['Observation', 'DiagnosticReport', 'Provenance'],
    amend: ['Observation', 'DiagnosticReport'],
    mark_error: ['Observation', 'DiagnosticReport'],
    acknowledge: [], admin: [],
  },
  viewer: { read: TYPES, create: [], amend: [], mark_error: [], acknowledge: [], admin: [] },
};

function deepFreeze(o) {
  Object.values(o).forEach(v => { if (v && typeof v === 'object') deepFreeze(v); });
  return Object.freeze(o);
}
deepFreeze(RULES);

// Is `role` allowed to do `action` to a resource of `type`?
function can(role, action, type) {
  if (!Object.hasOwn(RULES, role) || !ACTIONS.includes(action) || !TYPES.includes(type)) return false;
  return RULES[role][action].includes(type);
}

// Is `role` allowed an administration permission (users.manage, audit.read, feed.status)?
function canAdmin(role, permission) {
  if (!Object.hasOwn(RULES, role) || !ADMIN_PERMISSIONS.includes(permission)) return false;
  return RULES[role].admin.includes(permission);
}

// S4.07b (owner chose option C, 2026-12-09): coding permissions. They are not about a resource type, so they are named permissions.
// The formulary holds product names only (the admin may read it); the Needs coding queue shows clinical text, so the admin may not.
// Only a doctor reviews: formulary review and queue decisions.
const CODING_PERMISSIONS = Object.freeze(['coding.formulary.read', 'coding.queue.read', 'coding.review']);
const CODING_RULES = deepFreeze({
  'coding.formulary.read': ['admin', 'doctor', 'nurse'],
  'coding.queue.read': ['doctor', 'nurse'],
  'coding.review': ['doctor'],
});

// Is `role` allowed a coding permission? Deny by default.
function canCoding(role, permission) {
  if (!ROLES.includes(role) || !CODING_PERMISSIONS.includes(permission)) return false;
  return CODING_RULES[permission].includes(role);
}

// S5.07d2: only a doctor saves a reviewed form into the record. Deny by default.
const canSaveForm = (role) => role === 'doctor';

// S5.08a: downloading one patient's case as a FHIR Bundle file. Same roles as asking VCF for suggestions. Deny by default.
const canExportCase = (role) => role === 'doctor' || role === 'nurse';

// S8.12a (E7.1): downloading one patient's whole chart as an identified FHIR Bundle. Doctor only (more than the case file, which is four types). Deny by default.
const canExportChart = (role) => role === 'doctor';

// S8.12c3 (E7.1): staging a FHIR Bundle for import. Doctor only. Staging creates no record; accepting an item (S8.12d) is a separate step. Deny by default.
const canImportChart = (role) => role === 'doctor';

// S12.10b: filling a suggested pathway and saving the answers. Doctor and nurse. Deny by default.
const canFillPathway = (role) => role === 'doctor' || role === 'nurse';

// S14.07: what to capture in an encounter. The roles that record it.
const canReadContext = (role) => role === 'doctor' || role === 'nurse';

// S18.03: the Marketplace tab (items, sync, install, uninstall). Permission `market:admin`: admin only. Doctor, nurse, lab and viewer are refused. Deny by default.
const MARKET_PERMISSIONS = Object.freeze(['market:admin']);
const canMarketAdmin = (role) => role === 'admin';

module.exports = { canMarketAdmin, MARKET_PERMISSIONS, canReadContext, canFillPathway, canSaveForm, canExportCase, canExportChart, canImportChart, ROLES, ACTIONS, TYPES, ADMIN_PERMISSIONS, CODING_PERMISSIONS, can, canAdmin, canCoding };
