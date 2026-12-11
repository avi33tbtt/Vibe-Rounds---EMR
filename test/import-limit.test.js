'use strict';
// S12.16: the import route takes a file up to 10 MB; every other route keeps 1 MB; screen and server give the same message. No database needed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createApp } = require('../src/server/app');
const L = require('../src/import/limits');

const post = (port, url, bytes) => new Promise((resolve, reject) => {
  const body = Buffer.from('{"a":"' + 'x'.repeat(bytes) + '"}');
  const rq = http.request({ port, path: url, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': body.length } }, (r) => {
    let t = ''; r.on('data', (d) => { t += d; }); r.on('end', () => resolve({ status: r.statusCode, body: t }));
  });
  rq.on('error', reject); rq.end(body);
});

test('the screen check and the server use the same number and words', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'import.js'), 'utf8');
  assert.ok(src.includes(`file.size > ${L.IMPORT_MAX_BYTES}`), 'screen limit equals the server limit');
  assert.ok(src.includes(`'${L.IMPORT_TOO_LARGE}'`), 'screen message equals the server message');
});

test('POST /api/import/stage reads 2 MB and refuses over 10 MB; another route stays at 1 MB (413, limit named)', async () => {
  const app = createApp({ pool: { query: async () => { throw new Error('no database in this test'); } }, routes: () => {} });
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  try {
    const port = srv.address().port;
    const ok = await post(port, '/api/import/stage', 2000000);
    assert.notStrictEqual(ok.status, 413, '2 MB is read on the import route');
    const big = await post(port, '/api/import/stage', 10100000);
    assert.strictEqual(big.status, 413);
    assert.strictEqual(JSON.parse(big.body).error, L.IMPORT_TOO_LARGE);
    const other = await post(port, '/api/patients', 2000000);
    assert.strictEqual(other.status, 413);
    assert.strictEqual(JSON.parse(other.body).error, L.API_TOO_LARGE);
  } finally { await new Promise((r) => srv.close(r)); }
});
