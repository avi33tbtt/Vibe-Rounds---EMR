'use strict';
// S19.06b (W12): the HAPI fever-patient check's own pieces. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { feverNoTemperature, prefetchFrom, compareCards, request } = require('../scripts/vcf-hapi');

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'contracts', 'fixtures', 'pt-fever-d.json'), 'utf8'));

test('the check patient has a fever and no observation at all; prefetch holds it with empty lists', () => {
  const b = feverNoTemperature(fixture), p = prefetchFrom(b, 'pt-fever-nt');
  assert.deepStrictEqual(b.entry.map((e) => e.resource.resourceType), ['Patient', 'Condition']);
  assert.strictEqual(b.entry[1].resource.subject.reference, 'Patient/pt-fever-nt');
  assert.strictEqual(p.patient.id, 'pt-fever-nt');
  assert.deepStrictEqual(p.conditions.entry.map((e) => e.resource.id), ['cond-fever-nt']);
  assert.deepStrictEqual(p.observations.entry, []);
  assert.deepStrictEqual(p.responses.entry, []);
  for (const k of ['conditions', 'observations', 'responses']) assert.strictEqual(p[k].resourceType, 'Bundle');
  assert.throws(() => prefetchFrom(b, 'nobody'), /no Patient nobody/);
});

test('the request is a patient-view call for the fever patient; fhirServer only when given', () => {
  const r = request({ fhirServer: 'http://h/fhir' });
  assert.deepStrictEqual([r.hook, r.context.patientId, r.fhirServer, r.prefetch], ['patient-view', 'pt-fever-nt', 'http://h/fhir', undefined]);
});

test('equal cards pass; different, missing or empty cards are named', () => {
  const c = { cards: [{ summary: 'a', links: [{ url: 'u' }] }] };
  assert.deepStrictEqual(compareCards(c, JSON.parse(JSON.stringify(c))), []);
  assert.match(compareCards(c, { cards: [] }).join(';'), /cards differ/);
  assert.match(compareCards({ cards: [] }, { cards: [] }).join(';'), /no card/);
  assert.match(compareCards({}, c).join(';'), /no cards list/);
});
