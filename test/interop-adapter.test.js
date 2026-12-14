'use strict';
// S27.03a (W158): the source adapter against two mock servers that behave differently. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { loadSources } = require('../src/interop/registry');
const { discover, readPatient, FHIR_TYPES } = require('../src/interop/adapter');
const { capabilityStatement } = require('../src/fhir/capability');
const fixture = require('../contracts/fixtures/pt-fever-d.json');

const { sources } = loadSources(path.join(__dirname, '..', 'registry'));
const PID = 'pt-fever-d';
const all = fixture.entry.map((e) => e.resource);

// A mock source: `page` entries per page, `meta` added to every resource, `extra` resources, next links absolute or relative.
function server(base, { page = 100, meta, extra = [], absolute = false, metadata = capabilityStatement(), nextUrl, broken } = {}) {
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    const u = new URL(url), [type, id] = u.href.slice(base.length + 1).split('?')[0].split('/');
    const dress = (r) => (meta ? { ...r, meta: { ...r.meta, ...meta } } : r);
    const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
    if (type === 'metadata') return reply(metadata);
    if (type === broken) return reply({}, 403);
    const list = [...all, ...extra].filter((r) => r.resourceType === type).map(dress);
    if (id) return reply(list.find((r) => r.id === id), list.some((r) => r.id === id) ? 200 : 404);
    const off = Number(u.searchParams.get('_offset') || 0);
    u.searchParams.set('_offset', String(off + page));
    const next = nextUrl || (absolute ? u.href : `${type}${u.search}`);
    return reply({ resourceType: 'Bundle', type: 'searchset', entry: list.slice(off, off + page).map((resource) => ({ resource, search: { mode: 'match' } })),
      link: off + page < list.length ? [{ relation: 'next', url: next }] : [] });
  };
  return { base, fetch, asked };
}
const read = (id, s) => readPatient(sources.get(id), PID, s);
const EMR = 'https://emr.test/api/fhir', HAPI = 'http://localhost:8090/fhir';

test('two differently behaving sources give the same canonical resources, each with its own provenance', async () => {
  const a = await read('vibe-emr', server(EMR));
  const b = await read('hapi', server(HAPI, { page: 1, absolute: true, meta: { versionId: '7', lastUpdated: '2026-12-14T00:00:00Z', source: '#x' } }));
  assert.deepStrictEqual(a.problems, []);
  assert.deepStrictEqual(b.problems, []);
  assert.ok(a.complete && b.complete);
  assert.ok(a.records.length > 2);
  assert.deepStrictEqual(a.records.map((r) => r.resource), b.records.map((r) => r.resource));
  assert.deepStrictEqual(a.records.find((r) => r.resource.resourceType === 'Condition').resource.code, all.find((r) => r.resourceType === 'Condition').code);
  assert.strictEqual(b.records[0].provenance.source_id, 'hapi');
  assert.strictEqual(b.records[0].provenance.versionId, '7');
});

test('entered in error is left out and said; another patient\'s record makes the read incomplete', async () => {
  const cond = all.find((r) => r.resourceType === 'Condition');
  const wrong = { ...cond, id: 'c-err', verificationStatus: { coding: [{ code: 'entered-in-error' }] } };
  const a = await read('hapi', server(HAPI, { extra: [wrong] }));
  assert.ok(a.complete);
  assert.match(a.problems.join(), /c-err is entered in error/);
  const b = await read('hapi', server(HAPI, { extra: [{ ...cond, id: 'c-other', subject: { reference: 'Patient/someone' } }] }));
  assert.ok(!b.complete);
  assert.ok(!b.records.some((r) => r.resource.id === 'c-other'));
});

test('a refused type, a missing capability and a link outside the source are said, never passed off as complete', async () => {
  const a = await read('hapi', server(HAPI, { broken: 'Observation' }));
  assert.ok(!a.complete);
  assert.match(a.problems.join(), /Observation was not read: the server answered 403/);
  const short = capabilityStatement({ types: [{ type: 'Patient', interactions: ['read'] }] });
  const d = await discover(sources.get('hapi'), server(HAPI, { metadata: short }));
  assert.deepStrictEqual(d.resources, { Patient: ['read'] });
  assert.ok(!(await read('hapi', server(HAPI, { metadata: short }))).complete);
  const s = server(HAPI, { page: 1, nextUrl: 'https://elsewhere.test/steal', extra: [{ ...all.find((r) => r.resourceType === 'Observation'), id: 'o-more' }] });
  const b = await read('hapi', s);
  assert.match(b.problems.join(), /outside the source/);
  assert.ok(!s.asked.some((u) => u.includes('elsewhere')));
  await assert.rejects(readPatient(sources.get('hapi'), '../x', s), /patient id/);
});

test('the adapter reads the same types the EMR serves', () => {
  assert.deepStrictEqual(FHIR_TYPES, require('../src/fhir/capability').FHIR_TYPES);
});
