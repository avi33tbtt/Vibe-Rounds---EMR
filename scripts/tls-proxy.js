'use strict';
// S8.14b (E7.3): HTTPS in front of one app of the stack. Listens on this machine only and passes each request to the app's loopback port.
// The Host header is kept (the apps compare it with Origin); X-Forwarded-* are overwritten, so a caller cannot choose them.
// It stays on 127.0.0.1: the apps treat every caller of theirs as local, so opening this to a network would need its own review.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const http = require('node:http');
const https = require('node:https');

function startTlsProxy({ cert, key, port, to }) {
  const server = https.createServer({ cert, key, minVersion: 'TLSv1.2' }, (req, res) => {
    const headers = { ...req.headers, 'x-forwarded-proto': 'https', 'x-forwarded-for': req.socket.remoteAddress, 'x-forwarded-host': req.headers.host };
    delete headers.forwarded;
    const out = http.request({ host: '127.0.0.1', port: to, method: req.method, path: req.url, headers }, (answer) => {
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
      answer.on('error', () => res.destroy());
    });
    out.on('error', () => { if (res.headersSent) res.destroy(); else res.writeHead(502, { 'Content-Type': 'text/plain' }).end('the app did not answer'); });
    req.on('error', () => out.destroy());
    res.on('close', () => out.destroy());
    req.pipe(out);
  });
  server.requestTimeout = 0;   // long imports are not cut off, as in the apps themselves
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ stop: () => new Promise((done) => { server.close(() => done()); server.closeAllConnections(); }) }));
  });
}

module.exports = { startTlsProxy };
