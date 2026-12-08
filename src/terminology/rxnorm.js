'use strict';
// S2.06c: loader for an RxNorm release (rrf/RXNCONSO.RRF) (E2.2). PROTOTYPE. Not for clinical use.
//   loadRxnorm(dirOrFile, {version}) -> Promise<catalog>   (same lookup / search / all / size as src/terminology/index.js)
// The release is YOUR OWN copy: read from disk, never committed (terminology/licensed/ is git-ignored, NOTICE.md).
// RXNCONSO.RRF is pipe separated, no header, a trailing pipe on each line. Columns used by position:
//   0 RXCUI, 1 LAT, 11 SAB, 12 TTY, 14 STR, 16 SUPPRESS.
// Kept: SAB=RXNORM, LAT=ENG, SUPPRESS=N, and term types for ingredients (IN, PIN, MIN) and clinical drugs (SCD, SBD, GPCK, BPCK).
// One catalog entry per RXCUI. Display = the string of the best term type (SCD, SBD, GPCK, BPCK, IN, MIN, PIN, in that order); every
// other kept string stays searchable. Version: a path part like RxNorm_full_12062026 (rxnorm-12062026), or opts.version, else rxnorm-unknown.
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { makeCatalog, TerminologyError } = require('./index');
const rules = require('../../contracts/coding-rules.json');

const TTY_ORDER = ['SCD', 'SBD', 'GPCK', 'BPCK', 'IN', 'MIN', 'PIN'];

function resolveFile(p) {
  if (typeof p !== 'string' || !p) throw new TerminologyError('rxnorm-path-missing', 'no RxNorm path given: pass your own RXNCONSO.RRF or the release folder that holds it (never committed; terminology/licensed/ is git-ignored)');
  if (!fs.existsSync(p)) throw new TerminologyError('rxnorm-path-missing', `RxNorm path not found: ${p}. Supply your own RxNorm release; this repo does not ship one.`);
  if (fs.statSync(p).isFile()) return p;
  const hits = [];
  (function walk(d, depth) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory() && depth < 4) walk(f, depth + 1);
      else if (e.isFile() && e.name === 'RXNCONSO.RRF') hits.push(f);
    }
  })(p, 0);
  if (!hits.length) throw new TerminologyError('rxnorm-files-missing', `no RXNCONSO.RRF found under ${p}`);
  return hits.sort()[0];
}

async function loadRxnorm(p, opts = {}) {
  const file = resolveFile(p);
  const fromPath = (String(file).match(/rxnorm[_-](?:[a-z]+[_-])*(\d{8})/i) || [])[1];
  const version = typeof opts.version === 'string' && opts.version ? opts.version : (fromPath ? `rxnorm-${fromPath}` : 'rxnorm-unknown');
  const byCui = new Map();
  let lines = 0;
  const rl = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity });
  for await (const raw of rl) {
    const line = raw.replace(/^\uFEFF/, '');
    if (!line) continue;
    lines++;
    const f = line.split('|');
    if (f.length < 17) throw new TerminologyError('rxnorm-bad-file', `RXNCONSO.RRF line ${lines} has ${f.length} fields; expected 17 or more (pipe separated)`);
    if (f[11] !== 'RXNORM' || f[1] !== 'ENG' || f[16] !== 'N' || !TTY_ORDER.includes(f[12]) || !f[14] || !f[0]) continue;
    const e = byCui.get(f[0]) || { terms: [] };
    if (!e.terms.some(t => t.str === f[14] && t.tty === f[12])) e.terms.push({ tty: f[12], str: f[14] });
    byCui.set(f[0], e);
  }
  const records = [];
  for (const [code, e] of byCui) {
    const rank = t => TTY_ORDER.indexOf(t.tty);
    const sorted = e.terms.slice().sort((a, b) => rank(a) - rank(b));   // stable: file order inside a term type
    const display = sorted[0].str;
    records.push({ system: rules.systems.rxnorm.uri, code, display, synonyms: sorted.slice(1).map(t => t.str).filter(s => s !== display), version, status: 'verified' });
  }
  if (!records.length) throw new TerminologyError('rxnorm-empty', `no usable RxNorm ingredient or clinical drug terms in ${file}`);
  return makeCatalog(records, `rxnorm:${version}`);
}

module.exports = { loadRxnorm };
