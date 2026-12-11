'use strict';
// S12.09c: the wording of one suggested pathway in the chart panel (public/pathways.js, pathwayView). Synthetic data only.
const test = require('node:test');
const assert = require('node:assert');
const { pathwayView } = require('../public/pathways.js');

const dm = { pathwayId: 'dm', pathwayVersion: '0.1.0', pathwayName: 'dm', relationshipId: 'r', matched: ['x'], missing: [], reviewState: 'draft', demo: true,
  text: 'DEMO (relationship not reviewed): Recorded: Diabetes mellitus type 2. Consider the pathway "dm" (available).', reason: 'A recorded type 2 diabetes may call for the pathway.',
  steps: [{ id: 'documentation', label: 'Documentation' }, { id: 'recheck', label: 'Recheck the temperature', dueWithinHours: 6 }, { id: 'one', label: 'Once', dueWithinHours: 1 }] };

test('a DM2 pathway shows its name, why it was suggested and its numbered steps', () => {
  const v = pathwayView(dm, true);
  assert.strictEqual(v.meta, 'Pathway dm, version 0.1.0 · review state: draft · DEMO');
  assert.strictEqual(v.why, dm.reason);
  assert.strictEqual(v.text, dm.text);
  assert.deepStrictEqual(v.steps, ['1. Documentation', '2. Recheck the temperature (within 6 hours)', '3. Once (within 1 hour)']);
  assert.match(v.stepsHeading, /^Steps \(text only/);
});

test('steps null, missing or empty are said in words, never as an empty list; a missing reason is left out', () => {
  const { reason, steps, ...older } = dm;
  assert.deepStrictEqual([pathwayView({ ...older, steps: null }, false).steps, pathwayView({ ...older, steps: null }, false).stepsHeading], [[], 'Steps: not given by this forms service.']);
  assert.strictEqual(pathwayView(older, false).stepsHeading, 'Steps: not given by this forms service.', 'an older VCF without the field');
  assert.strictEqual(pathwayView({ ...older, steps: [] }, false).stepsHeading, 'Steps: this pathway lists none.');
  assert.strictEqual(pathwayView(older, false).why, '');
  assert.strictEqual(pathwayView({ ...older, demo: false, reviewState: 'reviewed' }, false).meta, 'Pathway dm, version 0.1.0 · review state: reviewed');
});

test('entries without a label are skipped; text is passed as plain strings', () => {
  const v = pathwayView({ ...dm, steps: [{ id: 'a' }, null, { id: 'b', label: '<b>x</b>' }] }, false);
  assert.deepStrictEqual(v.steps, ['1. <b>x</b>'], 'markup stays text: the panel uses textContent only');
});
