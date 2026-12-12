'use strict';
// S12.14c: the smoke script against a small fake EMR (no database, no VCF). PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { runSmoke, StepError } = require('../scripts/live-smoke');

function fakeEmr({ failAt, suggestUnavailable, stillSuggested } = {}) {
  let saved = false;
  const srv = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const out = (s, b, h = {}) => { res.writeHead(s, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(b)); };
      const p = req.url.split('?')[0];
      if (failAt === p) return out(500, { error: { code: 'BOOM' } });
      if (p === '/api/auth/login') { const b = JSON.parse(raw); return b.password === 'right-password-1' ? out(200, {}, { 'Set-Cookie': 'sid=abc; HttpOnly' }) : out(401, { error: { code: 'BAD' } }); }
      if (req.headers.cookie !== 'sid=abc') return out(401, { error: { code: 'NO_SESSION' } });
      if (p === '/api/patients') return out(201, { patient: { id: 'p1' } });
      if (p === '/api/patients/p1/chart') return out(200, { patient: { id: 'p1' }, problems: [] });
      if (p === '/api/patients/p1/problems') return out(201, {});
      if (p === '/api/patients/p1/suggest') return suggestUnavailable ? out(200, { status: 'unavailable', reason: 'vcf-401' }) : out(200, { status: 'ok', suggestions: saved && !stillSuggested ? [] : [{ formId: 'body-temperature', formVersion: 1 }] });
      if (p === '/api/patients/p1/questionnaire') return out(200, { status: 'ok', questionnaire: { item: [{ linkId: 'body-temperature', type: 'decimal' }] } });
      if (p === '/api/patients/p1/extract') return out(200, { status: 'ok', observations: [{ id: 'vcf-1' }] });
      if (p === '/api/patients/p1/forms/save') { saved = true; return out(201, { status: 'saved' }); }
      out(404, {});
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, base: `http://127.0.0.1:${srv.address().port}` })));
}
const creds = { username: 'doc', password: 'right-password-1' };
const failure = async (opts, fake) => { const { srv, base } = await fakeEmr(fake); try { await runSmoke({ base, ...creds, ...opts }); } catch (e) { return e; } finally { srv.close(); } };

test('a good run passes all nine steps', async () => {
  const { srv, base } = await fakeEmr();
  try { const r = await runSmoke({ base, ...creds }); assert.strictEqual(r.steps.length, 9); assert.strictEqual(r.patientId, 'p1'); } finally { srv.close(); }
});
test('each failure names its step, and the password is never in the message', async () => {
  let e = await failure({ password: 'wrong-password-99' }); assert.ok(e instanceof StepError); assert.strictEqual(e.step, 'sign in'); assert.ok(!e.message.includes('wrong-password-99'));
  e = await failure({}, { suggestUnavailable: true }); assert.strictEqual(e.step, 'get suggestion'); assert.match(e.message, /VCF unavailable: vcf-401/);
  e = await failure({}, { stillSuggested: true }); assert.strictEqual(e.step, 'not suggested again');
  e = await failure({}, { failAt: '/api/patients/p1/forms/save' }); assert.strictEqual(e.step, 'save form');
  e = await failure({ formId: 'hba1c' }); assert.strictEqual(e.step, 'get suggestion'); assert.match(e.message, /hba1c was not suggested/);
});
test('bad settings stop before any request; an unreachable address names the first step', async () => {
  await assert.rejects(runSmoke({ base: 'ftp://x', ...creds }), (e) => e.step === 'config');
  await assert.rejects(runSmoke({ base: 'http://h/path', ...creds }), (e) => e.step === 'config');
  await assert.rejects(runSmoke({ base: 'http://h', username: '', password: '' }), (e) => e.step === 'config');
  await assert.rejects(runSmoke({ base: 'http://127.0.0.1:1', ...creds }), (e) => e.step === 'sign in' && /cannot reach/.test(e.message));
});
