'use strict';
// S2.06a: loader for a SNOMED CT RF2 Snapshot release (E2.2). PROTOTYPE. Not for clinical use.
//   loadRf2(dir) -> Promise<catalog>   (same lookup / search / all / size as src/terminology/index.js)
// The release is YOUR OWN licensed copy: read from disk, never committed (terminology/licensed/ is git-ignored, NOTICE.md).
// Reads the Snapshot Concept and Description files line by line (a full release is too big to read whole).
// Only active concepts with an active description are kept. Display = first synonym, else the fully specified name without its
// "(semantic tag)". Version = rf2-YYYYMMDD from the Concept file name. Status = verified (it comes from a real release).
// Delta and Full files are refused: a Snapshot is the one file set that holds the current state and nothing else.
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { makeCatalog, TerminologyError } = require('./index');
const rules = require('../../contracts/coding-rules.json');

const FSN = '900000000000003001', SYNONYM = '900000000000013009';

function findFiles(dir, prefix) {
  const hits = [];
  (function walk(d, depth) {
    for (const n of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, n.name);
      if (n.isDirectory() && depth < 5) walk(p, depth + 1);
      else if (n.isFile() && n.name.startsWith(prefix) && n.name.endsWith('.txt')) hits.push(p);
    }
  })(dir, 0);
  return hits.sort();
}

async function eachRow(file, fn) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity });
  let first = true;
  for await (const line of rl) { if (first) { first = false; continue; } if (line) fn(line.split('\t')); }
}

async function loadRf2(dir) {
  if (typeof dir !== 'string' || !dir) throw new TerminologyError('rf2-path-missing', 'no RF2 path given: pass the folder of your own licensed SNOMED CT release (it is never committed; terminology/licensed/ is git-ignored)');
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new TerminologyError('rf2-path-missing', `RF2 folder not found: ${dir}. Supply your own licensed SNOMED CT release; this repo does not ship one.`);
  const concepts = findFiles(dir, 'sct2_Concept_Snapshot'), descs = findFiles(dir, 'sct2_Description_Snapshot');
  if (!concepts.length || !descs.length) {
    const other = findFiles(dir, 'sct2_Concept_').length || findFiles(dir, 'sct2_Description_').length;
    throw new TerminologyError('rf2-files-missing', other
      ? `only Delta or Full RF2 files under ${dir}; load the Snapshot release (sct2_Concept_Snapshot_*.txt and sct2_Description_Snapshot-*_*.txt)`
      : `no sct2_Concept_Snapshot_*.txt and sct2_Description_Snapshot-*_*.txt files under ${dir}`);
  }
  const conceptFile = concepts[concepts.length - 1];
  const date = (conceptFile.match(/(\d{8})\.txt$/) || [])[1];
  const version = date ? `rf2-${date}` : 'rf2-unknown';

  const sameRelease = date ? descs.filter(f => f.endsWith(`_${date}.txt`)) : [];
  const descFiles = sameRelease.length ? sameRelease : descs;     // an older release in the same folder is never mixed in
  const active = new Set();
  await eachRow(conceptFile, r => { if (r[2] === '1') active.add(r[0]); });
  const byConcept = new Map();
  for (const f of descFiles) {
    await eachRow(f, r => {
      if (r[2] !== '1' || !active.has(r[4])) return;
      const e = byConcept.get(r[4]) || { fsn: null, syn: [] };
      if (r[6] === FSN) e.fsn = r[7]; else if (r[6] === SYNONYM && !e.syn.includes(r[7])) e.syn.push(r[7]);
      byConcept.set(r[4], e);
    });
  }
  const records = [];
  for (const [code, e] of byConcept) {
    const display = e.syn[0] || (e.fsn ? e.fsn.replace(/\s*\([^)]*\)$/, '') : null);
    if (!display) continue;
    records.push({ system: rules.systems.snomed.uri, code, display, synonyms: [...e.syn.slice(1), ...(e.fsn ? [e.fsn] : [])], version, status: 'verified' });
  }
  if (!records.length) throw new TerminologyError('rf2-empty', `no active concepts with descriptions found under ${dir}`);
  return makeCatalog(records, `snomed-rf2:${version}`);
}

module.exports = { loadRf2 };
