'use strict';
// S12.17c: the wording of the Import screen for a converted file, as plain text (no DOM, so test/import-view.test.js can run it).
// PROTOTYPE. Synthetic data only. Not for clinical use. Server text is only ever put on the page with textContent.
const IMPORT_CHANGES_SHOWN = 50;

// changes: [{ entry, message }] from POST /api/import/stage -> { heading, lines }
function importChangeLines(changes) {
  const list = Array.isArray(changes) ? changes.filter((c) => c && typeof c.message === 'string') : [];
  const lines = list.slice(0, IMPORT_CHANGES_SHOWN).map((c) => (Number.isInteger(c.entry) ? `Entry ${c.entry + 1}: ` : '') + c.message);
  if (list.length > IMPORT_CHANGES_SHOWN) lines.push(`... and ${list.length - IMPORT_CHANGES_SHOWN} more.`);
  return { heading: list.length ? `The file was adjusted before staging (${list.length} change${list.length === 1 ? '' : 's'}):` : '', lines };
}

// choose: [{ id, name }] from a 409 CHOOSE_PATIENT answer -> [{ id, label }]
function choosePatientLines(choose) {
  return (Array.isArray(choose) ? choose : []).filter((c) => c && typeof c.id === 'string').map((c) => ({ id: c.id, label: `${c.name || '(no name)'} (id ${c.id})` }));
}

if (typeof module !== 'undefined') module.exports = { importChangeLines, choosePatientLines, IMPORT_CHANGES_SHOWN };
