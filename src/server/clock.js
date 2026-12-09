'use strict';
// S5.04b2a: the clinic's time zone offset. A browser date-time field sends "2026-12-01T09:00" with no zone, which is not
// valid FHIR and which VCF cannot read. The routes add the offset of the clinic (env EMR_UTC_OFFSET, default +05:45, Nepal).
// A date, or a time that already has Z or an offset, is left as it is.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const OFFSET = /^(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

function clinicOffset(env = process.env) {
  const v = env.EMR_UTC_OFFSET === undefined || env.EMR_UTC_OFFSET === '' ? '+05:45' : env.EMR_UTC_OFFSET;
  if (!OFFSET.test(v)) throw new Error('EMR_UTC_OFFSET must be Z or like +05:45, not ' + JSON.stringify(v));
  return v;
}

// "2026-12-01T09:00" -> "2026-12-01T09:00:00+05:45"; anything else comes back unchanged.
function withOffset(value, env = process.env) {
  if (typeof value !== 'string') return value;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!m) return value;
  return m[1] + (m[2] || ':00') + (m[3] || clinicOffset(env));
}

// S5.06b: the clinic's local date (YYYY-MM-DD) at a moment, for VCF's `asOf`. In Nepal this is the next day from 18:15 UTC.
function clinicDate(now = new Date(), env = process.env) {
  const off = clinicOffset(env);
  let minutes = 0;
  if (off !== 'Z') minutes = (off[0] === '-' ? -1 : 1) * (Number(off.slice(1, 3)) * 60 + Number(off.slice(4, 6)));
  const t = new Date(now).getTime();
  if (!Number.isFinite(t)) throw new Error('clinicDate needs a valid time');
  return new Date(t + minutes * 60000).toISOString().slice(0, 10);
}

module.exports = { clinicOffset, withOffset, clinicDate };
