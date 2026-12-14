'use strict';
// S18.01: install or uninstall ONE item of the Marketplace content in the EMR's installed folder. PROTOTYPE. Synthetic data only. Not for clinical use.
//   offered(from, to)                          -> [{ key, type, id, version, status, draft, title, path, checksum, installed, installedVersion }]
//   installOne(from, to, key, { by, at, policy, signature })  -> { status: 'installed' | 'unchanged', added: [key], replaced: [key] }   a pack brings its parts
//     S25.06a: every item and part must pass market-policy.js; without a policy it is regular mode
//   uninstallOne(to, key, { by, at })          -> { status: 'uninstalled', key }
// key = "<type>|<id>|<version>". Everything is verified first and the folder is replaced in one rename, so any fault changes nothing (ContentError).
// Installing a newer version of an id replaces the older one. An item named by an installed pack is not uninstalled until the pack is (D-18a).
// An element or pathway that other content still names may be uninstalled: the engine then shows the gap, it never hides it (D-14f).
const fs = require('node:fs');
const path = require('node:path');
const { collect, loadInstalled, ContentError, keyOf, storedPath, publisherOf } = require('./content');
const { policyFrom, refusal } = require('./market-policy');
const { unsupported } = require('./market-capabilities');

const RECORD = 'installed.json', FORMAT = 'emr-installed-content/1', HISTORY_MAX = 200;
const fail = (m) => { throw new ContentError(m); };
// S25.03 (W74): a newer version replaces an older one of the SAME publisher only; no publisher = `unknown`.
const sameId = (a, b) => a.type === b.type && a.id === b.id && (publisherOf(a) || 'unknown') === (publisherOf(b) || 'unknown');
const strip = ({ buf, json, ...e }) => e;

// What is installed now, with its bytes checked. No folder yet = nothing installed. An altered folder is refused, never repaired quietly.
function current(to) {
  if (!fs.existsSync(path.join(to, RECORD))) {
    if (fs.existsSync(to) && fs.readdirSync(to).length) fail('target folder is not empty and holds no installed content: ' + to);
    return { entries: [], history: [] };
  }
  const items = loadInstalled(to);                          // checks every checksum
  const record = JSON.parse(fs.readFileSync(path.join(to, RECORD), 'utf8'));
  return { entries: items.map((e) => ({ ...e, buf: fs.readFileSync(path.join(to, e.path)) })), history: Array.isArray(record.history) ? record.history : [] };
}

// One rename swaps the folder: a fault before it leaves the old folder as it was.
function write(to, entries, history) {
  const tmp = to + '.new', old = to + '.old';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  for (const e of entries) { const file = path.join(tmp, e.path); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, e.buf); }
  fs.writeFileSync(path.join(tmp, RECORD), JSON.stringify({ format: FORMAT, installedAt: new Date().toISOString(), entries: entries.map(strip), history: history.slice(-HISTORY_MAX) }, null, 2) + '\n');
  fs.rmSync(old, { recursive: true, force: true });
  if (fs.existsSync(to)) fs.renameSync(to, old);
  fs.renameSync(tmp, to);
  fs.rmSync(old, { recursive: true, force: true });
}

function offered(from, to) {
  const have = current(to).entries;
  return collect(from).map((i) => {
    const mine = have.find((e) => sameId(e, i));
    return { key: keyOf(i), type: i.type, id: i.id, version: i.version, ...(publisherOf(i) ? { publisher: i.publisher } : {}), status: i.status, draft: i.status === 'draft', title: i.title || i.id, path: i.path, checksum: i.checksum, ...(unsupported(i) ? { unsupported: unsupported(i) } : {}),
      installed: !!mine && keyOf(mine) === keyOf(i) && mine.checksum === i.checksum, installedVersion: mine ? mine.version : null };
  });
}

function installOne(from, to, key, { by = 'unknown', at = new Date().toISOString(), policy = policyFrom(), signature = null } = {}) {
  const items = collect(from), item = items.find((i) => keyOf(i) === key);
  if (!item) fail('not offered by the Marketplace: ' + key);
  const wanted = [item];
  if (item.type === 'pack') {
    for (const group of Object.values(item.json.parts || {})) for (const part of group) {
      const p = items.find((i) => i.id === part.id && i.version === part.version && i.checksum === part.checksum && (publisherOf(i) || 'unknown') === (publisherOf(part) || publisherOf(item) || 'unknown'));
      if (p && !wanted.includes(p)) wanted.push(p);       // a part collect() leaves out (a Case app pathway) is not the EMR's
    }
  }
  for (const w of wanted) { const why = unsupported(w); if (why) fail(why); }   // S28.02, in every mode
  for (const w of wanted) { const why = refusal(w, signature, policy); if (why) fail(why); }   // all or nothing: one refused part refuses the pack
  const { entries, history } = current(to);
  const todo = wanted.filter((w) => !entries.some((e) => keyOf(e) === keyOf(w) && e.checksum === w.checksum));
  if (!todo.length) return { status: 'unchanged', added: [], replaced: [] };
  const replaced = entries.filter((e) => todo.some((w) => sameId(e, w))).map(keyOf);
  const kept = entries.filter((e) => !todo.some((w) => sameId(e, w)));
  write(to, [...kept, ...todo.map((w) => ({ ...w, path: storedPath(w) }))], [...history, { op: 'install', key, by, at }]);
  return { status: 'installed', added: todo.map(keyOf), replaced };
}

function uninstallOne(to, key, { by = 'unknown', at = new Date().toISOString() } = {}) {
  const { entries, history } = current(to);
  const entry = entries.find((e) => keyOf(e) === key);
  if (!entry) fail('not installed: ' + key);
  if (entry.type !== 'pack') {
    const parts = (e) => Object.values(JSON.parse(e.buf.toString('utf8')).parts || {}).flat();
    const users = entries.filter((e) => e.type === 'pack' && parts(e).some((p) => p.id === entry.id && p.version === entry.version && (publisherOf(p) || publisherOf(e) || 'unknown') === (publisherOf(entry) || 'unknown'))).map(keyOf);
    if (users.length) fail(`${key} is part of an installed pack (${users.join(', ')}); uninstall the pack first`);
  }
  write(to, entries.filter((e) => e !== entry), [...history, { op: 'uninstall', key, by, at }]);
  return { status: 'uninstalled', key };
}

module.exports = { offered, installOne, uninstallOne, keyOf };
