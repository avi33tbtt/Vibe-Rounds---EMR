'use strict';
// One terminology source per code system, for the search and save routes. PROTOTYPE. Synthetic data only. Not for clinical use.
// A loaded release of the system (schema terminology) replaces the demo subset completely; otherwise the unverified demo subset answers.
const demo = require('../terminology');
const store = require('../terminology/store');

async function catalog(db, uri) {
  return (await store.releases(db)).some((r) => r.system === uri)
    ? { search: (q, o) => store.search(db, q, { ...o, system: uri }), lookup: (c) => store.lookup(db, uri, c) }
    : { search: (q, o) => demo.search(q, { ...o, system: uri }), lookup: (c) => demo.lookup(uri, c) };
}
module.exports = { catalog };
