'use strict';
// Start the EMR, on loopback unless HOST says otherwise. PROTOTYPE. Synthetic data only. Not for clinical use.
// Environment: EMR_DATABASE_URL (required), PORT (default 3070), EMR_ADMIN_USER and EMR_ADMIN_PASSWORD (optional: creates that admin once),
// EMR_DOCTOR_USER and EMR_DOCTOR_PASSWORD (optional: the same for a doctor, who can see patients; the admin cannot),
// EMR_EXPLORER_URL (optional: VCC explorer address for the "Explore" link on problems, e.g. http://127.0.0.1:3000),
// EMR_VCF_URL (default http://127.0.0.1:8080, loopback only; anything else stops start-up),
// EMR_PUBLIC_URL (the address clients use, origin only, https; S19.09c: needed for SMART on any host that is not loopback; on loopback it defaults to http://HOST:PORT), EMR_SMART_CLIENTS_DIR (folder of reviewed SMART client files, default smart-clients/; none means no client can get a token),
// EMR_ALLOWED_HOSTS (comma list of host names the server answers to; default loopback names, none checked on Render; S8.15g2). HOST (default 127.0.0.1, or 0.0.0.0 when RENDER is set, see src/server/host.js). On Render, or with EMR_SECURE_COOKIE=true, the cookie is HTTPS only.
const { Pool } = require('pg');
const { migrate } = require('../src/db/migrate');
const { createUser, usernameProblem } = require('../src/auth/accounts');
const { createApp } = require('../src/server/app');
const { explorerRoutes } = require('../src/server/explorer-link');
const { fhirExportRoutes } = require('../src/server/fhir-export');
const { fhirRoutes } = require('../src/server/fhir');
const { importStageRoutes } = require('../src/server/import-stage');
const { patientRoutes } = require('../src/server/patients');
const { problemRoutes } = require('../src/server/problems');
const { complaintRoutes } = require('../src/server/complaints');
const { allergyRoutes } = require('../src/server/allergies');
const { medicationRoutes } = require('../src/server/medications');
const { encounterRoutes } = require('../src/server/encounters');
const { vitalRoutes } = require('../src/server/vitals');
const { labOrderRoutes } = require('../src/server/lab-orders');
const { procedureRoutes } = require('../src/server/procedures');
const { formularyRoutes } = require('../src/server/formulary');
const { codingQueueRoutes } = require('../src/server/coding-queue');
const { terminologyReleaseRoutes } = require('../src/server/terminology-releases');
const { marketRoutes } = require('../src/server/market');
const { immunizationRoutes } = require('../src/server/immunizations');
const { labResultRoutes } = require('../src/server/lab-results');
const { noteRoutes } = require('../src/server/notes');
const { vcfRoutes } = require('../src/server/vcf');
const { pathwayFormRoutes } = require('../src/server/pathway-forms');
const { contextRoutes } = require('../src/server/context');
const { encounterPathwayFormRoutes } = require('../src/server/encounter-pathway-forms');
const { listenHost, allowedHostList } = require('../src/server/host');
const { createSmart, checkPublicUrl } = require('../src/smart/token');
const path = require('node:path');

async function main() {
  const { EMR_DATABASE_URL: url, EMR_ADMIN_USER: user, EMR_ADMIN_PASSWORD: password, PORT = '3070' } = process.env;
  const HOST = listenHost();
  if (!url) throw new Error('EMR_DATABASE_URL is not set');
  // Settings are judged before any connection, and the message names the setting (never its value, which may be a password).
  const { EMR_DOCTOR_USER: doctor, EMR_DOCTOR_PASSWORD: doctorPassword } = process.env;
  const accounts = [['EMR_ADMIN_USER', user, 'EMR_ADMIN_PASSWORD', password, 'admin'], ['EMR_DOCTOR_USER', doctor, 'EMR_DOCTOR_PASSWORD', doctorPassword, 'doctor']];
  for (const a of [...accounts]) {
    const [uVar, name, pVar, pw] = a;
    if (!name && !pw) continue;
    if (!name || !pw) {   // as before, half a pair makes no account; now it says so
      console.warn(`${name ? pVar : uVar} is not set, so no ${a[4]} account is created: set both ${uVar} and ${pVar}`);
      accounts.splice(accounts.indexOf(a), 1);
      continue;
    }
    if (usernameProblem(name.toLowerCase())) throw new Error(`${uVar} is not allowed: ${usernameProblem(name.toLowerCase())}`);
    if (pw.length < 10 || pw.length > 200) throw new Error(`${pVar} is not allowed: a password must be 10 to 200 characters`);
  }
  // SMART (S19.09c): judged before any connection too. No address, no SMART: the EMR still starts, and says so.
  const loopbackHost = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(HOST);
  const publicUrl = process.env.EMR_PUBLIC_URL ? checkPublicUrl(process.env.EMR_PUBLIC_URL) : (loopbackHost ? `http://${HOST.includes(':') ? '[' + HOST.replace(/^\[|\]$/g, '') + ']' : HOST}:${PORT}` : null);
  if (!publicUrl) console.warn('SMART on FHIR is off: set EMR_PUBLIC_URL (for example https://emr.example.org) to turn it on');
  const pool = new Pool({ connectionString: url });
  pool.on('error', (e) => console.error('database pool error:', e.message));
  const client = await pool.connect();
  try {
    await migrate(client);
    for (const [, name, , pw, role] of accounts) {
      if (name && pw && !(await client.query('SELECT 1 FROM emr.users WHERE username = $1', [name.toLowerCase()])).rowCount) {
        await createUser(client, { username: name.toLowerCase(), password: pw, role });
      }
    }
  } finally { client.release(); }
  const smart = publicUrl ? createSmart({ pool, publicUrl, clientsDir: process.env.EMR_SMART_CLIENTS_DIR || path.join(__dirname, '..', 'smart-clients') }) : null;
  if (smart) for (const p of smart.problems) console.warn('SMART client file refused: ' + p);
  createApp({ pool, allowedHosts: allowedHostList(), openRoutes: smart && smart.openRoutes, bearerAuth: smart && smart.bearerAuth, secureCookie: !!process.env.RENDER || process.env.EMR_SECURE_COOKIE === 'true', routes: (api) => { patientRoutes(pool)(api); problemRoutes(pool)(api); complaintRoutes(pool)(api); allergyRoutes(pool)(api); medicationRoutes(pool)(api); encounterRoutes(pool)(api); vitalRoutes(pool)(api); labOrderRoutes(pool)(api); labResultRoutes(pool)(api); procedureRoutes(pool)(api); immunizationRoutes(pool)(api); noteRoutes(pool)(api); formularyRoutes(pool)(api); codingQueueRoutes(pool)(api); terminologyReleaseRoutes(pool)(api); marketRoutes(pool)(api); vcfRoutes(pool)(api); pathwayFormRoutes(pool)(api); contextRoutes(pool)(api); encounterPathwayFormRoutes(pool)(api); explorerRoutes()(api); fhirExportRoutes(pool)(api); fhirRoutes(pool, { smart: smart && smart.info })(api); importStageRoutes(pool)(api); } }).listen(Number(PORT), HOST, () => console.log(`EMR running at http://${HOST}:${PORT}`));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
