'use strict';
// S2.06b: loader for a LOINC release (Loinc.csv) (E2.2). PROTOTYPE. Not for clinical use.
//   loadLoinc(dirOrFile) -> Promise<catalog>   (same lookup / search / all / size as src/terminology/index.js)
// The release is YOUR OWN licensed copy: read from disk, never committed (terminology/licensed/ is git-ignored, NOTICE.md).
// Columns used: LOINC_NUM, LONG_COMMON_NAME, COMPONENT, STATUS, SHORTNAME (read by header name, any order).
// Display = LONG_COMMON_NAME, else SHORTNAME, else COMPONENT. SHORTNAME and COMPONENT stay searchable.
// DEPRECATED and DISCOURAGED codes are skipped (a lab must not pick them). Fields may be quoted, with "" and embedded newlines.
// Version: a bare Loinc.csv has no release id, so it is read from a path part like Loinc_2.77 (loinc-2.77), or passed as opts.version,
// else loinc-unknown. Status = verified (it comes from a real release).
const fs = require('fs');
const path = require('path');
const { makeCatalog, TerminologyError } = require('./index');
const rules = require('../../contracts/coding-rules.json');

const SKIP = new Set(['DEPRECATED', 'DISCOURAGED']);

// Small CSV reader (RFC 4180): quoted fields, "" escape, CRLF or LF, newlines inside quotes. Streams by chunk.
function* parseCsv(text) {
  let row = [], field = '', q = false, i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } q = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { q = true; i++; }
    else if (c === ',') { row.push(field); field = ''; i++; }
    else if (c === '\r') { i++; }
    else if (c === '\n') { row.push(field); field = ''; if (row.length > 1 || row[0] !== '') yield row; row = []; i++; }
    else { field += c; i++; }
  }
  if (q) throw new TerminologyError('loinc-bad-csv', 'Loinc.csv has an unclosed quote');
  if (field !== '' || row.length) { row.push(field); if (row.length > 1 || row[0] !== '') yield row; }
}

function resolveFile(p) {
  if (typeof p !== 'string' || !p) throw new TerminologyError('loinc-path-missing', 'no LOINC path given: pass your own licensed Loinc.csv or the folder that holds it (never committed; terminology/licensed/ is git-ignored)');
  if (!fs.existsSync(p)) throw new TerminologyError('loinc-path-missing', `LOINC path not found: ${p}. Supply your own licensed LOINC release; this repo does not ship one.`);
  if (fs.statSync(p).isFile()) return p;
  const hits = [];
  (function walk(d, depth) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory() && depth < 4) walk(f, depth + 1);
      else if (e.isFile() && e.name === 'Loinc.csv') hits.push(f);
    }
  })(p, 0);
  if (!hits.length) throw new TerminologyError('loinc-files-missing', `no Loinc.csv found under ${p}`);
  return hits.sort()[0];
}

async function loadLoinc(p, opts = {}) {
  const file = resolveFile(p);
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const rows = parseCsv(text);
  const head = rows.next();
  if (head.done) throw new TerminologyError('loinc-empty', `${file} is empty`);
  const col = {}; head.value.forEach((h, i) => { col[h.trim()] = i; });
  for (const need of ['LOINC_NUM', 'STATUS']) {
    if (col[need] === undefined) throw new TerminologyError('loinc-columns-missing', `Loinc.csv has no ${need} column (found: ${head.value.join(', ')})`);
  }
  if (col.LONG_COMMON_NAME === undefined && col.SHORTNAME === undefined && col.COMPONENT === undefined) {
    throw new TerminologyError('loinc-columns-missing', 'Loinc.csv has none of LONG_COMMON_NAME, SHORTNAME, COMPONENT');
  }
  const get = (r, name) => (col[name] === undefined ? '' : (r[col[name]] || '').trim());
  const fromPath = (String(file).match(/loinc[_-]?v?(\d+\.\d+)/i) || [])[1];
  const version = typeof opts.version === 'string' && opts.version ? opts.version : (fromPath ? `loinc-${fromPath}` : 'loinc-unknown');
  const records = [];
  for (const r of rows) {
    const code = get(r, 'LOINC_NUM');
    if (!code || SKIP.has(get(r, 'STATUS').toUpperCase())) continue;
    const long = get(r, 'LONG_COMMON_NAME'), short = get(r, 'SHORTNAME'), comp = get(r, 'COMPONENT');
    const display = long || short || comp;
    if (!display) continue;
    const synonyms = [short, comp].filter(s => s && s !== display);
    records.push({ system: rules.systems.loinc.uri, code, display, synonyms, version, status: 'verified' });
  }
  if (!records.length) throw new TerminologyError('loinc-empty', `no usable (non-deprecated) LOINC codes in ${file}`);
  return makeCatalog(records, `loinc:${version}`);
}

module.exports = { loadLoinc, parseCsv };
