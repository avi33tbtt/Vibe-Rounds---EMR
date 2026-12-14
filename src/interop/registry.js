'use strict';
// S27.02 (W157): the registry of FHIR sources: one version-controlled JSON config per source in a folder (registry/). Pure apart from reading that folder.
// PROTOTYPE. Synthetic data only. Not for clinical use. A config describes a source; it connects to nothing and holds no secret.
// loadSources(dir) -> { sources: Map(source_id -> config), problems: [words] }. A bad file is refused whole and named; the others still load.
// The schema is closed: an unknown field is refused, so a misspelt field is never silently ignored.
const fs = require('node:fs');
const path = require('node:path');

const ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const RESOURCE = /^[A-Z][A-Za-z]{1,63}$/;
const FHIR_VERSIONS = Object.freeze(['4.0.1']);
const AUTH_TYPES = Object.freeze(['none', 'bearer', 'basic', 'client-secret', 'smart-backend', 'custom-headers']);
const INTERACTIONS = Object.freeze(['read', 'search-type']);
const TERMINOLOGY = Object.freeze(['snomed', 'loinc', 'rxnorm', 'ucum', 'cvx', 'local']);      // the system keys of contracts/coding-rules.json
const FIELDS = Object.freeze(['source_id', 'name', 'fhir_version', 'base_url', 'profiles', 'terminology', 'capabilities', 'auth', 'verified', 'notes']);

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max) => typeof v === 'string' && !!v.trim() && v.length <= max;
const loopback = (h) => ['localhost', '127.0.0.1', '[::1]'].includes(h);
const unknown = (o, known, at) => Object.keys(o).filter((k) => !known.includes(k)).map((k) => `${at}"${k}" is not a known field`);
const repeated = (a) => new Set(a).size !== a.length;

function urlProblem(u) {
  let x; try { x = new URL(u); } catch { return 'is not a URL'; }
  if (x.username || x.password) return 'must not carry a user name or password';
  if (x.search || x.hash) return 'must not have a query or a fragment';
  if (u.endsWith('/')) return 'must not end with a slash';
  if (x.protocol === 'https:' || (x.protocol === 'http:' && loopback(x.hostname))) return null;
  return 'must be https (http only for localhost, 127.0.0.1 or [::1])';
}

// base_url is either a fixed URL or { env, default? }: the name of the environment variable that holds it on each machine.
function baseProblems(b) {
  if (typeof b === 'string') { const r = urlProblem(b); return r ? [`base_url ${r}`] : []; }
  if (!isObject(b)) return ['base_url must be a URL, or { "env": "NAME", "default": "URL" }'];
  const p = unknown(b, ['env', 'default'], 'base_url.');
  if (typeof b.env !== 'string' || !/^[A-Z][A-Z0-9_]{1,63}$/.test(b.env)) p.push('base_url.env must be an environment variable name');
  if (b.default !== undefined) { const r = typeof b.default === 'string' ? urlProblem(b.default) : 'is not a string'; if (r) p.push(`base_url.default ${r}`); }
  return p;
}

function capabilityProblems(c) {
  if (!isObject(c)) return ['capabilities must be an object with "resources"'];
  const p = unknown(c, ['resources'], 'capabilities.');
  if (!isObject(c.resources) || !Object.keys(c.resources).length) return [...p, 'capabilities.resources must name at least one resource type'];
  for (const [type, list] of Object.entries(c.resources)) {
    if (!RESOURCE.test(type)) p.push(`capabilities.resources: "${type}" is not a resource type name`);
    if (!Array.isArray(list) || !list.length || list.some((i) => !INTERACTIONS.includes(i)) || repeated(list)) p.push(`capabilities.resources.${type} must list ${INTERACTIONS.join(' and/or ')}, each once`);
  }
  return p;
}

function validateSource(s) {
  if (!isObject(s)) return ['the file must hold one JSON object'];
  const p = unknown(s, FIELDS, '');
  if (typeof s.source_id !== 'string' || !ID.test(s.source_id)) p.push('source_id must be 2 to 64 characters: lower case letters, digits, hyphen');
  if (!isText(s.name, 120)) p.push('name is required (up to 120 characters)');
  if (!FHIR_VERSIONS.includes(s.fhir_version)) p.push(`fhir_version must be ${FHIR_VERSIONS.join(' or ')}`);
  p.push(...baseProblems(s.base_url));
  if (!Array.isArray(s.profiles) || s.profiles.some((u) => !isText(u, 300) || !/^https?:\/\/\S+$/.test(u)) || repeated(s.profiles)) p.push('profiles must be a list of canonical profile URLs, each once (an empty list: no profile is claimed)');
  if (!Array.isArray(s.terminology) || !s.terminology.length || s.terminology.some((t) => !TERMINOLOGY.includes(t)) || repeated(s.terminology)) p.push(`terminology must list some of ${TERMINOLOGY.join(', ')}, each once`);
  p.push(...capabilityProblems(s.capabilities));
  // auth holds the type only. Credentials are given at run time and never written here.
  if (!isObject(s.auth)) p.push('auth must be an object with "type"');
  else {
    p.push(...unknown(s.auth, ['type'], 'auth.'));
    if (!AUTH_TYPES.includes(s.auth.type)) p.push(`auth.type must be one of ${AUTH_TYPES.join(', ')}`);
  }
  if (typeof s.verified !== 'boolean') p.push('verified must be true or false (true only after the config was checked against the running server)');
  if (s.notes !== undefined && !isText(s.notes, 1000)) p.push('notes must be text of up to 1000 characters');
  return p;
}

function loadSources(dir) {
  const sources = new Map(), problems = [];
  let files;
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort(); } catch (e) { return { sources, problems: [`cannot read the registry folder: ${e.code || e.message}`] }; }
  for (const f of files) {
    let s;
    try { s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { problems.push(`${f}: not valid JSON`); continue; }
    const p = validateSource(s);
    if (p.length) { problems.push(...p.map((x) => `${f}: ${x}`)); continue; }
    if (f !== s.source_id + '.json') { problems.push(`${f}: the file name must be <source_id>.json`); continue; }
    sources.set(s.source_id, Object.freeze(s));
  }
  return { sources, problems };
}

module.exports = { validateSource, loadSources, AUTH_TYPES, FHIR_VERSIONS };
