'use strict';
// S4.06e (E4.6): clinical notes as DocumentReference: list, add, replace, entered in error. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/patients/:id/notes     current notes (not entered in error), newest first: text, author, time, encounter
//   POST /api/patients/:id/notes     { text, encounter? }  the server writes status (current), subject, author, time and content type
//   POST /api/patients/:id/notes/:noteId/replace   { text, expectedVersion }  a new version with its own author and time; the encounter is kept
//   POST /api/patients/:id/notes/:noteId/entered-in-error   { expectedVersion }
// Doctor and nurse add, replace and retire (S2.02a matrix); viewer reads; lab and admin are refused. Plain text only: any other field is refused.
// Notes are never sent to the analytics feed (PLAN section 3).
const crypto = require('node:crypto');
const { authorize } = require('../auth/guard');
const S = require('../store/resources');

const MAX = 10000;
const FIELDS = new Set(['text', 'encounter']);
function textOf(v) {
  if (typeof v !== 'string' || !v.trim()) throw new S.ValidationError('text is required');
  const t = v.replace(/\r\n/g, '\n');
  if (t.length > MAX) throw new S.ValidationError(`a note can be at most ${MAX} characters`);
  if (/[\u0000-\u0008\u000b-\u001f\u007f]|\p{Surrogate}/u.test(t)) throw new S.ValidationError('a note must be plain text');
  return t;
}
async function encounterOf(db, v, patientId) {
  if (v === undefined || v === null || v === '') return null;
  const r = typeof v === 'string' ? await db.query("SELECT 1 FROM emr.current WHERE type = 'Encounter' AND id = $1 AND patient_id = $2 AND status <> 'entered-in-error'", [v, patientId]) : null;
  if (!r || !r.rowCount) throw new S.ValidationError('this patient has no such encounter');
  return v;
}
const contentOf = (text) => [{ attachment: { contentType: 'text/plain; charset=utf-8', data: Buffer.from(text, 'utf8').toString('base64') } }];
const note = (row) => {
  const r = row.json, a = r.content[0].attachment, e = r.context && r.context.encounter && r.context.encounter[0];
  return { id: r.id, version: row.version, text: Buffer.from(a.data || '', 'base64').toString('utf8'),
    author: (r.author && r.author[0] && r.author[0].display) || null, time: r.date || null, encounter: e ? e.reference.replace('Encounter/', '') : null };
};

function noteRoutes(pool) {
  return (api) => {
    api.get('/patients/:id/notes', async (req, res) => {
      await authorize(pool, req.user, 'read', 'DocumentReference', { patientId: req.params.id });
      const patient = await S.get(pool, req.user, 'Patient', req.params.id);
      if (patient.status !== 'active') throw new S.NotFoundError(`Patient/${patient.id} was entered in error`);
      const r = await pool.query(
        `SELECT r.version, r.json FROM emr.current c JOIN emr.resource r ON (r.type, r.id, r.version) = (c.type, c.id, c.version)
         WHERE c.type = 'DocumentReference' AND c.patient_id = $1 AND c.status <> 'entered-in-error'
         ORDER BY r.json->>'date' DESC NULLS LAST, r.id`, [patient.id]);
      res.json({ notes: r.rows.map(note) });
    });

    api.post('/patients/:id/notes', async (req, res) => {
      const client = await pool.connect();
      try {
        await authorize(client, req.user, 'create', 'DocumentReference', { patientId: req.params.id });
        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
        const extra = Object.keys(body).filter((k) => !FIELDS.has(k));
        if (extra.length) throw new S.ValidationError('a note takes only text and encounter');
        const text = textOf(body.text), encounter = await encounterOf(client, body.encounter, req.params.id);
        const rec = { resourceType: 'DocumentReference', id: crypto.randomUUID(), status: 'current',
          subject: { reference: 'Patient/' + req.params.id }, date: new Date().toISOString(), author: [{ display: req.user.username }],
          content: contentOf(text) };
        if (encounter) rec.context = { encounter: [{ reference: 'Encounter/' + encounter }] };
        const row = await S.create(client, req.user, rec);
        res.status(201).json({ id: row.id, version: row.version });
      } finally { client.release(); }
    });

    api.post('/patients/:id/notes/:noteId/replace', async (req, res) => {
      const client = await pool.connect();
      try {
        const { id, noteId } = req.params;
        await authorize(client, req.user, 'amend', 'DocumentReference', { id: noteId, patientId: id });
        const row = await S.get(client, req.user, 'DocumentReference', noteId);
        if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such note');
        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
        if (Object.keys(body).some((k) => k !== 'text' && k !== 'expectedVersion')) throw new S.ValidationError('a replacement takes only text and expectedVersion');
        if (!Number.isInteger(body.expectedVersion)) throw new S.ValidationError('expectedVersion is required');
        const rec = { ...row.json, date: new Date().toISOString(), author: [{ display: req.user.username }], content: contentOf(textOf(body.text)) };
        const saved = await S.amend(client, req.user, rec, { expectedVersion: body.expectedVersion });
        res.json({ id: saved.id, version: saved.version });
      } finally { client.release(); }
    });

    api.post('/patients/:id/notes/:noteId/entered-in-error', async (req, res) => {
      const client = await pool.connect();
      try {
        const { id, noteId } = req.params;
        await authorize(client, req.user, 'mark_error', 'DocumentReference', { id: noteId, patientId: id });
        const row = await S.get(client, req.user, 'DocumentReference', noteId);
        if (row.patient_id !== id) throw new S.NotFoundError('this patient has no such note');
        const expectedVersion = req.body && req.body.expectedVersion;
        if (!Number.isInteger(expectedVersion)) throw new S.ValidationError('expectedVersion is required');
        const saved = await S.markEnteredInError(client, req.user, 'DocumentReference', noteId, { expectedVersion });
        res.json({ id: saved.id, version: saved.version });
      } finally { client.release(); }
    });
  };
}

module.exports = { noteRoutes, MAX };
