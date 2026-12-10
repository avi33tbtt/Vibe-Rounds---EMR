'use strict';
// S6.12a (E6.1): the EMR's client for VCC's POST /signals (VCC docs/SIGNALS-API.md). PROTOTYPE. Synthetic data only. Not for clinical use.
//   - Loopback only, as for VCF (src/vcf/client.js): any other address is refused when the client is made.
//   - Always sends `asOf` (the clinic date unless the caller names one). The body is one patient's FHIR Bundle.
//   - A body over 2,000,000 bytes is refused with VccBodyTooLargeError before anything is sent. It is never cut.
//   - Any failure (cannot connect, timeout, non-200 including VCC's setup-damaged, unreadable or unexpected answer) gives
//     { status: 'unavailable', reason }. It never gives an empty signal list that looks normal.
//   - A good answer is { status: 'ok', answer } with VCC's response unchanged: demo, setup, signals, explanations, insufficient, notice.
// Nothing is written to the record.
const http = require('node:http');
const { clinicDate } = require('../server/clock');
const { loopbackUrl } = require('../vcf/client');

const MAX_BODY_BYTES = 2000000;
const MAX_ANSWER_BYTES = 5000000;
const DEFAULT_URL = 'http://127.0.0.1:3100';
const FORMAT = 'vcc-fhir/signals-response/1';

class VccConfigError extends Error { constructor(m) { super(m); this.name = 'VccConfigError'; this.code = 'vcc-config'; } }
class VccRequestError extends Error { constructor(m) { super(m); this.name = 'VccRequestError'; this.code = 'vcc-request'; } }
class VccBodyTooLargeError extends Error {
  constructor(bytes) { super(`The patient's records are ${bytes} bytes; VCC accepts at most ${MAX_BODY_BYTES}. Nothing was sent and nothing was cut.`); this.name = 'VccBodyTooLargeError'; this.code = 'vcc-body-too-large'; this.bytes = bytes; }
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const expected = (j) => isObj(j) && j.format === FORMAT && j.readOnly === true && Array.isArray(j.signals) && isObj(j.explanations) && Array.isArray(j.insufficient)
  && j.signals.every((s) => isObj(s) && typeof s.ruleId === 'string');
const realDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

function createVccClient(opts = {}) {
  const base = loopbackUrl(opts.baseUrl === undefined ? DEFAULT_URL : opts.baseUrl, 'VCC', VccConfigError);
  const timeoutMs = opts.timeoutMs === undefined ? 10000 : opts.timeoutMs;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) throw new VccConfigError('timeoutMs must be a positive whole number');
  const now = opts.now || (() => new Date());
  const env = opts.env || process.env;

  function signals(bundle, o = {}) {
    if (!isObj(bundle) || bundle.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) throw new VccRequestError('the body must be a FHIR Bundle with an entry list');
    const asOf = o.asOf === undefined ? clinicDate(now(), env) : o.asOf;
    if (!realDay(asOf)) throw new VccRequestError('asOf must be a real date like 2026-12-08');
    const text = JSON.stringify(bundle);
    const bytes = Buffer.byteLength(text);
    if (bytes > MAX_BODY_BYTES) throw new VccBodyTooLargeError(bytes);
    const unavailable = (reason) => ({ status: 'unavailable', reason });
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
      const req = http.request({
        host: base.hostname.replace(/^\[|\]$/g, ''), port: base.port || 80, method: 'POST', path: '/signals?asOf=' + asOf,
        headers: { 'Content-Type': 'application/json', 'Content-Length': bytes },
      }, (res) => {
        const chunks = []; let n = 0;
        res.on('data', (c) => {
          n += c.length;
          if (n > MAX_ANSWER_BYTES) { finish(unavailable('VCC answer is too large')); req.destroy(); return; }
          chunks.push(c);
        });
        res.on('end', () => {
          if (res.statusCode !== 200) return finish(unavailable(`VCC answered HTTP ${res.statusCode}`));
          let j;
          try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return finish(unavailable('VCC answer is not valid JSON')); }
          finish(expected(j) ? { status: 'ok', answer: j } : unavailable('VCC answer is not a signals response'));
        });
        res.on('error', () => finish(unavailable('VCC connection broke while answering')));
      });
      const timer = setTimeout(() => { finish(unavailable(`VCC did not answer within ${timeoutMs} ms`)); req.destroy(); }, timeoutMs);
      req.on('error', (e) => finish(unavailable(`VCC cannot be reached (${e.code || 'error'})`)));
      req.end(text);
    });
  }
  return { signals };
}

module.exports = { createVccClient, VccConfigError, VccRequestError, VccBodyTooLargeError, MAX_BODY_BYTES, DEFAULT_URL };
