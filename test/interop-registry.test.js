'use strict';
// S27.02 (W157): the source registry: both sources are described; a malformed config is refused. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadSources, validateSource } = require('../src/interop/registry');
const { capabilityStatement, FHIR_VERSION } = require('../src/fhir/capability');
const RULES = require('../contracts/coding-rules.json');

const dir = path.join(__dirname, '..', 'registry');
const good = () => JSON.parse(fs.readFileSync(path.join(dir, 'hapi.json'), 'utf8'));

test('both sources are described and load with no problem', () => {
  const { sources, problems } = loadSources(dir);
  assert.deepStrictEqual(problems, []);
  assert.deepStrictEqual([...sources.keys()], ['hapi', 'vibe-emr']);
  for (const s of sources.values()) for (const t of s.terminology) assert.ok(RULES.systems[t], t);
});

test('the EMR config says what the EMR CapabilityStatement says', () => {
  const s = loadSources(dir).sources.get('vibe-emr');
  assert.strictEqual(s.fhir_version, FHIR_VERSION);
  const served = Object.fromEntries(capabilityStatement().rest[0].resource.map((r) => [r.type, r.interaction.map((i) => i.code)]));
  assert.deepStrictEqual(s.capabilities.resources, served);
});

test('a malformed config is refused in words', () => {
  const cases = [
    [{ source_id: 'Bad Id' }, /source_id/], [{ name: '' }, /name is required/], [{ fhir_version: '3.0.2' }, /fhir_version/],
    [{ base_url: 'http://example.org/fhir' }, /https/], [{ base_url: 'https://u:p@example.org/fhir' }, /password/], [{ base_url: { env: 'x' } }, /environment variable/],
    [{ profiles: 'us-core' }, /profiles/], [{ terminology: ['icd10'] }, /terminology/], [{ capabilities: { resources: {} } }, /at least one/],
    [{ capabilities: { resources: { Patient: ['delete'] } } }, /Patient must list/], [{ auth: { type: 'magic' } }, /auth\.type/],
    [{ auth: { type: 'bearer', token: 'abc' } }, /"token" is not a known field/], [{ client_secret: 'abc' }, /"client_secret" is not a known field/],
    [{ verified: 'yes' }, /verified/],
  ];
  for (const [change, words] of cases) assert.match(validateSource({ ...good(), ...change }).join('; '), words, JSON.stringify(change));
  for (const missing of ['source_id', 'fhir_version', 'base_url', 'profiles', 'terminology', 'capabilities', 'auth', 'verified']) {
    const c = good(); delete c[missing];
    assert.ok(validateSource(c).length, `${missing} missing`);
  }
  for (const v of [null, [], 'x']) assert.ok(validateSource(v).length);
});

test('a bad file is named and the others still load', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.writeFileSync(path.join(tmp, 'hapi.json'), JSON.stringify(good()));
  fs.writeFileSync(path.join(tmp, 'other.json'), JSON.stringify(good()));
  fs.writeFileSync(path.join(tmp, 'broken.json'), '{');
  const { sources, problems } = loadSources(tmp);
  assert.deepStrictEqual([...sources.keys()], ['hapi']);
  assert.match(problems.join('; '), /broken\.json: not valid JSON.*other\.json: the file name must be/);
  assert.match(loadSources(path.join(tmp, 'absent')).problems[0], /cannot read/);
});
