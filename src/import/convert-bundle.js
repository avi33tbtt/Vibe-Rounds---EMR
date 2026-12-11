'use strict';
// S12.17a: turns a Bundle from outside (a Synthea or HAPI file: transaction, batch or searchset; or a collection) into the `collection` Bundle that
// checkBundle accepts. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
//   convertBundle(bundle, { patient }) -> { ok, bundle?, changes: [{ entry, message }], choose?: [{ id, name }], problems: [{ entry, message }] }
// Nothing is guessed silently: every change is listed in `changes`. What it does:
//   - transaction, batch, searchset and collection are read; any other Bundle type is refused
//   - an entry without a resource is dropped (listed); only `resource` is kept (fullUrl, request, response, search are not)
//   - a resource without a usable id takes it from a `urn:uuid:` fullUrl, else a stable new id (`imp-` and 16 hex of a hash of its place); listed
//   - references `urn:uuid:...`, absolute URLs and `Type/id` are rewritten to `Type/id` of the entry they point at; one that points at nothing in the file is left as written and listed
//   - several Patients: no choice is made. The answer is `choose` (id and name of each), and nothing else, until `patient` names one; then only that Patient and what refers to it are kept (the rest is listed with counts)
// Duplicates, bad codes and the rest are left to checkBundle. Self-test:  node src/import/convert-bundle.js --selftest
const crypto = require('node:crypto');
const ID = /^[A-Za-z0-9.-]{1,64}$/;
const KINDS = new Set(['transaction', 'batch', 'searchset', 'collection']);
const URN = /^urn:uuid:([A-Za-z0-9.-]{1,64})$/i;
const REL = /(?:^|\/)([A-Z][A-Za-z]+)\/([A-Za-z0-9.-]{1,64})(?:\/_history\/[A-Za-z0-9.-]{1,64})?$/;
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

function patientName(p) {
  const n = Array.isArray(p.name) && isObj(p.name[0]) ? p.name[0] : null;
  if (!n) return '';
  if (typeof n.text === 'string' && n.text) return n.text.slice(0, 120);
  return [...(Array.isArray(n.given) ? n.given : []), n.family].filter((x) => typeof x === 'string' && x).join(' ').slice(0, 120);
}

function convertBundle(bundle, { patient } = {}) {
  const changes = [], problems = [];
  const note = (entry, message) => changes.push({ entry, message });
  const refuse = (message) => ({ ok: false, changes, problems: [{ entry: null, message }] });
  if (!isObj(bundle) || bundle.resourceType !== 'Bundle') return refuse('the file must be a FHIR Bundle');
  if (!KINDS.has(bundle.type)) return refuse(`a Bundle of type "${bundle.type}" cannot be converted; use transaction, batch, searchset or collection`);
  if (!Array.isArray(bundle.entry) || !bundle.entry.length) return refuse('the Bundle has no entries');

  // pass 1: resources, their ids, and where each can be found
  const items = [];
  bundle.entry.forEach((e, i) => {
    const r = e && e.resource;
    if (!isObj(r) || typeof r.resourceType !== 'string') { note(i, 'entry dropped: it has no resource'); return; }
    const copy = JSON.parse(JSON.stringify(r));
    const fullUrl = typeof e.fullUrl === 'string' ? e.fullUrl : '';
    if (typeof copy.id !== 'string' || !ID.test(copy.id)) {
      const urn = URN.exec(fullUrl);
      if (urn) { copy.id = urn[1]; note(i, `${copy.resourceType}: id taken from fullUrl ${fullUrl}`); }
      else {
        copy.id = 'imp-' + crypto.createHash('sha256').update(`${i}|${copy.resourceType}|${fullUrl}|${typeof r.id === 'string' ? r.id : ''}`).digest('hex').slice(0, 16);
        note(i, `${copy.resourceType}: no usable id${typeof r.id === 'string' ? ` ("${r.id.slice(0, 40)}")` : ''}; new id ${copy.id}`);
      }
    }
    items.push({ entry: i, fullUrl, original: typeof r.id === 'string' ? r.id : null, resource: copy });
  });
  const where = new Map();   // text a reference may use -> 'Type/id'
  for (const it of items) {
    const key = `${it.resource.resourceType}/${it.resource.id}`;
    if (it.fullUrl) where.set(it.fullUrl, key);
    if (it.original && it.original !== it.resource.id) where.set(`${it.resource.resourceType}/${it.original}`, key);
    if (!where.has(key)) where.set(key, key);
  }
  const have = new Set(items.map((it) => `${it.resource.resourceType}/${it.resource.id}`));

  // pass 2: references
  const unresolved = new Map();
  const walk = (x, it) => {
    if (Array.isArray(x)) return x.forEach((v) => walk(v, it));
    if (!isObj(x)) return;
    for (const [k, v] of Object.entries(x)) {
      if (k === 'reference' && typeof v === 'string' && !v.startsWith('#')) {
        let to = where.get(v);
        if (!to) { const m = REL.exec(v); if (m && have.has(`${m[1]}/${m[2]}`)) to = `${m[1]}/${m[2]}`; }
        if (to) { if (to !== v) { x[k] = to; if (!/^[A-Z][A-Za-z]+\/[A-Za-z0-9.-]+$/.test(v)) note(it.entry, `${it.resource.resourceType}: reference ${v.slice(0, 80)} written as ${to}`); else note(it.entry, `${it.resource.resourceType}: reference ${v} written as ${to} (new id)`); } }
        else unresolved.set(`${it.entry}|${v}`, { entry: it.entry, text: `${it.resource.resourceType}: reference ${v.slice(0, 80)} points at nothing in the file; left as written` });
      } else walk(v, it);
    }
  };
  items.forEach((it) => walk(it.resource, it));
  for (const u of unresolved.values()) note(u.entry, u.text);

  // several Patients: choose one, never guess
  const pats = items.filter((it) => it.resource.resourceType === 'Patient');
  let kept = items;
  if (pats.length > 1) {
    const list = pats.map((it) => ({ id: it.resource.id, name: patientName(it.resource) }));
    if (!patient) return { ok: false, changes, choose: list, problems: [{ entry: null, message: `the file holds ${pats.length} Patients; say which one to import` }] };
    const pick = pats.find((it) => it.resource.id === patient || where.get(patient) === `Patient/${it.resource.id}`);
    if (!pick) return { ok: false, changes, choose: list, problems: [{ entry: null, message: `no Patient "${String(patient).slice(0, 64)}" in the file; say which one to import` }] };
    const mine = (r) => {
      const refs = [];
      (function scan(x) { if (Array.isArray(x)) x.forEach(scan); else if (isObj(x)) for (const [k, v] of Object.entries(x)) { if (k === 'reference' && typeof v === 'string') refs.push(v); else scan(v); } })(r);
      return refs.includes(`Patient/${pick.resource.id}`);
    };
    const dropped = {};
    kept = items.filter((it) => {
      const r = it.resource;
      const ok = r.resourceType === 'Patient' ? it === pick : mine(r) || !items.some((o) => o.resource.resourceType === 'Patient' && (JSON.stringify(r).includes(`Patient/${o.resource.id}"`)));
      if (!ok) dropped[r.resourceType] = (dropped[r.resourceType] || 0) + 1;
      return ok;
    });
    note(null, `kept Patient/${pick.resource.id} and what refers to it; left out: ${Object.entries(dropped).map(([t, n]) => `${n} ${t}`).join(', ') || 'nothing'}`);
  }
  return { ok: true, bundle: { resourceType: 'Bundle', type: 'collection', entry: kept.map((it) => ({ resource: it.resource })) }, changes, problems };
}

module.exports = { convertBundle };

function selftest() {
  const assert = require('node:assert');
  const P = (id, fam) => ({ resourceType: 'Patient', id, name: [{ family: fam, given: ['A'] }] });
  const tx = { resourceType: 'Bundle', type: 'transaction', entry: [
    { fullUrl: 'urn:uuid:11111111-1111-1111-1111-111111111111', resource: { resourceType: 'Patient', name: [{ family: 'Test', given: ['Ann'] }] }, request: { method: 'POST', url: 'Patient' } },
    { fullUrl: 'urn:uuid:22222222-2222-2222-2222-222222222222', resource: { resourceType: 'Condition', code: { text: 'x' }, subject: { reference: 'urn:uuid:11111111-1111-1111-1111-111111111111' } } },
    { fullUrl: 'http://example.org/fhir/Observation/o1', resource: { resourceType: 'Observation', id: 'o1', subject: { reference: 'http://example.org/fhir/Patient/ignored' }, performer: [{ reference: 'Practitioner/zz' }] } },
    { fullUrl: 'http://example.org/fhir/Encounter/x', resource: { resourceType: 'Encounter', id: 'bad id!', subject: { reference: 'urn:uuid:11111111-1111-1111-1111-111111111111' } } },
    { request: { method: 'DELETE', url: 'Patient/9' } } ] };
  const r = convertBundle(tx);
  assert.ok(r.ok); assert.strictEqual(r.bundle.type, 'collection'); assert.strictEqual(r.bundle.entry.length, 4);
  const ids = r.bundle.entry.map((e) => `${e.resource.resourceType}/${e.resource.id}`);
  assert.strictEqual(ids[0], 'Patient/11111111-1111-1111-1111-111111111111', 'id from a urn:uuid fullUrl');
  assert.strictEqual(r.bundle.entry[1].resource.subject.reference, 'Patient/11111111-1111-1111-1111-111111111111', 'urn reference rewritten');
  assert.match(ids[3], /^Encounter\/imp-[0-9a-f]{16}$/, 'a bad id gets a stable new id');
  assert.strictEqual(r.bundle.entry[3].resource.subject.reference, 'Patient/11111111-1111-1111-1111-111111111111');
  assert.strictEqual(r.bundle.entry[2].resource.performer[0].reference, 'Practitioner/zz', 'an unknown reference is left as written');
  assert.ok(r.changes.some((c) => /dropped: it has no resource/.test(c.message)) && r.changes.some((c) => /Practitioner\/zz points at nothing/.test(c.message)) && r.changes.some((c) => /Observation: reference http:\/\/example.org\/fhir\/Patient\/ignored points at nothing/.test(c.message)), 'every change is listed');
  assert.deepStrictEqual(convertBundle(tx).bundle, r.bundle, 'the same file gives the same ids');
  assert.deepStrictEqual(tx.entry[0].resource, { resourceType: 'Patient', name: [{ family: 'Test', given: ['Ann'] }] }, 'the input is not changed');
  // a searchset and an absolute URL to an entry in the file
  const ss = convertBundle({ resourceType: 'Bundle', type: 'searchset', entry: [{ fullUrl: 'http://h/fhir/Patient/p1', resource: P('p1', 'S') }, { fullUrl: 'http://h/fhir/Condition/c1', resource: { resourceType: 'Condition', id: 'c1', subject: { reference: 'http://h/fhir/Patient/p1/_history/2' } } }] });
  assert.strictEqual(ss.bundle.entry[1].resource.subject.reference, 'Patient/p1');
  // refusals
  for (const b of [null, { resourceType: 'Patient' }, { resourceType: 'Bundle', type: 'document', entry: [{}] }, { resourceType: 'Bundle', type: 'collection', entry: [] }]) assert.strictEqual(convertBundle(b).ok, false);
  // several Patients
  const two = { resourceType: 'Bundle', type: 'collection', entry: [{ resource: P('a', 'Aa') }, { resource: P('b', 'Bb') },
    { resource: { resourceType: 'Condition', id: 'ca', subject: { reference: 'Patient/a' } } }, { resource: { resourceType: 'Condition', id: 'cb', subject: { reference: 'Patient/b' } } }] };
  const c = convertBundle(two);
  assert.deepStrictEqual([c.ok, c.bundle, c.choose], [false, undefined, [{ id: 'a', name: 'A Aa' }, { id: 'b', name: 'A Bb' }]], 'no choice made for the sender');
  const b = convertBundle(two, { patient: 'b' });
  assert.deepStrictEqual(b.bundle.entry.map((e) => `${e.resource.resourceType}/${e.resource.id}`), ['Patient/b', 'Condition/cb']);
  assert.ok(b.changes.some((x) => /kept Patient\/b.*1 Patient, 1 Condition/.test(x.message)));
  assert.strictEqual(convertBundle(two, { patient: 'zzz' }).ok, false);
  // the result passes the checker where the content is valid
  const { checkBundle } = require('./check-bundle');
  const ok = convertBundle({ resourceType: 'Bundle', type: 'transaction', entry: [{ fullUrl: 'urn:uuid:aaaaaaaa-0000-0000-0000-000000000001', resource: { resourceType: 'Patient', name: [{ family: 'T' }], gender: 'female', birthDate: '1980-01-01' } }] });
  assert.strictEqual(checkBundle(ok.bundle).problems.filter((p) => /collection|id must/.test(p.message)).length, 0);
  console.log('src/import/convert-bundle.js selftest: ok');
}
if (require.main === module && process.argv.includes('--selftest')) selftest();
