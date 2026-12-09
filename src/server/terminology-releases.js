'use strict';
// S4.07g1 (E4.7): which terminology each code system answers from. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET /api/terminology/releases     (coding.formulary.read: admin, doctor, nurse; lab and viewer refused, signed out 401)
// Always three entries, in this order: SNOMED CT, LOINC, RxNorm. Same rule as src/server/catalog.js: a system with any loaded release
// answers from its newest loaded release (source `loaded`, status `verified` as the loaders write it); otherwise from the built-in
// demo subset (source `demo-subset`, status `unverified`). The answer holds only system, release id and counts, no clinical content.
// Item: { system, name, source, status, release, count, loadedAt, otherReleases }. `loadedAt` is null for the demo subset.
const { authorizeCoding } = require('../auth/guard');
const rules = require('../../contracts/coding-rules.json');
const demo = require('../terminology');
const store = require('../terminology/store');

const SYSTEMS = Object.freeze([rules.systems.snomed, rules.systems.loinc, rules.systems.rxnorm]);

async function releaseStatus(db) {
  const loaded = await store.releases(db); // newest first
  const d = demo.demo();
  const items = [];
  for (const s of SYSTEMS) {
    const mine = loaded.filter((r) => r.system === s.uri);
    if (mine.length) {
      const cur = mine[0];
      items.push({ system: s.uri, name: s.name, source: 'loaded', status: 'verified', release: cur.release, count: cur.count, loadedAt: cur.loadedAt, otherReleases: mine.length - 1 });
    } else {
      const own = d.all().filter((c) => c.system === s.uri);
      items.push({ system: s.uri, name: s.name, source: 'demo-subset', status: 'unverified', release: own[0] ? own[0].version : 'demo-subset', count: own.length, loadedAt: null, otherReleases: 0 });
    }
  }
  return items;
}

function terminologyReleaseRoutes(pool) {
  return (api) => {
    api.get('/terminology/releases', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.formulary.read');
      res.json({ releases: await releaseStatus(pool) });
    });
  };
}
module.exports = { terminologyReleaseRoutes, releaseStatus };
