'use strict';
// S14.02: reads elements, relation sets, trajectories and packs from a Marketplace folder. PROTOTYPE. Synthetic data only. Not for clinical use.
//   installContent(from, to) verifies everything first, then writes a pinned copy and installed.json. Any fault: nothing changes.
//   loadInstalled(to)        reads the pinned copy and verifies it again.
// Checksums catch a changed file, not a changed index: the folder itself must come from a source you trust (no signature check).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { unsupported, NEW_TYPES } = require('./market-capabilities');

// The new v2 types are read so the tab can say why they cannot be installed (S28.02); they are never installed.
const TYPES = ['encyclopedia-element', 'relation-set', 'trajectory-definition', ...NEW_TYPES];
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

// S25.03 (W74): identity is (publisher, type, id, version). No publisher = `unknown`, and then the key is the old "type|id|version".
const PUBLISHER = /^[a-z0-9][a-z0-9-]{1,31}$/;
const publisherOf = (e) => (e && typeof e.publisher === 'string' && PUBLISHER.test(e.publisher) ? e.publisher : null);
const keyOf = (x) => [x.type, x.id, x.version, ...(publisherOf(x) ? [x.publisher] : [])].join('|');
// Where an item is kept in the installed folder: a publisher's items live under their own folder, so two publishers never share a path.
const storedPath = (x) => (publisherOf(x) && !String(x.path).startsWith('publishers/') ? `publishers/${x.publisher}/${x.path}` : x.path);

function collect(from) {
  const items = new Map();                                 // key -> item
  const add = (type, e, buf) => items.set(keyOf({ type, id: e.id, version: e.version, publisher: e.publisher }),
    { type, id: e.id, version: e.version, ...(publisherOf(e) ? { publisher: e.publisher } : {}), status: e.status, ...(e.origin ? { origin: e.origin } : {}), ...(e.runtime !== undefined ? { runtime: e.runtime } : {}), ...(e.title ? { title: e.title } : {}), path: e.path, checksum: e.checksum, buf, json: parse(buf, e.path) });

  for (const e of entriesOf(from, 'encyclopedia/index.json', 'vibe-encyclopedia/1')) {
    if (TYPES.includes(e.type)) add(e.type, e, verified(from, e));
  }
  const installList = entriesOf(from, 'install-list.json', 'vibe-market-install-list/1');
  // A relation set or trajectory named in both lists must be the same file in both.
  for (const e of installList) {
    const type = e.kind === 'relation' ? 'relation-set' : (e.kind === 'pathway' && String(e.path).startsWith('encyclopedia/') ? 'trajectory-definition' : null);
    if (!type) continue;
    const item = items.get(keyOf({ type, id: e.id, version: e.version, publisher: e.publisher }));
    if (!item || item.path !== e.path || item.checksum !== e.checksum) fail('install-list.json and the encyclopedia index disagree: ' + e.id);
  }
  // Older-format pathways: the engine needs only their name and version, to say which one a relation points at.
  for (const e of installList.filter((x) => x.kind === 'pathway' && String(x.path).startsWith('artefacts/'))) add('pathway', e, verified(from, e));
  for (const e of installList.filter((x) => x.kind === 'pack')) {
    add('pack', e, verified(from, e));
    const pack = items.get(keyOf({ type: 'pack', id: e.id, version: e.version, publisher: e.publisher }));
    const parts = pack.json.parts || {};
    for (const [group, type] of Object.entries(PACK_PARTS)) {
      for (const part of parts[group] || []) {
        // A pathway part may be a Case app or ccis-market pathway, which the EMR does not use.
        if (type === 'trajectory-definition' && (part.version === 'unversioned' ||
          installList.some((x) => x.kind === 'pathway' && x.id === part.id && x.version === part.version && !String(x.path).startsWith('encyclopedia/')))) continue;
        const item = items.get(keyOf({ type, id: part.id, version: part.version, publisher: part.publisher ?? e.publisher }));   // a part of a pack is the pack's publisher's, unless it names another
        if (!item || item.checksum !== part.checksum) fail(`pack ${e.id}: ${type} ${part.id} ${part.version} is missing or changed`);
      }
    }
  }
  if (!items.size) fail('no content found');
  return [...items.values()];
}

function installContent(from, to) {
  const items = collect(from).filter((i) => !unsupported(i));   // everything is checked before anything is written; S28.02: what the EMR cannot run is left out
  if (fs.existsSync(to) && !fs.existsSync(path.join(to, RECORD)) && fs.readdirSync(to).length) fail('target folder is not empty and holds no installed content: ' + to);
  const tmp = to + '.new', old = to + '.old';
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const item of items) {
    item.path = storedPath(item);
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

module.exports = { installContent, loadInstalled, collect, ContentError, keyOf, storedPath, publisherOf };
