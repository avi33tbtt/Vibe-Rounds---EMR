'use strict';
// S19.08d1 (W14): tier 3 check: tier 2 plus write-back by any client, not only through VCF. PROTOTYPE. Synthetic data only. Not for clinical use.
//   checkTier3({ base, vcf, patientId, formId, token, vcfToken, fetch, vcfFetch, asOf, runId, now, tier2 }) -> { passed, checks: [{ name, ok, detail }] }
// Tier 3 (D-19a: "adds write-back"; defined in D-19j) = tier 2, and the server at `base`, for a write the check makes itself (a body temperature Observation, LOINC 8310-5, Cel):
//   capability   the CapabilityStatement states the `transaction` interaction;
//   write        a transaction Bundle (one PUT Observation/<own id>) is answered 2xx per entry;
//   read back    the Observation is read with the same code and value;
//   resend       the same Bundle again is accepted and leaves one Observation, unchanged;
//   all or none  a transaction with one good new Observation and one broken entry is refused, and the good one is not stored.
// This WRITES Observations for `patientId` (default pt-fever-d). Use a throwaway or synthetic server. `fetch` carries the server's sign-in; `tier2` is the tier 2 check (replaceable in tests).
const { checkTier2 } = require('./tier2');

const ok = (name, detail = '') => ({ name, ok: true, detail });
const bad = (name, detail) => ({ name, ok: false, detail });
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const is2xx = (e) => isObj(e) && isObj(e.response) && /^2\d\d\b/.test(String(e.response.status));

async function checkTier3({ base, vcf, patientId = 'pt-fever-d', formId, token, vcfToken, fetch: f = fetch, vcfFetch = f, asOf, runId, now = () => new Date(), tier2 = checkTier2 }) {
  const t2 = await tier2({ base, vcf, patientId, formId, token, vcfToken, fetch: f, vcfFetch, asOf });
  const checks = t2.checks.map((c) => ({ ...c, name: 'tier 2: ' + c.name }));
  if (!t2.passed) return { passed: false, checks: [...checks, bad('tier 2', 'not met, so the write checks were not run')] };
  const run = async (name, fn) => { try { const c = await fn(); checks.push(c); return c; } catch (e) { const c = bad(name, `could not be done: ${e.message}`); checks.push(c); return c; } };

  const rid = runId || `${now().getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const obs = (id, value) => ({ resourceType: 'Observation', id, status: 'final', category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }], code: { coding: [{ system: 'http://loinc.org', code: '8310-5', display: 'Body temperature' }] }, subject: { reference: `Patient/${patientId}` }, effectiveDateTime: now().toISOString(), valueQuantity: { value, unit: 'Cel', system: 'http://unitsofmeasure.org', code: 'Cel' } });
  const entry = (o) => ({ resource: o, request: { method: 'PUT', url: `Observation/${o.id}` } });
  const tx = (...o) => ({ resourceType: 'Bundle', type: 'transaction', entry: o.map(entry) });
  const post = async (bundle) => { const r = await f(base, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/fhir+json', accept: 'application/fhir+json' }, body: JSON.stringify(bundle) }); let body = null; try { body = await r.json(); } catch { /* */ } return { status: r.status, body }; };
  const read = async (id) => { const r = await f(`${base}/Observation/${encodeURIComponent(id)}`, { headers: { accept: 'application/fhir+json' }, redirect: 'error' }); let body = null; try { body = await r.json(); } catch { /* */ } return { status: r.status, body }; };
  const accepted = (r, n) => r.status >= 200 && r.status < 300 && isObj(r.body) && r.body.type === 'transaction-response' && Array.isArray(r.body.entry) && r.body.entry.length === n && r.body.entry.every(is2xx);
  const same = (b, o) => isObj(b) && b.resourceType === 'Observation' && isObj(b.valueQuantity) && b.valueQuantity.value === o.valueQuantity.value && Array.isArray((b.code || {}).coding) && b.code.coding.some((c) => c.system === 'http://loinc.org' && c.code === '8310-5');

  await run('capability: transaction', async () => {
    const r = await f(`${base}/metadata`, { headers: { accept: 'application/fhir+json' }, redirect: 'error' });
    const cs = await r.json();
    const has = r.status === 200 && Array.isArray(cs.rest) && cs.rest.some((x) => Array.isArray(x.interaction) && x.interaction.some((i) => i && i.code === 'transaction'));
    return has ? ok('capability: transaction', 'the CapabilityStatement states transaction') : bad('capability: transaction', 'the CapabilityStatement does not state the transaction interaction');
  });

  const o = obs(`tier3-${rid}`, 37.1);
  const wrote = await run('write', async () => {
    const r = await post(tx(o));
    return accepted(r, 1) ? ok('write', `Observation/${o.id} accepted`) : bad('write', `the transaction was not accepted (answered ${r.status})`);
  });
  if (!wrote.ok) return { passed: false, checks };

  await run('read back', async () => { const { status, body } = await read(o.id); return status === 200 && same(body, o) ? ok('read back', 'same code and value') : bad('read back', `Observation/${o.id} answered ${status} or holds another code or value`); });

  await run('resend', async () => {
    const r = await post(tx(o));
    if (!accepted(r, 1)) return bad('resend', `the same transaction again was not accepted (answered ${r.status})`);
    // no-cache: a server (stock HAPI) may answer a repeated search from a cached result that is older than the write (found in CI job hapi, 2026-12-15)
    const s = await f(`${base}/Observation?patient=${encodeURIComponent(patientId)}&_count=100`, { headers: { accept: 'application/fhir+json', 'cache-control': 'no-cache' }, redirect: 'error' });
    const b = await s.json();
    const n = s.status === 200 && Array.isArray(b.entry) ? b.entry.filter((e) => e.resource && e.resource.id === o.id).length : -1;
    const { body } = await read(o.id);
    return n === 1 && same(body, o) ? ok('resend', 'accepted; still one Observation, unchanged') : bad('resend', n === 1 ? 'the Observation changed after a resend' : `${n} copies of the Observation after a resend (search answered ${s.status})`);
  });

  await run('all or none', async () => {
    const good = obs(`tier3-${rid}-b`, 36.9), broken = obs(`tier3-${rid}-c`, 'not a number');
    const r = await post(tx(good, broken));
    if (r.status >= 200 && r.status < 300) return bad('all or none', 'a transaction with a broken entry was accepted');
    const { status } = await read(good.id);
    return status === 404 || status === 410 ? ok('all or none', `refused (${r.status}); the good entry was not stored`) : bad('all or none', `refused (${r.status}), but the good entry was stored (read answered ${status}): the transaction is not all or none`);
  });

  return { passed: checks.every((c) => c.ok), checks };
}

module.exports = { checkTier3 };
