'use strict';
// S14.08b: what the encounter workspace says, as plain data (no DOM, so test/context-view.test.js can run it). Server text is never HTML.
// PROTOTYPE. Synthetic data only. Not for clinical use. A suggestion is never an order or a diagnosis; a missing input is said, never shown as normal (D-14f).
const INPUTS = ['number', 'select', 'yes-no', 'text', 'date-time', 'presence'];

// One element of the checklist: its label, the input to draw, hints, and why it was asked.
function elementView(x) {
  const f = x.field || {};
  const input = INPUTS.includes(f.input) ? f.input : 'none';
  const range = f.range && Number.isFinite(f.range.low) && Number.isFinite(f.range.high) ? `plausible ${f.range.low} to ${f.range.high}` : '';
  const because = (x.because || []).length ? `Asked because of: ${x.because.join(', ')}.` : '';
  const missing = (x.missing || []).length ? ` No recent value of: ${x.missing.join(', ')}.` : '';
  return {
    id: x.id, title: x.name || x.id, input,
    unit: input === 'number' ? (f.unitLabel || f.unit || '') : '',
    hint: input === 'number' ? [f.unitLabel || f.unit, range].filter(Boolean).join(', ') : '',
    options: input === 'select' ? [...(f.options || [])] : [],
    reason: input === 'none' ? (f.reason || 'this element cannot be entered here') : '',
    meta: `${x.id} ${x.version || ''}${x.draft ? ' · DRAFT, not reviewed' : ''}`.trim(),
    why: (because + missing).trim()
  };
}

function pathwayLine(p) {
  const because = (p.because || []).length ? ` Asked because of: ${p.because.join(', ')}.` : '';
  return { title: p.name || p.id, meta: `${p.id} ${p.version || ''}${p.draft ? ' · DRAFT, not reviewed' : ''}`.trim(), why: because.trim() };
}

// S14.09d: the value field of each step of a suggested pathway: step id -> the view of the first element the step records that can be typed.
// A step whose elements cannot be entered here (or is not recorded by an element) gets no field, so it is answered with the choice only.
function stepFields(p) {
  const out = {};
  for (const st of p && Array.isArray(p.steps) ? p.steps : []) {
    const v = (st.elements || []).map(elementView).find((e) => e.input !== 'none' && e.input !== 'presence');
    if (v) out[st.id] = v;
  }
  return out;
}

// The typed input of one element as the value the route takes, or an error in words.
function valueFor(view, raw) {
  const r = typeof raw === 'string' ? raw.trim() : raw;
  if (view.input === 'presence') return { ok: true, value: true };
  if (view.input === 'yes-no') return r === 'yes' || r === 'no' ? { ok: true, value: r === 'yes' } : { ok: false, error: 'Answer yes or no.' };
  if (!r) return { ok: false, error: view.input === 'select' ? 'Choose one.' : 'Enter a value first.' };
  if (view.input === 'select' && !view.options.includes(r)) return { ok: false, error: 'Choose one of the listed values.' };
  return { ok: true, value: r };      // numbers and dates go as typed; the server checks them and says what is wrong
}

// Why there is no checklist (or no save), in words. '' when there is nothing to say. Never "nothing to do" for a failure.
function problemText(status, body) {
  const b = body || {};
  if (status === 401) return 'Your session ended. Sign in again.';
  if (b.status === 'unavailable') return 'The workspace is unavailable: ' + (b.reason || 'no reason given') + '. Nothing was saved.';
  if (b.status === 'insufficient-context') return 'The workspace could not judge from this record: ' + (b.reason || 'no reason given') + '. Nothing was saved.';
  if (status === 0 || status >= 400) {
    const e = b.error;
    const msg = e && typeof e === 'object' ? e.message : e;
    return 'Not done: ' + (typeof msg === 'string' && msg ? msg : 'the server refused it');
  }
  return '';
}

function summaryText(c) {
  const n = (c.elements || []).length, p = (c.pathways || []).length;
  const g = (c.gaps || []).length;
  return `${n ? `${n} element(s) to capture` : 'No element is asked for now'}; ${p ? `${p} suggested pathway(s)` : 'no pathway suggested'}.${g ? ` ${g} relation(s) could not be judged for lack of data.` : ''}${c.demo ? ' DEMO: draft content is shown.' : ''}`;
}

if (typeof module !== 'undefined') module.exports = { elementView, pathwayLine, stepFields, valueFor, problemText, summaryText };
