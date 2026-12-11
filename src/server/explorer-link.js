'use strict';
// S8.08a: tells the page where the VCC visual explorer is. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET /api/explorer -> { url }   url is null when EMR_EXPLORER_URL is not set (then no link is shown)
// The EMR never calls VCC. The page only offers a link that the user opens, carrying a concept code and nothing about the patient.

function explorerBase(value) {
  if (!value || !value.trim()) return null;
  let u;
  try { u = new URL(value.trim()); } catch { throw new Error('EMR_EXPLORER_URL is not a URL'); }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash) {
    throw new Error('EMR_EXPLORER_URL must be a plain http or https address (no user, query or #)');
  }
  return u.href.replace(/\/+$/, '');
}

const explorerRoutes = (value = process.env.EMR_EXPLORER_URL) => {
  const url = explorerBase(value);   // a bad address stops start-up
  return (api) => api.get('/explorer', (req, res) => res.json({ url }));
};

module.exports = { explorerRoutes, explorerBase };
