'use strict';
// S19.06b (W12): the HAPI fever-patient check's own pieces. PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { feverNoTemperature, prefetchFrom, compareCards, request, populateBody, comparePopulate } = require('../scripts/vcf-hapi');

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

test('$populate: the fixed asOf and the patient with a temperature; a bundle or the HAPI address as the source', () => {
  const b = populateBody([{ name: 'fhirServer', valueUri: 'http://h/fhir' }]);
  assert.strictEqual(b.resourceType, 'Parameters');
  assert.deepStrictEqual(b.parameter.map((x) => x.name), ['subject', 'asOf', 'fhirServer']);
  assert.strictEqual(b.parameter[0].valueReference.reference, 'Patient/pt-fever-d'); assert.strictEqual(b.parameter[1].valueDate, '2026-12-08');
  assert.ok(fixture.entry.some((e) => e.resource.resourceType === 'Observation' && e.resource.code.coding[0].code === '8310-5'), 'the fixture has a temperature');
});

test('$populate: equal filled forms pass; empty, different or missing ones are named', () => {
  const resp = (items, authored = 'a') => ({ parameter: [{ name: 'response', resource: { resourceType: 'QuestionnaireResponse', authored, subject: { reference: 'Patient/pt-fever-d' }, item: items } }] });
  const filled = [{ linkId: 'body-temperature', answer: [{ valueQuantity: { value: 38.6 } }] }];
  assert.deepStrictEqual(comparePopulate(resp(filled, 'x'), resp(JSON.parse(JSON.stringify(filled)), 'y')), [], 'authored is not compared');
  assert.match(comparePopulate(resp([{ linkId: 'body-temperature' }]), resp([{ linkId: 'body-temperature' }])).join(';'), /has no value/);
  assert.match(comparePopulate(resp(filled), resp([{ linkId: 'body-temperature', answer: [{ valueQuantity: { value: 37 } }] }])).join(';'), /forms differ/);
  assert.match(comparePopulate({}, resp(filled)).join(';'), /no response parameter/);
});
