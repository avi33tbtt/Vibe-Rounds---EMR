'use strict';
// S19.03c (W09): FHIR search parameters for the read layer. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
// parseSearch(type, query) -> { ok: true, patient, code, count, offset } or { ok: false, problems: [words] }
// Supported (and listed in the CapabilityStatement only because they are built): `patient` (every type except Patient), `_id` (Patient only),
// `code` (Condition, Observation, AllergyIntolerance, MedicationRequest), `_count` (1 to 100, default 20), `_offset` (paging).
// An unknown or repeated parameter is refused in words, never ignored: a silently ignored filter would return more of a chart than was asked for.
const DEFAULT_COUNT = 20, MAX_COUNT = 100;
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const CODE_PATH = Object.freeze({ Condition: 'code', Observation: 'code', AllergyIntolerance: 'code', MedicationRequest: 'medicationCodeableConcept' });
const PARAMS = (type) => ['_count', '_offset', ...(type === 'Patient' ? ['_id'] : ['patient']), ...(CODE_PATH[type] ? ['code'] : [])];
const searchParamsOf = (type) => PARAMS(type).filter((p) => p !== '_count' && p !== '_offset');
// S19.05: the one `_include` accepted. The Case and Cohort connectors ask for it by default. Our EMR keeps the medication code inside MedicationRequest
// (medicationCodeableConcept), so there is no Medication resource to add: the answer is the same with it or without it, and nothing is silently missing.
const INCLUDES = Object.freeze({ MedicationRequest: ['MedicationRequest:medication'] });
const includesOf = (type) => INCLUDES[type] || [];

function parseSearch(type, query) {
  const problems = [], q = query || {}, allowed = new Set(PARAMS(type));
  for (const [k, v] of Object.entries(q)) {
    if (k === '_include' && includesOf(type).length) { if (!includesOf(type).includes(v)) problems.push(`"_include" for ${type} can only be ${includesOf(type).join(', ')}`); }
    else if (!allowed.has(k)) problems.push(`the search parameter "${String(k).slice(0, 40)}" is not supported for ${type} (supported: ${PARAMS(type).join(', ')})`);
    else if (typeof v !== 'string') problems.push(`"${k}" must be given once, as a single value`);
  }
  if (problems.length) return { ok: false, problems };
  const out = { ok: true, patient: null, id: null, code: null, count: DEFAULT_COUNT, offset: 0 };
  const idOf = (v) => (/^Patient\//.test(v) ? v.slice(8) : v);
  if (q.patient !== undefined) { const id = idOf(q.patient); if (ID.test(id)) out.patient = id; else problems.push('"patient" must be a patient id, or Patient/<id>'); }
  if (q._id !== undefined) { if (ID.test(q._id)) out.id = q._id; else problems.push('"_id" must be 1 to 64 letters, digits, "-" or "."'); }
  if (q.code !== undefined) {
    const m = /^(?:([^|]{1,200})?\|)?([^|]{1,200})$/.exec(q.code);        // code, system|code, or |code (no system)
    if (m && !/[\u0000-\u001f]/.test(q.code)) out.code = { system: m[1] || null, anySystem: !q.code.includes('|'), code: m[2] };
    else problems.push('"code" must be code, system|code or |code');
  }
  const num = (name, def, min, max) => {
    if (q[name] === undefined) return def;
    if (!/^[0-9]{1,9}$/.test(q[name]) || Number(q[name]) < min || Number(q[name]) > max) { problems.push(`"${name}" must be a whole number from ${min} to ${max}`); return def; }
    return Number(q[name]);
  };
  out.count = num('_count', DEFAULT_COUNT, 1, MAX_COUNT);
  out.offset = num('_offset', 0, 0, 1000000);
  return problems.length ? { ok: false, problems } : out;
}

module.exports = { parseSearch, searchParamsOf, includesOf, CODE_PATH, DEFAULT_COUNT, MAX_COUNT };
