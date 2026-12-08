'use strict';
// S2.06d: keep a loaded terminology release in PostgreSQL (schema terminology, migration 0004) and search it there.
// PROTOTYPE. Synthetic data only. Not for clinical use.
//   saveRelease(client, catalog)               -> [{ system, release, count }]   (replaces a release with the same system and release)
//   lookup(client, system, code | "system|code", { release? }) -> { system, code, display, version, status } | null
//   search(client, text, { system?, limit?, release? })         -> [concept]  same ranking as src/terminology/index.js
//   releases(client)                           -> [{ system, release, count, loadedAt }]   newest first
//   removeRelease(client, system, release)     -> number of rows removed
// Without `release`, each system answers from its most recently loaded release. `client` is a connected `pg` client.
// Ranking (same scores as the in-memory catalog): exact term 100, prefix 80, all words as prefixes 60, substring 40;
// the code itself counts as exact. Ties: normalised display (byte order), then code. ICD and unknown systems are refused.
const { norm, checkSystem, TerminologyError } = require('./index');

const CHUNK = 1000;

async function saveRelease(client, catalog) {
  if (!catalog || typeof catalog.entries !== 'function') throw new TerminologyError('bad-catalog', 'saveRelease needs a catalog from makeCatalog or a loader');
  const groups = new Map();
  for (const e of catalog.entries()) {
    checkSystem(e.system);
    const k = `${e.system}\u0000${e.version}`;
    if (!groups.has(k)) groups.set(k, { system: e.system, release: e.version, rows: [] });
    groups.get(k).rows.push(e);
  }
  if (!groups.size) throw new TerminologyError('empty-catalog', 'the catalog has no concepts to store');
  const out = [];
  try {
    await client.query('BEGIN');
    for (const g of groups.values()) {
      await client.query('DELETE FROM terminology.concept WHERE system = $1 AND release = $2', [g.system, g.release]);
      for (let i = 0; i < g.rows.length; i += CHUNK) {
        const part = g.rows.slice(i, i + CHUNK);
        await client.query(
          `INSERT INTO terminology.concept (system, code, release, display, display_norm, terms, version, status)
           SELECT $1, t.code, $2, t.display, t.display_norm, string_to_array(t.terms, E'\\u0001'), $2, t.status
           FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[]) AS t(code, display, display_norm, terms, status)`,
          [g.system, g.release, part.map(r => r.code), part.map(r => r.display), part.map(r => norm(r.display)),
            part.map(r => r.terms.join('\u0001')), part.map(r => r.status)]);
      }
      out.push({ system: g.system, release: g.release, count: g.rows.length });
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  return out;
}

const LATEST = `SELECT DISTINCT ON (system) system, release FROM
  (SELECT system, release, max(loaded_at) AS l FROM terminology.concept GROUP BY system, release) x
  ORDER BY system, l DESC, release DESC`;

function parseId(id) {
  if (typeof id !== 'string') return null;
  const i = id.indexOf('|');
  return i > 0 && i < id.length - 1 ? { system: id.slice(0, i), code: id.slice(i + 1) } : null;
}

async function lookup(client, a, b, opts) {
  let system = a, code = b;
  if (b === undefined || (b !== null && typeof b === 'object')) {
    opts = b; const p = parseId(a);
    if (!p) { if (typeof a === 'string' && a.includes('|')) checkSystem(a.slice(0, a.indexOf('|'))); return null; }
    system = p.system; code = p.code;
  }
  checkSystem(system);
  const release = opts && opts.release;
  const r = await client.query(
    `SELECT c.system, c.code, c.display, c.version, c.status FROM terminology.concept c
     WHERE c.system = $1 AND c.code = $2 AND c.release = COALESCE($3::text, (SELECT release FROM (${LATEST}) l WHERE l.system = $1))`,
    [system, String(code), release || null]);
  return r.rows[0] || null;
}

async function search(client, text, opts = {}) {
  const q = norm(text || '');
  if (!q) return [];
  if (opts.system !== undefined) checkSystem(opts.system);
  const limit = Number.isInteger(opts.limit) && opts.limit > 0 ? opts.limit : 20;
  const r = await client.query(
    `WITH cur AS (SELECT * FROM (${LATEST}) l WHERE ($5::text IS NULL OR l.system = $5)),
     cand AS (
       SELECT c.system, c.code, c.display, c.version, c.status, c.display_norm,
         GREATEST(
           (SELECT COALESCE(max(CASE
              WHEN t = $1 THEN 100
              WHEN starts_with(t, $1) THEN 80
              WHEN NOT EXISTS (SELECT 1 FROM unnest($2::text[]) w
                               WHERE NOT EXISTS (SELECT 1 FROM unnest(string_to_array(t, ' ')) tw WHERE starts_with(tw, w))) THEN 60
              WHEN strpos(t, $1) > 0 THEN 40 ELSE 0 END), 0) FROM unnest(c.terms) t),
           CASE WHEN c.code = $3 THEN 100 ELSE 0 END) AS score
       FROM terminology.concept c
       WHERE ($5::text IS NULL OR c.system = $5)
         AND c.release = COALESCE($6::text, (SELECT release FROM cur WHERE cur.system = c.system)))
     SELECT system, code, display, version, status FROM cand WHERE score > 0
     ORDER BY score DESC, display_norm COLLATE "C", code COLLATE "C" LIMIT $4`,
    [q, q.split(' '), String(text).trim(), limit, opts.system || null, opts.release || null]);
  return r.rows;
}

async function releases(client) {
  const r = await client.query(
    `SELECT system, release, count(*)::int AS count, max(loaded_at) AS "loadedAt" FROM terminology.concept
     GROUP BY system, release ORDER BY max(loaded_at) DESC, release DESC`);
  return r.rows;
}

async function removeRelease(client, system, release) {
  checkSystem(system);
  return (await client.query('DELETE FROM terminology.concept WHERE system = $1 AND release = $2', [system, release])).rowCount;
}

module.exports = { saveRelease, lookup, search, releases, removeRelease };
