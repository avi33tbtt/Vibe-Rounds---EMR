'use strict';
// S5.06b (E5.1) and S5.07a (E5.2): the EMR's client for VCF's /suggest, /prefill and /extract (contracts/integration.md sections 1 and 2).
//   - Loopback only: a base URL that is not plain http to 127.0.0.0/8, ::1 or localhost is refused when the client is made.
//   - Always sends `asOf` (the clinic date from src/server/clock.js unless the caller names one) and `patientId`.
//   - A body over 1,000,000 bytes is refused with VcfBodyTooLargeError before anything is sent. It is never cut.
//   - A VCF failure (cannot connect, timeout, non-200, unreadable or unexpected answer) gives { status: 'unavailable', reason }.
//     It never gives an empty result that looks normal. A 200 answer, including status 'insufficient-context', passes through unchanged.
//   - /extract only (S5.07a): a refusal VCF means (400, 404, 413, 415, 422 with the contract's { error: { code, message } } body, for example
//     422 not-final) is not an outage. It comes back as { status: 'refused', httpStatus, error } so the screen can say why. Any other failure is 'unavailable'.
//   - questionnaire (S5.07e2a) is a GET with no body: { status: 'ok', formStatus, questionnaire }; refusals as for extract.
// Nothing is written to the record here. PROTOTYPE. Synthetic data only. Not for clinical use.
const http = require('node:http');
const { clinicDate } = require('../server/clock');

const MAX_BODY_BYTES = 1000000;
const MAX_ANSWER_BYTES = 5000000;
const DEFAULT_TIMEOUT_MS = 10000;
const REFUSALS = new Set([400, 404, 413, 415, 422]);

class VcfConfigError extends Error { constructor(m) { super(m); this.name = 'VcfConfigError'; this.code = 'vcf-config'; } }
class VcfRequestError extends Error { constructor(m) { super(m); this.name = 'VcfRequestError'; this.code = 'vcf-request'; } }
class VcfBodyTooLargeError extends Error {
  constructor(bytes) { super(`The patient's records are ${bytes} bytes; VCF accepts at most ${MAX_BODY_BYTES}. Nothing was sent and nothing was cut.`); this.name = 'VcfBodyTooLargeError'; this.code = 'vcf-body-too-large'; this.bytes = bytes; }
}

const ID = /^[A-Za-z0-9.-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FORM_ID = /^[A-Za-z0-9._-]{1,64}$/;

function loopbackUrl(baseUrl, label = 'VCF', ConfigError = VcfConfigError) {
  let u;
  try { u = new URL(baseUrl); } catch { throw new ConfigError(`${label} address is not a valid URL`); }
  if (u.protocol !== 'http:') throw new ConfigError(`${label} address must be plain http on this computer (loopback only)`);
  if (u.username || u.password) throw new ConfigError(`${label} address must not carry a user name or password`);
  const h = u.hostname.replace(/^\[|\]$/g, '');
  const ok = h === 'localhost' || h === '::1' || /^127(\.\d{1,3}){3}$/.test(h);
  if (!ok) throw new ConfigError(`${label} address must be a loopback address (127.x.x.x, ::1 or localhost), not ${h}`);
  return u;
}

function realDay(s) {
  if (typeof s !== 'string' || !DAY.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function createVcfClient(opts = {}) {
  const base = loopbackUrl(opts.baseUrl === undefined ? 'http://127.0.0.1:8080' : opts.baseUrl);
  const timeoutMs = opts.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : opts.timeoutMs;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) throw new VcfConfigError('timeoutMs must be a positive whole number');
  const now = opts.now || (() => new Date());
  const env = opts.env || process.env;

  function post(pathname, params, body, passRefusals) {
    const get = body === undefined;                              // a GET carries no patient data at all
    const text = get ? '' : JSON.stringify(body);
    const bytes = Buffer.byteLength(text);
    if (bytes > MAX_BODY_BYTES) throw new VcfBodyTooLargeError(bytes);
    const qs = new URLSearchParams(params).toString();
    const unavailable = (reason) => ({ status: 'unavailable', reason });
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
      const req = http.request({
        host: base.hostname.replace(/^\[|\]$/g, ''), port: base.port || 80, method: get ? 'GET' : 'POST', path: pathname + '?' + qs,
        headers: get ? {} : { 'Content-Type': 'application/json', 'Content-Length': bytes },
      }, (res) => {
        const chunks = []; let n = 0;
        res.on('data', (c) => {
          n += c.length;
          if (n > MAX_ANSWER_BYTES) { finish(unavailable('VCF answer is too large')); req.destroy(); return; }
          chunks.push(c);
        });
        res.on('end', () => {
          if (passRefusals && REFUSALS.has(res.statusCode)) {
            let r;
            try { r = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { r = null; }
            const e = r && typeof r === 'object' && r.error;
            if (e && typeof e === 'object' && typeof e.code === 'string' && typeof e.message === 'string') return finish({ status: 'refused', httpStatus: res.statusCode, error: e });
            return finish(unavailable(`VCF answered HTTP ${res.statusCode}`));
          }
          if (res.statusCode !== 200) return finish(unavailable(`VCF answered HTTP ${res.statusCode}`));
          let j;
          try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return finish(unavailable('VCF answer is not valid JSON')); }
          if (get) {
            if (!j || j.resourceType !== 'Questionnaire') return finish(unavailable('VCF answer is not a Questionnaire'));
            return finish({ status: 'ok', formStatus: String(res.headers['x-vcf-status'] || 'not given'), questionnaire: j });
          }
          if (!j || typeof j !== 'object' || Array.isArray(j) || typeof j.status !== 'string') return finish(unavailable('VCF answer has no status'));
          finish(j);
        });
        res.on('error', () => finish(unavailable('VCF connection broke while answering')));
      });
      const timer = setTimeout(() => { finish(unavailable(`VCF did not answer within ${timeoutMs} ms`)); req.destroy(); }, timeoutMs);
      req.on('error', (e) => finish(unavailable(`VCF cannot be reached (${e.code || 'error'})`)));
      req.end(text);
    });
  }

  function common(bundle, o) {
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle) || bundle.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) {
      throw new VcfRequestError('the body must be a FHIR Bundle with an entry list');
    }
    if (!o || typeof o.patientId !== 'string' || !ID.test(o.patientId)) throw new VcfRequestError('patientId must be 1 to 64 letters, digits, "-" or "."');
    const asOf = o.asOf === undefined ? clinicDate(now(), env) : o.asOf;
    if (!realDay(asOf)) throw new VcfRequestError('asOf must be a real date like 2026-12-08');
    return { asOf, patientId: o.patientId };
  }

  return {
    suggest(bundle, o) {
      const { asOf, patientId } = common(bundle, o);
      return post('/suggest', { asOf, patientId }, bundle);
    },
    prefill(bundle, o) {
      const { asOf, patientId } = common(bundle, o);
      if (typeof o.formId !== 'string' || !FORM_ID.test(o.formId)) throw new VcfRequestError('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
      if (!Number.isInteger(o.version) || o.version < 1) throw new VcfRequestError('version must be a whole number from 1');
      return post('/prefill', { formId: o.formId, version: String(o.version), asOf, patientId }, bundle);
    },
    // S5.07e2a: the form's own items.
    questionnaire(o) {
      if (!o || typeof o.formId !== 'string' || !FORM_ID.test(o.formId)) throw new VcfRequestError('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
      if (!Number.isInteger(o.version) || o.version < 1) throw new VcfRequestError('version must be a whole number from 1');
      return post(`/forms/${encodeURIComponent(o.formId)}/questionnaire`, { version: String(o.version) }, undefined, true);
    },
    // S5.07a: send a COMPLETED QuestionnaireResponse for `patientId`; VCF answers with a collection Bundle to be reviewed (nothing is written here).
    extract(response, o) {
      if (!response || typeof response !== 'object' || Array.isArray(response) || response.resourceType !== 'QuestionnaireResponse') {
        throw new VcfRequestError('the body must be a FHIR QuestionnaireResponse');
      }
      if (!o || typeof o.patientId !== 'string' || !ID.test(o.patientId)) throw new VcfRequestError('patientId must be 1 to 64 letters, digits, "-" or "."');
      if (typeof o.formId !== 'string' || !FORM_ID.test(o.formId)) throw new VcfRequestError('formId must be 1 to 64 letters, digits, ".", "_" or "-"');
      if (!Number.isInteger(o.version) || o.version < 1) throw new VcfRequestError('version must be a whole number from 1');
      const subject = 'Patient/' + o.patientId;
      if (!response.subject || response.subject.reference !== subject) throw new VcfRequestError('the response must be about ' + subject + ', the patient in the address');
      return post('/extract', { formId: o.formId, version: String(o.version), subject }, response, true);
    },
  };
}

module.exports = { createVcfClient, loopbackUrl, VcfConfigError, VcfRequestError, VcfBodyTooLargeError, MAX_BODY_BYTES };
