'use strict';
// S8.13a, b: one command (npm run stack) starts VCF, the VCC explorer, the EMR and the Case and Cohort analytics apps on this machine,
// waits until each answers, and stops all of them together. PROTOTYPE. Synthetic data only. Not for clinical use.
// PostgreSQL must already be running: STACK_DATABASE_URL names the database, which is created if it is missing.
// The analytics apps use the same database as the EMR (the feed tables are there), so the two share sign-in accounts and the audit log.
// Their queries run as the read-only role vibe_readonly, made here with STACK_READONLY_PASSWORD if it does not exist. ADMIN_EMAIL and
// ADMIN_PASSWORD (12 characters or more) are passed on to them. The feed stays empty until `npm run feed:rebuild`.
// Clones (npm install done in Case and Cohort): STACK_VCF_DIR, STACK_VCC_DIR, STACK_CASE_DIR, STACK_COHORT_DIR, else folders with the repository names beside this one. STACK_MARKET_DIR is optional.
// Ports: STACK_EMR_PORT 3070, STACK_VCF_PORT 8080, STACK_VCC_PORT 3000, STACK_CASE_PORT 3056, STACK_COHORT_PORT 3055. EMR_ADMIN_* and EMR_DOCTOR_* are passed on to the EMR.
// HTTPS (S8.14b): set STACK_TLS_CERT and STACK_TLS_KEY (PEM files) to also serve the EMR, VCC, Case and Cohort over HTTPS on this machine,
// ports STACK_EMR_HTTPS_PORT 3443, STACK_VCC_HTTPS_PORT 3444, STACK_CASE_HTTPS_PORT 3445, STACK_COHORT_HTTPS_PORT 3446; cookies are then
// marked Secure. The plain ports stay open on this machine for the stack's own calls; VCF has no HTTPS.
// VCF runs in demo mode (nothing is released yet). STACK_VCF_ADMIN=true also opens VCF's admin screen, to activate relations.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Client } = require('pg');
const { ensureFeed } = require('../src/feed/schema');
const { grantFeed } = require('../src/feed/grants');
const { startTlsProxy } = require('./tls-proxy');

const ROOT = path.join(__dirname, '..');
const HOST = '127.0.0.1';
const REPOS = { vcf: 'VibeRounds-Context-Forms---VCF', vcc: 'VibeRounds-Clinical-Connectome-VCC-FHIR', market: 'Vibe-Rounds---Marketplace',
  case: 'VibeRounds-Case-Based-Clinical-Analytics-App', cohort: 'VibeRounds-Clinical-Analytics-App' };
const ANALYTICS = ['case', 'cohort'];
const BROWSER_APPS = { emr: '3443', vcc: '3444', case: '3445', cohort: '3446' };

// Settings -> what to start. Reads the file system, starts nothing. Every missing thing is named at once.
function plan(env = process.env) {
  const problems = [];
  const database = env.STACK_DATABASE_URL;
  if (!database) problems.push('STACK_DATABASE_URL is not set (for example postgres://user:password@127.0.0.1:5432/vr_stack)');
  else if (!/^postgres(ql)?:\/\/[^?]*\/[a-z_][a-z0-9_]*(\?.*)?$/.test(database)) problems.push('STACK_DATABASE_URL must be a postgres:// address ending in a database name (small letters, digits, _)');
  const roPassword = env.STACK_READONLY_PASSWORD;
  if (!/^[A-Za-z0-9_.~-]{12,100}$/.test(roPassword || '')) problems.push('STACK_READONLY_PASSWORD must be 12 to 100 characters (letters, digits, _ . ~ -)');
  const port = (name, fallback) => {
    const v = env[name] || fallback;
    if (!/^\d{1,5}$/.test(v) || Number(v) < 1 || Number(v) > 65535) problems.push(`${name} must be a port number`);
    return Number(v);
  };
  const ports = { vcf: port('STACK_VCF_PORT', '8080'), vcc: port('STACK_VCC_PORT', '3000'), emr: port('STACK_EMR_PORT', '3070'),
    case: port('STACK_CASE_PORT', '3056'), cohort: port('STACK_COHORT_PORT', '3055') };
  const certFile = env.STACK_TLS_CERT, keyFile = env.STACK_TLS_KEY;
  let tls = null;
  if (certFile || keyFile) {
    const read = (name, file) => {
      if (file && fs.existsSync(file)) return fs.readFileSync(file);
      problems.push(`${name} must name a PEM file (STACK_TLS_CERT and STACK_TLS_KEY go together)`);
      return null;
    };
    tls = { cert: read('STACK_TLS_CERT', certFile), key: read('STACK_TLS_KEY', keyFile),
      proxies: Object.entries(BROWSER_APPS).map(([name, fallback]) => ({ name, port: port(`STACK_${name.toUpperCase()}_HTTPS_PORT`, fallback), to: ports[name] })) };
  }
  const all = [...Object.values(ports), ...(tls ? tls.proxies.map((x) => x.port) : [])];
  if (new Set(all).size !== all.length) problems.push('the ports must differ');
  const clone = (key, entry = path.join('src', 'server', 'app.js')) => {
    const name = `STACK_${key.toUpperCase()}_DIR`;
    const dir = path.resolve(env[name] || path.join(ROOT, '..', REPOS[key]));
    if (!fs.existsSync(path.join(dir, entry))) problems.push(`${name}: no clone of ${REPOS[key]} at ${dir}`);
    return dir;
  };
  const dirs = { vcf: clone('vcf'), vcc: clone('vcc'), case: clone('case', 'server.js'), cohort: clone('cohort', 'server.js') };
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
  const readonly = () => { const u = new URL(database); u.username = 'vibe_readonly'; u.password = roPassword; return u.toString(); };
  for (const k of ANALYTICS) {
    services.push({ name: k, cwd: dirs[k], health: `${url(k)}/`, args: ['-r', path.join(__dirname, 'loopback-only.js'), 'server.js'],
      // Set here so that a .env file in the clone cannot switch sign-in or the read-only role off.
      env: { DATABASE_URL: database, DATABASE_READONLY_URL: readonly(), REQUIRE_READONLY: 'true', AUTH_DISABLED: 'false', PORT: String(ports[k]), ...marketEnv } });
  }
  if (tls) {
    const env = (name) => services.find((x) => x.name === name).env;
    Object.assign(env('emr'), { EMR_SECURE_COOKIE: 'true', EMR_EXPLORER_URL: `https://${HOST}:${tls.proxies.find((x) => x.name === 'vcc').port}` });
    for (const k of ANALYTICS) env(k).TRUST_PROXY = '1';
  }
  return { tls, database, roPassword, sqlFiles: ANALYTICS.map((k) => path.join(dirs[k], 'db-readonly.sql')), services, market: hasMarket ? market : null };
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

// Makes the read-only role and the empty feed tables before the analytics apps start, by running each app's own db-readonly.sql with its
// three psql variables filled in. The role is made once for the whole server; an existing role keeps its password.
async function prepareAnalytics({ database, roPassword, sqlFiles }) {
  const client = new Client({ connectionString: database });
  await client.connect();
  try {
    const { user, db } = (await client.query('SELECT current_user AS user, current_database() AS db')).rows[0];
    const id = (x) => client.escapeIdentifier(x);
    for (const file of sqlFiles) {
      let sql = fs.readFileSync(file, 'utf8').replace(/^\\set .*$/gm, '').replaceAll(":'ro_password'", () => client.escapeLiteral(roPassword))
        .replaceAll(':"owner_role"', () => id(user)).replaceAll(':"db_name"', () => id(db));
      if ((await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'vibe_readonly'")).rowCount) sql = sql.replace(/^CREATE ROLE vibe_readonly .*$/m, '');
      await client.query(sql);
    }
    await ensureFeed(client);
    await grantFeed(client, { roles: ['vibe_readonly'] });
  } finally { await client.end(); }
}

// Resolves { stop(), failed } once every service answers. `failed` resolves with the name of a service that exits on its own.
async function startStack({ tls, database, roPassword, sqlFiles, services }, { env = process.env, log = console.log, timeoutMs = 30000 } = {}) {
  for (const s of services) {
    // A port that already answers would pass the health check for the wrong program.
    if (await fetch(s.health, { signal: AbortSignal.timeout(1000) }).then(() => true, () => false)) throw new Error(`${s.name}: something already answers at ${s.health}`);
  }
  await ensureDatabase(database);
  await prepareAnalytics({ database, roPassword, sqlFiles });
  const running = [];
  const proxies = [];
  let stopping = false;
  let report;
  const failed = new Promise((resolve) => { report = resolve; });
  const stop = async () => {
    stopping = true;
    await Promise.all(proxies.splice(0).map((x) => x.stop()));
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
    for (const x of (tls ? tls.proxies : [])) {
      proxies.push(await startTlsProxy({ cert: tls.cert, key: tls.key, port: x.port, to: x.to }));
      log(`ok  ${x.name}  https://${HOST}:${x.port}/`);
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
