'use strict';
// S4.06f1: note list only. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only, never as HTML.
// PROTOTYPE. Synthetic data only. Not for clinical use.
// S4.06f2: add. Doctor and nurse see the form (a viewer reads); the server enforces it. A note is plain text only.
let canWriteNote = false, notePatient = null;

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

function clearAddNote() {
  $('noteForm').reset();
  $('addNote').open = false;
  $('noteError').textContent = '';
}

document.addEventListener('session', ({ detail: user }) => { canWriteNote = !!user && (user.role === 'doctor' || user.role === 'nurse'); });
document.addEventListener('chart', ({ detail: patient }) => {
  notePatient = patient;
  clearAddNote();
  $('addNote').hidden = !(patient && canWriteNote);
  $('noteList').replaceChildren();
  $('noteList').hidden = true;
  $('noteStatus').textContent = patient ? 'Loading…' : '';
  if (patient) loadNotes(patient, charted);
});

$('noteForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('noteText').value;
  if (!text.trim()) return;                                  // an empty text saves nothing
  const patient = notePatient, mine = charted;
  const button = $('noteForm').querySelector('button');
  button.disabled = true;                                    // one click, one note
  $('noteError').textContent = '';
  const r = await api(`/patients/${encodeURIComponent(patient.id)}/notes`, { text });
  button.disabled = false;
  if (r.status === 401) return show(null, 'Your session ended. Sign in again.');
  if (mine !== charted) return;
  if (r.status === 201) clearAddNote();                      // the text stays on screen when the save fails
  else $('noteError').textContent = r.status === 0 ? 'No answer from the server. Check the list before trying again.' : 'Not saved: ' + r.body.error;
  await loadNotes(patient, mine);
});
