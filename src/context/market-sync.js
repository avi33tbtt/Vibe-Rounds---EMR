'use strict';
// S18.02: bring the Marketplace into a verified cache. PROTOTYPE. Synthetic data only. Not for clinical use.
//   syncMarket({ cacheDir, source?, pull?, now? }) -> Promise<{ status: 'first'|'updated'|'up-to-date', dir, fingerprint, counts, previous }>
//   currentMarket(cacheDir) -> { dir, state } | null       dir is the "from" folder for market-install.js (offered / installOne)
// source: option, else env EMR_MARKET_SOURCE (a local clone; EMR_MARKET_PULL=1 runs `git pull --ff-only` first), else VCC's default addresses.
// Two steps, both fail closed (the earlier snapshot stays current on any problem):
//   1. VCC's verified sync (vendor/vcc-market, byte copies) caches index.json, fhir/ and artefacts/ (sha256 of every listed file).
//   2. FIRST CHECK: the VCC snapshot does not carry encyclopedia/index.json or install-list.json (the manifest lists neither), but the EMR
//      reads both. They are read from the local clone, every file they name is checked against its own sha256, and content.js cross-checks the
//      two lists. If a file is missing, or the source is not a local clone, this says so and stops: it never guesses.
//   S25.05c: every result also says what the release signature of the source says (market-signature.js). S25.06b: 'tampered' is refused in both modes and the earlier snapshot stays; the other states are judged at install (market-policy.js).
//   The two list files themselves carry no checksum in the Marketplace, so their sha256 goes into the state file and a change is reported as 'updated'.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vccSync = require('../../vendor/vcc-market/sync');
const { collect, ContentError } = require('./content');
const { releaseSignature } = require('./market-signature');

const FORMAT = 'emr-market-cache/1', LISTS = ['encyclopedia/index.json', 'install-list.json'];
const SAFE = /^(?!\/)(?!.*(^|\/)\.\.(\/|$))[A-Za-z0-9._\-\/]+$/;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const fail = (code, m) => { const e = new ContentError(m); e.code = code; throw e; };
const stateFile = (c) => path.join(c, 'market-state.json');

function currentMarket(cacheDir) {
  if (!fs.existsSync(stateFile(cacheDir))) return null;
  let s;
  try { s = JSON.parse(fs.readFileSync(stateFile(cacheDir), 'utf8')); } catch { fail('bad-state', 'market-state.json is not valid JSON; refusing to guess'); }
  if (!s || s.format !== FORMAT || !/^[A-Za-z0-9._-]+$/.test(String(s.current))) fail('bad-state', 'market-state.json is not a market cache state; refusing to guess');
  return { dir: path.join(cacheDir, 'content', s.current), state: s };
}

async function syncMarket(opts) {
  const cacheDir = opts.cacheDir; if (!cacheDir) throw new Error('cacheDir is required');
  const dir = opts.source || process.env.EMR_MARKET_SOURCE || null;
  const pull = opts.pull !== undefined ? !!opts.pull : process.env.EMR_MARKET_PULL === '1';
  const now = (opts.now || (() => new Date()))();
  const previous = currentMarket(cacheDir);
  const vcc = await vccSync.syncFrom(dir ? [{ kind: 'local', dir, pull }] : undefined, { cacheDir: path.join(cacheDir, 'vcc'), now: () => now });
  const snap = path.join(cacheDir, 'vcc', 'marketplace', vcc.snapshot);

  // First check: the two lists must exist, and only a local clone can supply them.
  const missing = (r) => fail('missing-lists', 'the Marketplace snapshot does not hold ' + r + '; stopping, nothing guessed');
  if (!dir) missing(LISTS.join(' and ') + ' (default addresses give only the VCC snapshot; set EMR_MARKET_SOURCE to a local clone)');
  const read = (root, rel) => { if (!SAFE.test(rel)) fail('unsafe-path', 'unsafe path refused: ' + rel); const f = path.join(root, rel); if (!fs.existsSync(f)) missing(rel); return fs.readFileSync(f); };
  const lists = LISTS.map((rel) => [rel, read(dir, rel)]);
  const entries = [];
  for (const [rel, buf] of lists) {
    let j; try { j = JSON.parse(buf); } catch { fail('bad-list', rel + ' is not valid JSON'); }
    if (!j || !Array.isArray(j.entries)) fail('bad-list', rel + ' has no entries');
    entries.push(...j.entries);
  }
  const files = new Map(lists);
  for (const e of entries) {
    if (typeof e.path !== 'string' || files.has(e.path)) continue;
    const inSnap = fs.existsSync(path.join(snap, e.path)) && SAFE.test(e.path);
    const buf = read(inSnap ? snap : dir, e.path);                 // artefacts come from the VCC-verified snapshot, the rest from the clone
    if ('sha256:' + sha(buf) !== e.checksum && sha(buf) !== e.checksum) fail('checksum', 'checksum does not match: ' + e.path);
    files.set(e.path, buf);
  }
  const fingerprint = sha([...files].map(([p, b]) => p + '\t' + sha(b)).sort().join('\n') + '\n' + vcc.fingerprint);
  const counts = { ...vcc.counts, content: files.size };
  const signature = releaseSignature(dir, new Map(lists), opts.trustedKeys || process.env.EMR_TRUSTED_KEYS || null);
  if (signature.state === 'tampered') fail('signature', signature.words + ' Nothing was changed: the earlier snapshot stays.');
  if (previous && previous.state.fingerprint === fingerprint) {
    // Same content, but a source can be signed (or a key added) later: keep the stored answer current.
    fs.writeFileSync(stateFile(cacheDir) + '.new', JSON.stringify({ ...previous.state, signature }, null, 2) + '\n');
    fs.renameSync(stateFile(cacheDir) + '.new', stateFile(cacheDir));
    return { status: 'up-to-date', dir: previous.dir, fingerprint, counts, previous: previous.state.current, signature };
  }

  const root = path.join(cacheDir, 'content');
  fs.mkdirSync(root, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  let name = stamp, n = 0;
  while (fs.existsSync(path.join(root, name))) name = stamp + '-' + (++n);
  const tmp = path.join(root, '.tmp-' + name);
  fs.rmSync(tmp, { recursive: true, force: true });
  try {
    for (const [rel, buf] of files) { const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); }
    collect(tmp);                                                  // content.js: every checksum again, and the two lists must agree
    fs.renameSync(tmp, path.join(root, name));
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
  const next = stateFile(cacheDir) + '.new';
  fs.writeFileSync(next, JSON.stringify({ format: FORMAT, current: name, fingerprint, vccSnapshot: vcc.snapshot, source: dir, signature, fetchedAt: now.toISOString(), counts, previous: previous ? previous.state.current : null }, null, 2) + '\n');
  fs.renameSync(next, stateFile(cacheDir));
  return { status: previous ? 'updated' : 'first', dir: path.join(root, name), fingerprint, counts, previous: previous ? previous.state.current : null, signature };
}

module.exports = { syncMarket, currentMarket, FORMAT, LISTS };
