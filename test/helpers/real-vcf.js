'use strict';
// S5.06d1: start a real VCF (a clone named by env EMR_VCF_DIR) in demo mode on a free loopback port, and stop it again.
// VCF's command line has no clock option, so callers always send `asOf` (the EMR does this anyway, contracts/integration.md section 1).
// PROTOTYPE. Synthetic data only. Not for clinical use.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ENTRY = path.join('src', 'server', 'app.js');

class RealVcfError extends Error { constructor(m) { super(m); this.name = 'RealVcfError'; this.code = 'real-vcf'; } }

// Why a test must be skipped, or null when it can run.
function skipReason(env = process.env) {
  return env.EMR_VCF_DIR ? null : 'EMR_VCF_DIR is not set: no VCF clone to test against';
}

function checkClone(dir) {
  if (typeof dir !== 'string' || !dir) throw new RealVcfError('EMR_VCF_DIR is empty');
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new RealVcfError(`EMR_VCF_DIR is not a folder: ${dir}`);
  if (!fs.existsSync(path.join(dir, 'package.json')) || !fs.existsSync(path.join(dir, ENTRY))) {
    throw new RealVcfError(`EMR_VCF_DIR does not look like a VCF clone (no package.json and ${ENTRY}): ${dir}`);
  }
}

// Resolves { baseUrl, port, stop() }. stop() always ends the child and resolves when it has exited.
async function startRealVcf(dir, { startTimeoutMs = 15000, extraArgs = [] } = {}) {
  checkClone(dir);
  const child = spawn(process.execPath, [ENTRY, '--port', '0', '--host', '127.0.0.1', '--demo', ...extraArgs], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  let exited = false;
  const exit = new Promise((resolve) => { child.once('exit', (code, signal) => { exited = true; resolve({ code, signal }); }); child.once('error', () => { exited = true; resolve({ code: null, signal: null }); }); });
  const stop = async () => {
    if (!exited) {
      child.kill('SIGTERM');
      const t = setTimeout(() => { if (!exited) child.kill('SIGKILL'); }, 3000);
      await exit; clearTimeout(t);
    }
  };
  let out = '', err = '';
  child.stderr.on('data', (d) => { err += d; });
  try {
    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new RealVcfError(`VCF did not start within ${startTimeoutMs} ms. Output: ${(out + err).slice(0, 500)}`)), startTimeoutMs);
      child.stdout.on('data', (d) => {
        out += d;
        const m = /VCF API on http:\/\/127\.0\.0\.1:(\d+)/.exec(out);
        if (m) { clearTimeout(timer); resolve(Number(m[1])); }
      });
      exit.then((e) => { clearTimeout(timer); reject(new RealVcfError(`VCF stopped at start-up (exit ${e.code}). Output: ${(out + err).slice(0, 500)}`)); });
    });
    return { baseUrl: `http://127.0.0.1:${port}`, port, stop, pid: child.pid };
  } catch (e) { await stop(); throw e; }
}

module.exports = { startRealVcf, skipReason, checkClone, RealVcfError };
