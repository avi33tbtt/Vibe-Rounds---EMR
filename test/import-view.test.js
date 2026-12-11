'use strict';
// S12.17c: the wording of the Import screen for a converted file (public/import-view.js). Synthetic data only. No browser or database needed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { importChangeLines, choosePatientLines, IMPORT_CHANGES_SHOWN } = require('../public/import-view.js');

test('changes are listed with 1-based entry numbers; none gives no heading; long lists are cut and say how many', () => {
  assert.deepStrictEqual(importChangeLines([{ entry: 0, message: 'Patient: id taken from fullUrl urn:uuid:1' }, { entry: null, message: 'kept Patient/b' }]),
    { heading: 'The file was adjusted before staging (2 changes):', lines: ['Entry 1: Patient: id taken from fullUrl urn:uuid:1', 'kept Patient/b'] });
  assert.strictEqual(importChangeLines([{ entry: 2, message: 'x' }]).heading, 'The file was adjusted before staging (1 change):');
  assert.deepStrictEqual(importChangeLines([]), { heading: '', lines: [] });
  assert.deepStrictEqual(importChangeLines(undefined), { heading: '', lines: [] });
  const many = Array.from({ length: IMPORT_CHANGES_SHOWN + 7 }, (_, i) => ({ entry: i, message: 'm' + i }));
  const v = importChangeLines(many);
  assert.strictEqual(v.lines.length, IMPORT_CHANGES_SHOWN + 1);
  assert.strictEqual(v.lines[v.lines.length - 1], '... and 7 more.');
});

test('the choose list shows name and id; a missing name is said; bad entries are skipped', () => {
  assert.deepStrictEqual(choosePatientLines([{ id: 'a', name: 'Ann Test' }, { id: 'b', name: '' }, { name: 'no id' }, null]),
    [{ id: 'a', label: 'Ann Test (id a)' }, { id: 'b', label: '(no name) (id b)' }]);
  assert.deepStrictEqual(choosePatientLines(undefined), []);
});

test('the page loads the view script before the import script, and the screen sends the pick as ?patient=', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(html.indexOf('/import-view.js') > 0 && html.indexOf('/import-view.js') < html.indexOf('/import.js'));
  for (const id of ['importChoose', 'importChooseRows', 'importChanges', 'importChangesHeading', 'importChangeRows', 'importLeftOut', 'importLeftOutHeading', 'importLeftOutRows', 'importUnmapped', 'importUnmappedHeading', 'importUnmappedRows']) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'public', 'import.js'), 'utf8').includes("'?patient=' + encodeURIComponent(patientId)"));
});
