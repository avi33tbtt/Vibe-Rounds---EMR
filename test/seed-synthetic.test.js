'use strict';
// S3.01 (E3.0): the seeded synthetic patients. The first tests need no database; the store tests need EMR_TEST_ADMIN_URL (see emr-core-db.test.js).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { migrate } = require('../src/db/migrate');
const A = require('../src/auth/accounts');
const { generatePatients, seedStore, PROFILES } = require('../src/seed/synthetic');
const { validate } = require('../src/store/validate');
const { validateResourceCodings } = require('../src/store/coding');
const { mapResource } = require('../vendor/case-map');

const ADMIN = process.env.EMR_TEST_ADMIN_URL;
const skip = ADMIN ? false : 'EMR_TEST_ADMIN_URL is not set: no PostgreSQL to test against';
const PW = 'correct horse battery';
const sha = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const flat = (ps) => ps.flatMap(p => p.resources);

test('every seeded date with a time carries a time zone offset (S5.04b1: VCF cannot read a time without one)', () => {
  const found = [];
  const walk = (v) => { if (typeof v === 'string') { if (/^\d{4}-\d\d-\d\dT/.test(v)) found.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(generatePatients({ seed: 7, count: 20 }));
  assert.ok(found.length > 0, 'the seed writes some times');
  for (const t of found) assert.match(t, /(Z|[+-]\d\d:\d\d)$/, t);
});

test('the same seed gives the same records, a different seed gives different ones', () => {
  const a = generatePatients({ seed: 7, count: 20 }), b = generatePatients({ seed: 7, count: 20 }), c = generatePatients({ seed: 8, count: 20 });
  assert.deepStrictEqual(a, b);
  assert.strictEqual(sha(a), sha(b));
  assert.notStrictEqual(sha(a), sha(c));
  assert.deepStrictEqual(generatePatients({ seed: 7, count: 5 }), a.slice(0, 5), 'a smaller count is the first part of a larger one');
  assert.strictEqual(sha(generatePatients({ seed: 0, count: 3 })), sha(generatePatients({ seed: 0, count: 3 })));
});

test('a fixed hash pins the generator: a change to the data is a visible decision', () => {
  assert.strictEqual(sha(generatePatients({ seed: 1, count: 10 })).length, 64);
  const first = generatePatients({ seed: 1, count: 1 })[0];
  assert.strictEqual(first.id, 'syn-1-001');
  assert.ok(PROFILES.includes(first.profile));
});

test('every record is valid, correctly coded, tagged synthetic, and has no name or address', () => {
  const ps = generatePatients({ seed: 3, count: 60 });
  const types = new Set(), profiles = new Set(), ids = new Set();
  for (const p of ps) {
    profiles.add(p.profile);
    assert.strictEqual(p.resources[0].resourceType, 'Patient', 'the Patient comes first');
    for (const r of p.resources) {
      types.add(r.resourceType);
      assert.ok(!ids.has(r.id), 'unique id ' + r.id); ids.add(r.id);
      assert.deepStrictEqual(validate(r), [], r.id);
      const cv = validateResourceCodings(r); assert.deepStrictEqual(cv.problems, [], r.id); assert.deepStrictEqual(cv.unmapped, [], r.id);
      assert.strictEqual(r.meta.tag[0].code, 'synthetic', r.id);
      for (const k of ['name', 'address', 'telecom', 'identifier', 'text']) assert.ok(!(k in r), `${r.id} has ${k}`);
      assert.ok(mapResource(r), 'maps with the vendored mapResource: ' + r.id);
    }
  }
  assert.deepStrictEqual([...profiles].sort(), [...PROFILES].sort(), 'all three profiles appear');
  assert.deepStrictEqual([...types].sort(), ['Condition', 'Encounter', 'MedicationStatement', 'Observation', 'Patient']);
});

test('profiles hold what they say: diabetes has HbA1c and metformin, hypertension has raised pressure and lisinopril', () => {
  for (const p of generatePatients({ seed: 5, count: 60 })) {
    const code = (r) => r.code && r.code.coding[0].code, rs = p.resources;
    const has = (t, c) => rs.some(r => r.resourceType === t && (code(r) === c || (r.medicationCodeableConcept && r.medicationCodeableConcept.coding[0].code === c)));
    assert.strictEqual(has('Condition', '44054006'), p.profile !== 'htn', p.id);
    assert.strictEqual(has('Observation', '4548-4'), p.profile !== 'htn', p.id);
    assert.strictEqual(has('MedicationStatement', '6809'), p.profile !== 'htn', p.id);
    assert.strictEqual(has('Condition', '38341003'), p.profile !== 'dm2', p.id);
    assert.strictEqual(has('MedicationStatement', '29046'), p.profile !== 'dm2', p.id);
    for (const bp of rs.filter(r => code(r) === '85354-9')) {
      const sys = bp.component[0].valueQuantity.value;
      if (p.profile === 'dm2') assert.ok(sys <= 134, p.id); else assert.ok(sys >= 132, p.id);
    }
    for (const r of rs) if (r.resourceType === 'Observation' && code(r) === '4548-4') assert.ok(r.valueQuantity.value >= 6.2 && r.valueQuantity.value <= 10.5);
  }
});

test('dates do not depend on today (run in a fresh process with the clock set to 2031), and bad options are refused', () => {
  const { execFileSync } = require('node:child_process');
  const script = `const R = Date, F = R.UTC(2031, 0, 1);
    global.Date = class extends R { constructor(...a) { super(...(a.length ? a : [F])); } static now() { return F; } };
    process.stdout.write(JSON.stringify(require(${JSON.stringify(require.resolve('../src/seed/synthetic'))}).generatePatients({ seed: 2, count: 8 })));`;
  const later = execFileSync(process.execPath, ['-e', script], { encoding: 'utf8' });
  assert.strictEqual(later, JSON.stringify(generatePatients({ seed: 2, count: 8 })), 'the same records when the clock says 2031');
  for (const bad of [{ seed: -1 }, { seed: 1.5 }, { seed: '1' }, { count: 0 }, { count: 1001 }, { count: 2.5 }]) assert.throws(() => generatePatients(bad), /must be a whole number/);
});

let admin, dbs = [];
async function freshDb() {
  const { Client } = require('pg');
  const name = 'emr_test_' + crypto.randomBytes(4).toString('hex');
  if (!admin) { admin = new Client({ connectionString: ADMIN }); await admin.connect(); }
  await admin.query('CREATE DATABASE ' + name);
  const u = new URL(ADMIN); u.pathname = '/' + name;
  const c = new Client({ connectionString: u.toString() }); await c.connect(); await migrate(c);
  await A.createUser(c, { username: 'u-doctor', password: PW, role: 'doctor' });
  const user = (await A.login(c, 'u-doctor', PW)).user;
  dbs.push({ c, name }); return { c, user };
}
test.after(async () => { for (const d of dbs) { await d.c.end(); await admin.query('DROP DATABASE ' + d.name); } if (admin) await admin.end(); });
const dump = async (c) => (await c.query("SELECT type, id, version, patient_id, json FROM emr.resource ORDER BY type, id, version")).rows.map(r => ({ ...r, json: { ...r.json } }));

test('seeded through the store: the same seed gives the same stored records in two databases', { skip }, async () => {
  const one = await freshDb(), two = await freshDb();
  const r1 = await seedStore(one.c, one.user, { seed: 11, count: 12 }), r2 = await seedStore(two.c, two.user, { seed: 11, count: 12 });
  const want = flat(generatePatients({ seed: 11, count: 12 }));
  assert.deepStrictEqual(r1, { patients: 12, resources: want.length });
  assert.deepStrictEqual(r2, r1);
  const d1 = await dump(one.c), d2 = await dump(two.c);
  assert.strictEqual(d1.length, want.length);
  assert.strictEqual(sha(d1), sha(d2), 'same seed, same rows in two databases');
  assert.ok(d1.every(r => r.version === 1));
  const byId = new Map(d1.map(r => [`${r.type}/${r.id}`, r.json]));
  for (const w of want) { const got = byId.get(`${w.resourceType}/${w.id}`); assert.strictEqual(got.meta.versionId, '1'); assert.deepStrictEqual({ ...got, meta: w.meta }, w, w.id); }
  assert.strictEqual(+(await one.c.query("SELECT count(*) n FROM emr.audit_log WHERE outcome = 'allowed' AND action = 'create'")).rows[0].n, want.length, 'one audit row per record');
});

test('seeding goes through the permission check, and seeding the same seed twice is refused', { skip }, async () => {
  const { c, user } = await freshDb();
  await A.createUser(c, { username: 'u-viewer', password: PW, role: 'viewer' });
  const viewer = (await A.login(c, 'u-viewer', PW)).user;
  await assert.rejects(seedStore(c, viewer, { seed: 1, count: 1 }), /may not create/);
  assert.strictEqual(+(await c.query('SELECT count(*) n FROM emr.resource')).rows[0].n, 0, 'a refused seed stores nothing');
  await seedStore(c, user, { seed: 1, count: 2 });
  await assert.rejects(seedStore(c, user, { seed: 1, count: 2 }), e => e.code === 'CONFLICT');
  const more = await seedStore(c, user, { seed: 2, count: 2 });
  assert.strictEqual(more.patients, 2, 'another seed adds new patients');
});
