'use strict';
// S4.06f1: note list only. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only, never as HTML.
// PROTOTYPE. Synthetic data only. Not for clinical use.

async function loadNotes(patient, mine) {
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/notes`);
  if (mine !== charted) return;   // a late answer for another patient is not drawn
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  // a failure must never look like an empty list
  if (r.status !== 200) {
    $('noteList').hidden = true;
    $('noteStatus').textContent = 'Notes not loaded: ' + (r.status === 403 ? 'your role cannot see them.' : r.body.error);
    return;
  }
  const notes = r.body.notes;
  $('noteList').replaceChildren(...notes.map((n) => {
    const li = document.createElement('li');
    const meta = document.createElement('p');
    meta.className = 'note-meta';
    meta.textContent = `${n.time || 'time not recorded'}, ${n.author || 'author not recorded'}`;
    const text = document.createElement('p');
    text.className = 'note-text';
    text.textContent = n.text;
    li.append(meta, text);
    return li;
  }));
  $('noteList').hidden = !notes.length;
  $('noteStatus').textContent = notes.length ? `${notes.length} note(s).` : 'No notes recorded.';
}

document.addEventListener('chart', ({ detail: patient }) => {
  $('noteList').replaceChildren();
  $('noteList').hidden = true;
  $('noteStatus').textContent = patient ? 'Loading…' : '';
  if (patient) loadNotes(patient, charted);
});
