'use strict';
// Security finding 2 (docs/SECURITY_REVIEW_S8_14.md): limit on failed sign-ins, in memory, per address and user name.
// 8 wrong passwords inside 15 minutes block that pair for the rest of the window. Per pair, so a stranger cannot lock a real user out
// from another address. An attempt is counted when it STARTS, so many sent at once cannot slip past. A restart forgets the counts.
// PROTOTYPE. Synthetic data only. Not for clinical use.
function makeThrottle({ max = 8, windowMs = 15 * 60 * 1000, now = () => Date.now(), size = 5000 } = {}) {
  const seen = new Map();
  return {
    // Counts one attempt. Returns 0 when it may go on, else the seconds to wait.
    attempt(key) {
      const t = now();
      let e = seen.get(key);
      if (!e || e.until <= t) {
        if (seen.size >= size) for (const [k, v] of seen) if (v.until <= t) seen.delete(k);
        if (seen.size >= size) seen.delete(seen.keys().next().value);   // full of live entries: the oldest goes
        e = { n: 0, until: t + windowMs };
        seen.set(key, e);
      }
      if (e.n >= max) return Math.max(1, Math.ceil((e.until - t) / 1000));
      e.n += 1;
      return 0;
    },
    clear(key) { seen.delete(key); },
  };
}

module.exports = { makeThrottle };
