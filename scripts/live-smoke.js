'use strict';
// S12.14c: smoke test for the live EMR + VCF pair. PROTOTYPE. Synthetic data only. Not for clinical use.
// Steps: sign in, register a synthetic patient (tagged), open the chart, record a fever, get a suggestion, open the form, fill it,
// save it, and check the form is not suggested again. Stops at the first step that fails and names it (exit code 1).
// Run:  SMOKE_EMR_URL=https://vibe-rounds-emr.onrender.com SMOKE_USER=... SMOKE_PASSWORD=... node scripts/live-smoke.js
//   SMOKE_FORM_ID (default body-temperature)  SMOKE_FEVER_CODE (default 386661006, SNOMED CT fever)
// Local:  npm run stack, then SMOKE_EMR_URL=http://127.0.0.1:3070 with the stack's doctor account.
// The password is never printed. The patient it creates is named "Smoke <timestamp>" with family "Synthetic" and stays in the record
// (the EMR has no hard delete); do not point this at a record that holds anything real.
const FIRST = (items) => { for (const i of items || []) { if (i.type !== 'group' && i.type !== 'display') return i; const f = FIRST(i.item); if (f) return f; } return null; };

class StepError extends Error { constructor(step, message) { super(message); this.step = step; } }

async function runSmoke({ base, username, password, formId = 'body-temperature', feverCode = '386661006', fetchImpl = fetch, now = () => new Date(), log = () => {} }) {
  if (!/^https?:\/\/[^\s/]+$/.test(String(base || ''))) throw new StepError('config', 'SMOKE_EMR_URL must be http(s)://host[:port] with no path');
  if (!username || !password) throw new StepError('config', 'SMOKE_USER and SMOKE_PASSWORD are required');
  let cookie = '';
  const send = async (step, method, path, body, okStatuses = [200, 201]) => {
    let res;
    try {
      res = await fetchImpl(base + path, { method, headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) { throw new StepError(step, `cannot reach ${base}: ${e.cause && e.cause.code ? e.cause.code : e.message}`); }
    let json = null; try { json = await res.json(); } catch (e) { /* not JSON */ }
    if (!okStatuses.includes(res.status)) throw new StepError(step, `${method} ${path.split('?')[0]} answered ${res.status} ${JSON.stringify(json && json.error ? json.error : json).slice(0, 200)}`);
    return { res, json: json || {} };
  };
  const steps = [];
  const step = async (name, fn) => { const out = await fn(); steps.push(name); log(`ok   ${name}`); return out; };

  await step('sign in', async () => {
    const { res } = await send('sign in', 'POST', '/api/auth/login', { username, password });
    cookie = (res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || '']).map((c) => c.split(';')[0]).filter(Boolean).join('; ');
    if (!cookie) throw new StepError('sign in', 'signed in but no session cookie came back');
  });
  const tag = now().toISOString().replace(/\D/g, '').slice(0, 14);
  const { patient } = await step('register patient', async () => (await send('register patient', 'POST', '/api/patients', { family: 'Synthetic', given: `Smoke ${tag}`, gender: 'female', birthDate: '1980-05-04' })).json);
  if (!patient || !patient.id) throw new StepError('register patient', 'no patient id came back');
  const id = patient.id;
  await step('open chart', async () => {
    const { json } = await send('open chart', 'GET', `/api/patients/${encodeURIComponent(id)}/chart`);
    if (!json.patient || json.patient.id !== id) throw new StepError('open chart', 'the chart is not the patient just registered');
  });
  await step('record fever', () => send('record fever', 'POST', `/api/patients/${encodeURIComponent(id)}/problems`, { code: feverCode }));
  const suggestUrl = `/api/patients/${encodeURIComponent(id)}/suggest`;
  const suggested = await step('get suggestion', async () => {
    const { json } = await send('get suggestion', 'POST', suggestUrl, {});
    if (json.status === 'unavailable') throw new StepError('get suggestion', `VCF unavailable: ${json.reason || 'no reason given'} (check EMR_VCF_URL, EMR_VCF_ALLOWED_HOSTS, EMR_VCF_TOKEN and VCF_API_TOKEN)`);
    const s = (json.suggestions || []).find((x) => x.formId === formId);
    if (!s) throw new StepError('get suggestion', `${formId} was not suggested (got ${(json.suggestions || []).map((x) => x.formId).join(', ') || 'nothing'}); is the fever relation activated in VCF, and demo mode ON if it is a draft?`);
    return s;
  });
  const q = `?formId=${encodeURIComponent(formId)}&version=${suggested.formVersion}`;
  const item = await step('open form', async () => {
    const { json } = await send('open form', 'GET', `/api/patients/${encodeURIComponent(id)}/questionnaire${q}`);
    if (json.status !== 'ok') throw new StepError('open form', `form not available: ${json.reason || json.status}`);
    const first = FIRST(json.questionnaire && json.questionnaire.item);
    if (!first) throw new StepError('open form', 'the form has no question to fill');
    return first;
  });
  const response = { resourceType: 'QuestionnaireResponse', questionnaire: `urn:vcf:questionnaire:${formId}|${suggested.formVersion}`, status: 'completed',
    subject: { reference: `Patient/${id}` }, authored: now().toISOString(), item: [{ linkId: item.linkId, answer: [{ valueDecimal: 38.6 }] }] };
  const extracted = await step('fill form (extract)', async () => {
    const { json } = await send('fill form (extract)', 'POST', `/api/patients/${encodeURIComponent(id)}/extract${q}`, response);
    if (json.status !== 'ok' || !json.observations || !json.observations.length) throw new StepError('fill form (extract)', `nothing extracted: ${json.status}`);
    return json;
  });
  await step('save form', async () => {
    const { json } = await send('save form', 'POST', `/api/patients/${encodeURIComponent(id)}/forms/save`, { formId, version: suggested.formVersion, response, reviewed: extracted.observations.map((o) => o.id) }, [201]);
    if (json.status !== 'saved') throw new StepError('save form', `not saved: ${json.status}`);
  });
  await step('not suggested again', async () => {
    const { json } = await send('not suggested again', 'POST', suggestUrl, {});
    if ((json.suggestions || []).some((x) => x.formId === formId)) throw new StepError('not suggested again', `${formId} is still suggested after it was saved`);
  });
  return { patientId: id, steps };
}

module.exports = { runSmoke, StepError };

if (require.main === module) {
  runSmoke({ base: (process.env.SMOKE_EMR_URL || '').replace(/\/+$/, ''), username: process.env.SMOKE_USER, password: process.env.SMOKE_PASSWORD,
    formId: process.env.SMOKE_FORM_ID || undefined, feverCode: process.env.SMOKE_FEVER_CODE || undefined, log: (m) => console.log(m) })
    .then((r) => { console.log(`PASS: ${r.steps.length} steps, synthetic patient ${r.patientId}`); })
    .catch((e) => { console.error(`FAIL at step "${e.step || 'unknown'}": ${e.message}`); process.exit(1); });
}
