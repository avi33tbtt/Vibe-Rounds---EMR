'use strict';
// S14.02: reads elements, relation sets, trajectories and packs from a Marketplace folder. PROTOTYPE. Synthetic data only. Not for clinical use.
//   installContent(from, to) verifies everything first, then writes a pinned copy and installed.json. Any fault: nothing changes.
//   loadInstalled(to)        reads the pinned copy and verifies it again.
// Checksums catch a changed file, not a changed index: the folder itself must come from a source you trust (no signature check).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const TYPES = ['encyclopedia-element', 'relation-set', 'trajectory-definition'];
const PACK_PARTS = { elements: 'encyclopedia-element', relations: 'relation-set', pathways: 'trajectory-definition' };
const RECORD = 'installed.json';
const MAX_BYTES = 1000000;

class ContentError extends Error {}
const fail = (m) => { throw new ContentError(m); };
const sha = (buf) => 'sha256:' + crypto.createHash('sha256').update(buf).digest('hex');
const safePath = (p) => typeof p === 'string' && p !== RECORD && !path.isAbsolute(p) && !p.includes('\\') && !p.split('/').some((s) => s === '' || s === '.' || s === '..');

// The bytes that are checked are the bytes that are kept, so a file cannot change in between.
function read(root, rel) {
  if (!safePath(rel)) fail('unsafe path: ' + rel);
  let real;
  try { real = fs.realpathSync(path.join(root, rel)); } catch { fail('missing file: ' + rel); }
  if (!real.startsWith(fs.realpathSync(root) + path.sep)) fail('file is outside the folder: ' + rel);
  const stat = fs.statSync(real);
  if (!stat.isFile() || stat.size > MAX_BYTES) fail('not a file, or too large: ' + rel);
  return fs.readFileSync(real);
}

const parse = (buf, name) => { try { return JSON.parse(buf.toString('utf8')); } catch { return fail('not JSON: ' + name); } };

function entriesOf(root, rel, format) {
  const list = parse(read(root, rel), rel);
  if (list.format !== format || !Array.isArray(list.entries)) fail(rel + ': expected format ' + format);
  return list.entries;
}

function verified(root, entry) {
  const buf = read(root, entry.path);
  if (sha(buf) !== entry.checksum) fail('checksum does not match: ' + entry.path);
  return buf;
}

function collect(from) {
  const items = new Map();                                 // "type|id|version" -> item
  const add = (type, e, buf) => items.set([type, e.id, e.version].join('|'),
    { type, id: e.id, version: e.version, status: e.status, ...(e.title ? { title: e.title } : {}), path: e.path, checksum: e.checksum, buf, json: parse(buf, e.path) });

  for (const e of entriesOf(from, 'encyclopedia/index.json', 'vibe-encyclopedia/1')) {
    if (TYPES.includes(e.type)) add(e.type, e, verified(from, e));
  }
  const installList = entriesOf(from, 'install-list.json', 'vibe-market-install-list/1');
  // A relation set or trajectory named in both lists must be the same file in both.
  for (const e of installList) {
    const type = e.kind === 'relation' ? 'relation-set' : (e.kind === 'pathway' && String(e.path).startsWith('encyclopedia/') ? 'trajectory-definition' : null);
    if (!type) continue;
    const item = items.get([type, e.id, e.version].join('|'));
    if (!item || item.path !== e.path || item.checksum !== e.checksum) fail('install-list.json and the encyclopedia index disagree: ' + e.id);
  }
  // Older-format pathways: the engine needs only their name and version, to say which one a relation points at.
  for (const e of installList.filter((x) => x.kind === 'pathway' && String(x.path).startsWith('artefacts/'))) add('pathway', e, verified(from, e));
  for (const e of installList.filter((x) => x.kind === 'pack')) {
    add('pack', e, verified(from, e));
    const parts = items.get(['pack', e.id, e.version].join('|')).json.parts || {};
    for (const [group, type] of Object.entries(PACK_PARTS)) {
      for (const part of parts[group] || []) {
        // A pathway part may be a Case app or ccis-market pathway, which the EMR does not use.
        if (type === 'trajectory-definition' && (part.version === 'unversioned' ||
          installList.some((x) => x.kind === 'pathway' && x.id === part.id && x.version === part.version && !String(x.path).startsWith('encyclopedia/')))) continue;
        const item = items.get([type, part.id, part.version].join('|'));
        if (!item || item.checksum !== part.checksum) fail(`pack ${e.id}: ${type} ${part.id} ${part.version} is missing or changed`);
      }
    }
  }
  if (!items.size) fail('no content found');
  return [...items.values()];
}

function installContent(from, to) {
  const items = collect(from);                             // everything is checked before anything is written
  if (fs.existsSync(to) && !fs.existsSync(path.join(to, RECORD)) && fs.readdirSync(to).length) fail('target folder is not empty and holds no installed content: ' + to);
  const tmp = to + '.new', old = to + '.old';
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const item of items) {
    const file = path.join(tmp, item.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, item.buf);
  }
  const record = { format: 'emr-installed-content/1', installedAt: new Date().toISOString(),
    entries: items.map(({ buf, json, ...e }) => e) };
  fs.writeFileSync(path.join(tmp, RECORD), JSON.stringify(record, null, 2) + '\n');
  fs.rmSync(old, { recursive: true, force: true });
  if (fs.existsSync(to)) fs.renameSync(to, old);
  fs.renameSync(tmp, to);
  fs.rmSync(old, { recursive: true, force: true });
  return record;
}

function loadInstalled(dir) {
  let buf;
  try { buf = fs.readFileSync(path.join(dir, RECORD)); } catch { fail('no installed content in ' + dir); }
  const record = parse(buf, RECORD);
  if (record.format !== 'emr-installed-content/1' || !Array.isArray(record.entries)) fail(RECORD + ' is not an installed record');
  return record.entries.map((e) => ({ ...e, json: parse(verified(dir, e), e.path) }));
}

module.exports = { installContent, loadInstalled, collect, ContentError };
