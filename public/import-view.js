'use strict';
// S12.17c: the wording of the Import screen for a converted file, as plain text (no DOM, so test/import-view.test.js can run it).
// PROTOTYPE. Synthetic data only. Not for clinical use. Server text is only ever put on the page with textContent.
const IMPORT_CHANGES_SHOWN = 50;
const IMPORT_LEFT_OUT_SHOWN = 50;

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

// S12.18: leftOut { total, byType, items: [{ resource, reason }] } from POST /api/import/stage -> { heading, lines }. Nothing left out gives no heading.
function leftOutLines(leftOut) {
  const lo = leftOut && typeof leftOut === 'object' ? leftOut : {};
  const total = Number.isInteger(lo.total) ? lo.total : 0;
  const items = Array.isArray(lo.items) ? lo.items.filter((x) => x && typeof x.resource === 'string' && typeof x.reason === 'string') : [];
  const types = Object.entries(lo.byType && typeof lo.byType === 'object' ? lo.byType : {}).filter(([, n]) => Number.isInteger(n)).map(([t, n]) => `${n} ${t}`).join(', ');
  const lines = items.slice(0, IMPORT_LEFT_OUT_SHOWN).map((x) => `${x.resource}: ${x.reason}`);
  if (total > lines.length) lines.push(`... and ${total - lines.length} more.`);
  return { heading: total ? `Left out of the import (${total}${types ? ': ' + types : ''}). Nothing here was staged or written:` : '', lines };
}

// unmapped [{ entry, resource, path }] (places with text only, no code) from a 201 answer -> { heading, lines }
function unmappedLines(unmapped) {
  const list = Array.isArray(unmapped) ? unmapped.filter((x) => x && typeof x.resource === 'string' && typeof x.path === 'string') : [];
  const lines = list.slice(0, IMPORT_LEFT_OUT_SHOWN).map((x) => `${x.resource} ${x.path}: text only, no code`);
  if (list.length > IMPORT_LEFT_OUT_SHOWN) lines.push(`... and ${list.length - IMPORT_LEFT_OUT_SHOWN} more.`);
  return { heading: list.length ? `Places with text only, not coded (${list.length}). They are staged as written:` : '', lines };
}

if (typeof module !== 'undefined') module.exports = { importChangeLines, choosePatientLines, leftOutLines, unmappedLines, IMPORT_CHANGES_SHOWN, IMPORT_LEFT_OUT_SHOWN };
