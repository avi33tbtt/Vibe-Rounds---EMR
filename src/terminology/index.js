'use strict';
// S2.04b: lookup and ranked text search over the terminology demo subset (terminology/demo-subset.json).
// PROTOTYPE. Synthetic data only. Not for clinical use. Adapted from VCF src/terminology/index.js (no RF2 loader: that is S2.06).
//   lookup(system, code) or lookup("system|code") -> { system, code, display, version, status } | null
//   search(text, { system?, limit? })             -> [concept], ranked: exact term, prefix, all words as prefixes, substring
//   demo()                                        -> the built-in catalog { label, size, lookup, search, all }
// Systems: SNOMED CT, LOINC, RxNorm only. ICD is refused (E-06, contracts/coding-rules.json). Every concept is status "unverified".
const fs = require('fs');
const path = require('path');
const rules = require('../../contracts/coding-rules.json');

class TerminologyError extends Error {
  constructor(code, message) { super(message); this.name = 'TerminologyError'; this.code = code; }
}

const SYSTEM_URIS = [rules.systems.snomed.uri, rules.systems.loinc.uri, rules.systems.rxnorm.uri];
const norm = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

function checkSystem(system) {
  if (SYSTEM_URIS.includes(system)) return;
  const icd = typeof system === 'string' && rules.forbidden.uriPrefixes.some(p => system.startsWith(p));
  throw new TerminologyError(icd ? 'forbidden-system' : 'unknown-system',
    `unknown code system ${JSON.stringify(system)}; supported: ${SYSTEM_URIS.join(', ')}` + (icd ? ' (ICD is never entered or stored: decision E-06)' : ''));
}

// "system|code" -> { system, code } or null (the code may itself hold "|" only after the first one)
function parseId(id) {
  if (typeof id !== 'string') return null;
  const i = id.indexOf('|');
  return i > 0 && i < id.length - 1 ? { system: id.slice(0, i), code: id.slice(i + 1) } : null;
}

function makeCatalog(records, label) {
  const byId = new Map();
  const items = [];
  for (const r of records) {
    const id = `${r.system}|${r.code}`;
    if (byId.has(id)) continue;
    const concept = { system: r.system, code: r.code, display: r.display, version: r.version, status: r.status };
    const entry = { concept, terms: [r.display, ...(r.synonyms || [])].map(norm).filter(Boolean), displayNorm: norm(r.display) };
    byId.set(id, entry); items.push(entry);
  }
  const copy = c => ({ ...c });
  function lookup(a, b) {
    let system = a, code = b;
    if (b === undefined) {
      const p = parseId(a);
      if (!p) { if (typeof a === 'string' && a.includes('|')) checkSystem(a.slice(0, a.indexOf('|'))); return null; }
      system = p.system; code = p.code;
    }
    checkSystem(system);
    const e = byId.get(`${system}|${code}`);
    return e ? copy(e.concept) : null;
  }
  function search(text, opts = {}) {
    const q = norm(text || '');
    if (!q) return [];
    if (opts.system !== undefined) checkSystem(opts.system);
    const limit = Number.isInteger(opts.limit) && opts.limit > 0 ? opts.limit : 20;
    const qWords = q.split(' ');
    const scored = [];
    for (const e of items) {
      if (opts.system && e.concept.system !== opts.system) continue;
      let best = 0;
      for (const t of e.terms) {
        let s = 0;
        if (t === q) s = 100;
        else if (t.startsWith(q)) s = 80;
        else if (qWords.every(w => t.split(' ').some(tw => tw.startsWith(w)))) s = 60;
        else if (t.includes(q)) s = 40;
        if (s > best) best = s;
      }
      if (e.concept.code === String(text).trim()) best = Math.max(best, 100);
      if (best) scored.push({ e, score: best });
    }
    scored.sort((x, y) => y.score - x.score || x.e.displayNorm.localeCompare(y.e.displayNorm) || x.e.concept.code.localeCompare(y.e.concept.code));
    return scored.slice(0, limit).map(s => copy(s.e.concept));
  }
  // entries(): each concept with its normalised search terms, so S2.06d can store a loaded release as it is
  return { label, size: items.length, lookup, search, all: () => items.map(e => copy(e.concept)), entries: () => items.map(e => ({ ...e.concept, terms: [...e.terms] })) };
}

let demoCatalog = null;
function demo() {
  if (demoCatalog) return demoCatalog;
  const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'terminology', 'demo-subset.json'), 'utf8'));
  if (file.format !== 'emr/terminology-demo/1') throw new TerminologyError('bad-demo-file', 'terminology/demo-subset.json has an unknown format');
  for (const c of file.concepts) checkSystem(c.system);
  demoCatalog = makeCatalog(file.concepts.map(c => ({ ...c, version: file.version, status: 'unverified' })), 'demo-subset');
  return demoCatalog;
}

module.exports = { norm, checkSystem, lookup: (...a) => demo().lookup(...a), search: (...a) => demo().search(...a), demo, makeCatalog, TerminologyError, SYSTEM_URIS };
