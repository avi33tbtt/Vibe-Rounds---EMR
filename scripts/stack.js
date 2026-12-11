'use strict';
// S8.13a: one command (npm run stack) starts VCF, the VCC explorer and the EMR on this machine, waits until each answers, and stops all
// of them together. PROTOTYPE. Synthetic data only. Not for clinical use.
// PostgreSQL must already be running: STACK_DATABASE_URL names the database, which is created if it is missing.
// Clones: STACK_VCF_DIR and STACK_VCC_DIR, else folders with the repository names beside this one. STACK_MARKET_DIR is optional.
// Ports: STACK_EMR_PORT 3070, STACK_VCF_PORT 8080, STACK_VCC_PORT 3000. EMR_ADMIN_* and EMR_DOCTOR_* are passed on to the EMR.
// VCF runs in demo mode (nothing is released yet). STACK_VCF_ADMIN=true also opens VCF's admin screen, to activate relations.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Client } = require('pg');

const ROOT = path.join(__dirname, '..');
const HOST = '127.0.0.1';
const REPOS = { vcf: 'VibeRounds-Context-Forms---VCF', vcc: 'VibeRounds-Clinical-Connectome-VCC-FHIR', market: 'Vibe-Rounds---Marketplace' };

// Settings -> what to start. Reads the file system, starts nothing. Every missing thing is named at once.
function plan(env = process.env) {
  const problems = [];
  const database = env.STACK_DATABASE_URL;
  if (!database) problems.push('STACK_DATABASE_URL is not set (for example postgres://user:password@127.0.0.1:5432/vr_stack)');
  else if (!/^postgres(ql)?:\/\/[^?]*\/[a-z_][a-z0-9_]*(\?.*)?$/.test(database)) problems.push('STACK_DATABASE_URL must be a postgres:// address ending in a database name (small letters, digits, _)');
  const port = (name, fallback) => {
    const v = env[name] || fallback;
    if (!/^\d{1,5}$/.test(v) || Number(v) < 1 || Number(v) > 65535) problems.push(`${name} must be a port number`);
    return Number(v);
  };
  const ports = { vcf: port('STACK_VCF_PORT', '8080'), vcc: port('STACK_VCC_PORT', '3000'), emr: port('STACK_EMR_PORT', '3070') };
  if (new Set(Object.values(ports)).size !== 3) problems.push('the three ports must differ');
  const clone = (key) => {
    const name = `STACK_${key.toUpperCase()}_DIR`;
    const dir = path.resolve(env[name] || path.join(ROOT, '..', REPOS[key]));
    if (!fs.existsSync(path.join(dir, 'src', 'server', 'app.js'))) problems.push(`${name}: no clone of ${REPOS[key]} at ${dir}`);
    return dir;
  };
  const dirs = { vcf: clone('vcf'), vcc: clone('vcc') };
  const market = path.resolve(env.STACK_MARKET_DIR || path.join(ROOT, '..', REPOS.market));
  const hasMarket = fs.existsSync(path.join(market, 'fhir', 'manifest.json'));
  if (env.STACK_MARKET_DIR && !hasMarket) problems.push(`STACK_MARKET_DIR: no fhir/manifest.json under ${market}`);
  if (problems.length) throw new Error(problems.join('\n'));
  const url = (k) => `http://${HOST}:${ports[k]}`;
  const marketEnv = hasMarket ? { VCF_MARKET_DIR: market, VCC_MARKETPLACE_DIR: market } : {};
  const services = [
    { name: 'vcf', cwd: dirs.vcf, health: `${url('vcf')}/health`, env: marketEnv,
      args: ['src/server/app.js', '--port', String(ports.vcf), '--host', HOST, '--demo', ...(env.STACK_VCF_ADMIN === 'true' ? ['--allow-admin'] : [])] },
    // VCC listens on every network address unless refresh is allowed, so refresh is allowed to keep it on this machine only.
    { name: 'vcc', cwd: dirs.vcc, health: `${url('vcc')}/health`, env: { ...marketEnv, PORT: String(ports.vcc) },
      args: ['src/server/app.js', '--allow-refresh', ...(hasMarket ? ['--marketplace-dir', market] : [])] },
    { name: 'emr', cwd: ROOT, health: `${url('emr')}/`, args: ['scripts/serve.js'],
      env: { EMR_DATABASE_URL: database, PORT: String(ports.emr), HOST, EMR_VCF_URL: url('vcf'), EMR_EXPLORER_URL: url('vcc') } },
  ];
  return { database, services, market: hasMarket ? market : null };
}

// Creates the database when it is missing, by way of the server's own "postgres" database.
async function ensureDatabase(database) {
  const u = new URL(database);
  const name = u.pathname.slice(1);
  u.pathname = '/postgres';
  const client = new Client({ connectionString: u.toString() });
  await client.connect();
  try {
    if (!(await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount) await client.query(`CREATE DATABASE "${name}"`);
  } finally { await client.end(); }
}

// Resolves { stop(), failed } once every service answers. `failed` resolves with the name of a service that exits on its own.
async function startStack({ database, services }, { env = process.env, log = console.log, timeoutMs = 30000 } = {}) {
  for (const s of services) {
    // A port that already answers would pass the health check for the wrong program.
    if (await fetch(s.health, { signal: AbortSignal.timeout(1000) }).then(() => true, () => false)) throw new Error(`${s.name}: something already answers at ${s.health}`);
  }
  await ensureDatabase(database);
  const running = [];
  let stopping = false;
  let report;
  const failed = new Promise((resolve) => { report = resolve; });
  const stop = async () => {
    stopping = true;
    await Promise.all(running.map(async ({ child, exit }) => {
      child.kill('SIGTERM');
      const t = setTimeout(() => child.kill('SIGKILL'), 3000);
      await exit; clearTimeout(t);
    }));
  };
  try {
    for (const s of services) {
      const child = spawn(process.execPath, s.args, { cwd: s.cwd, env: { ...env, ...s.env }, stdio: ['ignore', 'pipe', 'pipe'] });
      let ended = false;
      const exit = new Promise((resolve) => { const done = () => { ended = true; if (!stopping) report(s.name); resolve(); }; child.once('exit', done); child.once('error', done); });
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => { for (const line of String(d).split('\n')) if (line) log(`[${s.name}] ${line}`); });
      running.push({ child, exit });
      const until = Date.now() + timeoutMs;
      while (!(await fetch(s.health, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok, () => false))) {
        if (ended) throw new Error(`${s.name} stopped at start-up (see its lines above)`);
        if (Date.now() > until) throw new Error(`${s.name} did not answer at ${s.health} within ${timeoutMs} ms`);
        await new Promise((r) => setTimeout(r, 200));
      }
      log(`ok  ${s.name}  ${s.health}`);
    }
  } catch (e) { await stop(); throw e; }
  return { stop, failed };
}

async function main() {
  const p = plan();
  if (!p.market) console.log('no Marketplace clone found: VCF and VCC start without it');
  const stack = await startStack(p);
  console.log('Stack is up (PROTOTYPE, synthetic data only). Ctrl-C stops it.');
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { stack.stop().then(() => process.exit(0)); });
  const name = await stack.failed;
  console.error(`${name} stopped; stopping the rest`);
  await stack.stop();
  process.exit(1);
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { plan, startStack, ensureDatabase };
