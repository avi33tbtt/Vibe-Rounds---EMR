'use strict';
// S18.03: the Marketplace routes of the EMR. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/market/items       -> { status: 'ok' | 'not-synced', synced, items: [{ key, type, id, version, status, draft, title, installed, installedVersion }] }
//   POST /api/market/sync        -> { status: 'first' | 'updated' | 'up-to-date', counts, previous, signature: { state, words } }
//   POST /api/market/install     body { key } -> { status: 'installed' | 'unchanged', added, replaced }
//   POST /api/market/uninstall   body { key } -> { status: 'uninstalled', key }
// Permission market:admin (admin only). Doctor, nurse, lab, viewer and a signed-out caller are refused 403 / 401 BEFORE any lookup, and every
// call writes one audit row first (market.items | market.sync | market.install | market.uninstall, the key in resource_id).
// A refusal says why in words: a failed check or an unknown key is 409 with the message of the check; a bad body is 400; a Marketplace that
// cannot be read is 502. Nothing is changed on a refusal (the sync and install modules replace whole folders in one rename).
// Calls run one at a time, so two admins cannot write the cache or the installed folder together.
// env EMR_MARKET_CACHE_DIR (default content/market-cache), EMR_CONTENT_DIR (installed content, default content/installed), EMR_MARKET_SOURCE and EMR_MARKET_PULL, EMR_TRUSTED_KEYS (market-sync.js),
// EMR_MARKET_MODE (regular, the default, or demo) and EMR_MARKET_MIN_LEVEL (market-policy.js).
const path = require('node:path');
const { authorizeMarket } = require('../auth/guard');
const S = require('../store/resources');
const { syncMarket, currentMarket } = require('../context/market-sync');
const { ContentError } = require('../context/content');
const { offered, installOne, uninstallOne } = require('../context/market-install');
const { policyFrom } = require('../context/market-policy');

const KEY = /^[A-Za-z0-9._-]{1,64}\|[A-Za-z0-9._-]{1,64}\|[A-Za-z0-9._+-]{1,64}(\|[a-z0-9][a-z0-9-]{1,31})?$/;   // S25.03: an optional fourth part, the publisher
const ROOT = path.join(__dirname, '..', '..', 'content');
const keyBody = (b) => {
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => k !== 'key') || typeof b.key !== 'string' || !KEY.test(b.key)) {
    throw new S.ValidationError('the body must be { key } with key like "<type>|<id>|<version>" or "<type>|<id>|<version>|<publisher>"');
  }
  return b.key;
};

function marketRoutes(pool, opts = {}) {
  const cacheDir = opts.cacheDir || process.env.EMR_MARKET_CACHE_DIR || path.join(ROOT, 'market-cache');
  const installedDir = opts.installedDir || process.env.EMR_CONTENT_DIR || path.join(ROOT, 'installed');
  const logger = opts.logger || console;
  const policy = policyFrom({ mode: opts.mode, minLevel: opts.minLevel });
  let queue = Promise.resolve();
  const one = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };
  // A failed check is the admin's answer, in words (409). Anything else from the sync (network, disk) is 502 with its message.
  const refuse = (e) => { if (e instanceof ContentError) throw new S.ConflictError(e.message); throw e; };
  const cached = () => {
    let cur; try { cur = currentMarket(cacheDir); } catch (e) { return refuse(e); }
    return cur;
  };
  return (api) => {
    api.get('/market/items', async (req, res) => {
      await authorizeMarket(pool, req.user, 'items');
      const out = await one(() => {
        const cur = cached();
        if (!cur) return { status: 'not-synced', synced: null, items: [] };
        try {
          return { status: 'ok', synced: { current: cur.state.current, fetchedAt: cur.state.fetchedAt, counts: cur.state.counts, signature: cur.state.signature || null }, items: offered(cur.dir, installedDir) };
        } catch (e) { return refuse(e); }
      });
      res.json(out);
    });
    api.post('/market/sync', async (req, res) => {
      await authorizeMarket(pool, req.user, 'sync');
      let r;
      try { r = await one(() => syncMarket({ cacheDir, source: opts.source, pull: opts.pull, now: opts.now })); } catch (e) {
        if (e instanceof ContentError) throw new S.ConflictError(e.message);
        logger.error('market sync failed:', e.message);
        return res.status(502).json({ code: 'MARKET_UNAVAILABLE', error: 'the Marketplace could not be read: ' + e.message });
      }
      res.json({ status: r.status, counts: r.counts, previous: r.previous, signature: r.signature });
    });
    const change = (op, run) => api.post('/market/' + op, async (req, res) => {
      // Permission first (a refused role learns nothing, not even whether its body was well formed), then the body.
      await authorizeMarket(pool, req.user, op, req.body && typeof req.body.key === 'string' ? req.body.key.slice(0, 200) : null);
      const key = keyBody(req.body);
      res.json(await one(() => { try { return run(key, req.user); } catch (e) { return refuse(e); } }));
    });
    change('install', (key, user) => {
      const cur = cached();
      if (!cur) throw new S.ConflictError('the Marketplace has not been synced yet; sync first');
      return installOne(cur.dir, installedDir, key, { by: user.username, policy, signature: cur.state.signature || null });
    });
    change('uninstall', (key, user) => uninstallOne(installedDir, key, { by: user.username }));
  };
}
module.exports = { marketRoutes };
