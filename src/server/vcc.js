'use strict';
// S6.12b (E6.1): ask VCC for one patient's signals. PROTOTYPE. Synthetic data only. Not for clinical use.
//   POST /api/patients/:id/signals
// The browser never calls VCC. The server builds the patient's Bundle with VCF's types plus the medicines (permission checked for every
// type first, so lab and admin get 403 and nothing is sent) and sends it with src/vcc/client.js (loopback only).
// 200 { status: 'ok', answer } with VCC's response unchanged, or 200 { status: 'unavailable', reason }. A Bundle that is too large is 413
// VCC_BODY_TOO_LARGE; nothing is sent and nothing is cut. Nothing is written to the record.
// VCC address: env EMR_VCC_URL, default http://127.0.0.1:3100 (anything but loopback stops start-up).
const { buildPatientBundle, TYPES } = require('../vcf/bundle');
const { createVccClient, VccBodyTooLargeError, DEFAULT_URL } = require('../vcc/client');

const SIGNAL_TYPES = Object.freeze([...TYPES, 'MedicationStatement', 'MedicationRequest']);

function vccRoutes(pool, opts = {}) {
  const client = opts.client || createVccClient({ baseUrl: opts.baseUrl || process.env.EMR_VCC_URL || DEFAULT_URL, timeoutMs: opts.timeoutMs });
  return (api) => {
    api.post('/patients/:id/signals', async (req, res) => {
      const bundle = await buildPatientBundle(pool, req.user, req.params.id, SIGNAL_TYPES);
      res.set('Cache-Control', 'no-store');
      try {
        res.json(await client.signals(bundle));
      } catch (e) {
        if (e instanceof VccBodyTooLargeError) return res.status(413).json({ code: 'VCC_BODY_TOO_LARGE', error: e.message });
        throw e;
      }
    });
  };
}

module.exports = { vccRoutes, SIGNAL_TYPES };
