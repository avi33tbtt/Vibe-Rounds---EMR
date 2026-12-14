'use strict';
// S20.04d4a (W14 / S19.08c): tier 2 check: tier 1 plus SDC forms through VCF. PROTOTYPE. Synthetic data only. Not for clinical use.
//   checkTier2({ base, vcf, patientId, formId, asOf, token, vcfToken, fetch, vcfFetch }) -> { passed, checks: [{ name, ok, detail }] }
// Tier 2 (D-19a) = tier 1, and a VCF service can, against the server at `base`:
//   $populate  Questionnaire/<form>/$populate with `fhirServer` = base reads the patient from the server and fills at least one answer;
//   $extract   Questionnaire/<form>/$extract of that response, marked `completed` (VCF never extracts an in-progress form; a clinician completes it), with `fhirServer` = base writes the extracted Observations to the server (PUT entries, own ids) and gets a transaction-response;
//   read back  each written Observation is read from the server with the same value;
//   resend     the same response sent to $extract again (so the same ids) is accepted and the Observation is unchanged (PUT with its own id).
// This WRITES: Observations for `patientId` (default pt-fever-d, a fixture patient with a temperature). Use a throwaway or synthetic server.
// `asOf` (optional, YYYY-MM-DD) is sent with $populate only, so the answer does not change with the date (scripts/vcf-hapi.js uses it).
// `token` is the bearer VCF gives the server (fhirAuthorization, needs the write scope system/Observation.c on our EMR); `fetch` reads the server (add its sign-in);
// `vcfToken` is VCF's own API token (VCF_API_TOKEN), `vcfFetch` the fetch for VCF (default: fetch). VCF must list `base` in VCF_FHIR_SERVERS. No dependencies.
const { checkTier1 } = require('./tier1');

const ok = (name, detail = '') => ({ name, ok: true, detail });
const bad = (name, detail) => ({ name, ok: false, detail });
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const param = (body, name) => (isObj(body) && Array.isArray(body.parameter) ? body.parameter.find((p) => p && p.name === name) : undefined);
const filled = (qr) => (qr.item || []).filter((i) => Array.isArray(i.answer) && i.answer.length).length;
const statusOk = (e) => isObj(e) && isObj(e.response) && /^2\d\d\b/.test(String(e.response.status));

async function checkTier2({ base, vcf, patientId = 'pt-fever-d', formId = 'body-temperature', asOf, token, vcfToken, fetch: f = fetch, vcfFetch = f }) {
  const t1 = await checkTier1({ base, patientId, fetch: f });
  const checks = t1.checks.map((c) => ({ ...c, name: 'tier 1: ' + c.name }));
  if (!t1.passed) return { passed: false, checks: [...checks, bad('tier 1', 'not met, so VCF was not called')] };
  const run = async (name, fn) => { try { const c = await fn(); checks.push(c); return c; } catch (e) { const c = bad(name, `could not be done: ${e.message}`); checks.push(c); return c; } };

  const root = String(vcf || '').replace(/\/+$/, '');
  const sdc = async (op, extra) => {
    const body = { resourceType: 'Parameters', parameter: [{ name: 'subject', valueReference: { reference: `Patient/${patientId}` } }, ...(op === '$populate' && asOf ? [{ name: 'asOf', valueDate: asOf }] : []), ...extra, { name: 'fhirServer', valueUri: base }, ...(token ? [{ name: 'fhirAuthorization', valueString: token }] : [])] };
    const r = await vcfFetch(`${root}/Questionnaire/${formId}/${op}`, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/fhir+json', accept: 'application/fhir+json', ...(vcfToken ? { authorization: `Bearer ${vcfToken}` } : {}) }, body: JSON.stringify(body) });
    let json = null; try { json = await r.json(); } catch { /* not JSON */ }
    return { status: r.status, json };
  };
  const read = async (id) => { const r = await f(`${base}/Observation/${encodeURIComponent(id)}`, { headers: { accept: 'application/fhir+json' }, redirect: 'error' }); let body = null; try { body = await r.json(); } catch { /* */ } return { status: r.status, body }; };

  let qr = null;
  const pop = await run('$populate', async () => {
    const { status, json } = await sdc('$populate', []);
    if (status !== 200) return bad('$populate', `VCF answered ${status}${isObj(json) && json.error ? ': ' + JSON.stringify(json.error).slice(0, 160) : ''}`);
    const p = param(json, 'response'); qr = p && p.resource;
    if (!isObj(qr) || qr.resourceType !== 'QuestionnaireResponse') return bad('$populate', 'no QuestionnaireResponse in the answer');
    return filled(qr) ? ok('$populate', `${filled(qr)} answer(s) filled from the server`) : bad('$populate', `no answer filled for ${patientId}: the server did not give VCF the patient's data`);
  });
  if (!pop.ok) return { passed: false, checks };

  const done = { ...qr, status: 'completed' };   // what the clinician's "complete" does; the answers are VCF's own
  let sent = [];
  const first = await run('$extract writes', async () => {
    const { status, json } = await sdc('$extract', [{ name: 'questionnaire-response', resource: done }]);
    if (status !== 200) return bad('$extract writes', `VCF answered ${status}${isObj(json) && json.error ? ': ' + JSON.stringify(json.error).slice(0, 200) : ''}`);
    const tx = (param(json, 'return') || {}).resource, written = (param(json, 'written') || {}).resource;
    if (!isObj(tx) || tx.type !== 'transaction' || !Array.isArray(tx.entry) || !tx.entry.length) return bad('$extract writes', 'no transaction Bundle with entries was returned');
    if (!isObj(written) || written.type !== 'transaction-response') return bad('$extract writes', 'the server did not answer with a transaction-response (nothing was written)');
    if (!Array.isArray(written.entry) || written.entry.length !== tx.entry.length || !written.entry.every(statusOk)) return bad('$extract writes', 'the server did not accept every entry');
    sent = tx.entry.map((e) => e.resource);
    return ok('$extract writes', `${sent.length} Observation(s) accepted`);
  });
  if (!first.ok) return { passed: false, checks };

  await run('read back', async () => {
    for (const o of sent) {
      const { status, body } = await read(o.id);
      if (status !== 200 || !isObj(body) || body.resourceType !== 'Observation') return bad('read back', `Observation/${o.id} answered ${status}`);
      const a = body.valueQuantity, b = o.valueQuantity;
      if (!isObj(a) || a.value !== b.value || (a.code || a.unit) !== (b.code || b.unit)) return bad('read back', `Observation/${o.id} holds another value than VCF sent`);
      if (!body.code || !body.code.coding || !body.code.coding.some((c) => c.system === o.code.coding[0].system && c.code === o.code.coding[0].code)) return bad('read back', `Observation/${o.id} holds another code than VCF sent`);
    }
    return ok('read back', `${sent.length} Observation(s) read, same code and value`);
  });

  await run('resend', async () => {
    const { status, json } = await sdc('$extract', [{ name: 'questionnaire-response', resource: done }]);
    const written = status === 200 && (param(json, 'written') || {}).resource;
    if (!written || !Array.isArray(written.entry) || !written.entry.every(statusOk)) return bad('resend', `the same $extract again was not accepted (VCF answered ${status})`);
    const { status: s, body } = await read(sent[0].id);
    return s === 200 && body && body.valueQuantity && body.valueQuantity.value === sent[0].valueQuantity.value ? ok('resend', 'accepted; the Observation is unchanged') : bad('resend', 'the Observation changed or is gone after a resend');
  });

  return { passed: checks.every((c) => c.ok), checks };
}

module.exports = { checkTier2 };
