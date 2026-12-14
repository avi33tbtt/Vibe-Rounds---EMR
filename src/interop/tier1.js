'use strict';
// S19.08a (W14): tier 1 check, read only: can a FHIR server feed recommendations and analytics? PROTOTYPE. Synthetic data only. Not for clinical use.
//   checkTier1({ base, patientId, fetch }) -> { passed, checks: [{ name, ok, detail }] }
// Tier 1 (D-19a) = FHIR R4 CapabilityStatement; read and search-type of the six types of D-19b; Patient read by id; searches by `patient` return a searchset of the asked type; an unknown id is 404.
// Reads only, nothing is written. The caller's `fetch` adds any sign-in (a bearer token, SMART). No dependencies.
const { FHIR_TYPES } = require('./adapter');

const ok = (name, detail = '') => ({ name, ok: true, detail });
const bad = (name, detail) => ({ name, ok: false, detail });

async function get(base, p, f) {
  const r = await f(`${base}/${p}`, { headers: { accept: 'application/fhir+json' }, redirect: 'error' });
  let body = null; try { body = await r.json(); } catch { /* not JSON */ }
  return { status: r.status, body };
}

async function checkTier1({ base, patientId = 'pt-dm2-a', fetch: f = fetch }) {
  const checks = [];
  const run = async (name, fn) => { try { checks.push(await fn()); } catch (e) { checks.push(bad(name, `could not be done: ${e.message}`)); } };

  await run('capability statement', async () => {
    const { status, body } = await get(base, 'metadata', f);
    if (status !== 200 || !body || body.resourceType !== 'CapabilityStatement') return bad('capability statement', `/metadata answered ${status} and is not a CapabilityStatement`);
    if (!/^4\.0\./.test(String(body.fhirVersion))) return bad('capability statement', `FHIR version ${body.fhirVersion}, R4 (4.0.x) needed`);
    const served = new Map((body.rest || []).filter((x) => x.mode === 'server').flatMap((x) => x.resource || []).map((r) => [r.type, (r.interaction || []).map((i) => i.code)]));
    const lacking = FHIR_TYPES.filter((t) => !(served.get(t) || []).includes('read') || !(served.get(t) || []).includes('search-type'));
    return lacking.length ? bad('capability statement', `read and search-type not stated for ${lacking.join(', ')}`) : ok('capability statement', `R4, read and search-type for ${FHIR_TYPES.length} types`);
  });

  await run('read patient', async () => {
    const { status, body } = await get(base, `Patient/${patientId}`, f);
    return status === 200 && body && body.resourceType === 'Patient' && body.id === patientId ? ok('read patient', patientId) : bad('read patient', `Patient/${patientId} answered ${status}`);
  });

  for (const type of FHIR_TYPES.filter((t) => t !== 'Patient')) {
    await run(`search ${type}`, async () => {
      const { status, body } = await get(base, `${type}?patient=${encodeURIComponent(patientId)}`, f);
      if (status !== 200 || !body || body.resourceType !== 'Bundle' || body.type !== 'searchset') return bad(`search ${type}`, `answered ${status}, not a searchset Bundle`);
      const wrong = (body.entry || []).filter((e) => !e.resource || e.resource.resourceType !== type);
      return wrong.length ? bad(`search ${type}`, `${wrong.length} entries are not ${type}`) : ok(`search ${type}`, `${(body.entry || []).length} entries`);
    });
  }

  await run('unknown id', async () => {
    const { status } = await get(base, 'Patient/no-such-patient-x9', f);
    return status === 404 ? ok('unknown id', '404') : bad('unknown id', `Patient/no-such-patient-x9 answered ${status}, 404 needed`);
  });

  return { passed: checks.every((c) => c.ok), checks };
}

module.exports = { checkTier1 };
