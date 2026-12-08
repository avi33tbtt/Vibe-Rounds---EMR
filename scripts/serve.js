'use strict';
// Start the EMR, on loopback unless HOST says otherwise. PROTOTYPE. Synthetic data only. Not for clinical use.
// Environment: EMR_DATABASE_URL (required), PORT (default 3070), EMR_ADMIN_USER and EMR_ADMIN_PASSWORD (optional: creates that admin once),
// EMR_DOCTOR_USER and EMR_DOCTOR_PASSWORD (optional: the same for a doctor, who can see patients; the admin cannot),
// HOST (default 127.0.0.1, or 0.0.0.0 when RENDER is set, see src/server/host.js). On Render, or with EMR_SECURE_COOKIE=true, the cookie is HTTPS only.
const { Pool } = require('pg');
const { migrate } = require('../src/db/migrate');
const { createUser } = require('../src/auth/accounts');
const { createApp } = require('../src/server/app');
const { patientRoutes } = require('../src/server/patients');
const { problemRoutes } = require('../src/server/problems');
const { allergyRoutes } = require('../src/server/allergies');
const { medicationRoutes } = require('../src/server/medications');
const { listenHost } = require('../src/server/host');

async function main() {
  const { EMR_DATABASE_URL: url, EMR_ADMIN_USER: user, EMR_ADMIN_PASSWORD: password, PORT = '3070' } = process.env;
  const HOST = listenHost();
  if (!url) throw new Error('EMR_DATABASE_URL is not set');
  const pool = new Pool({ connectionString: url });
  pool.on('error', (e) => console.error('database pool error:', e.message));
  const client = await pool.connect();
  try {
    await migrate(client);
    const { EMR_DOCTOR_USER: doctor, EMR_DOCTOR_PASSWORD: doctorPassword } = process.env;
    for (const [name, pw, role] of [[user, password, 'admin'], [doctor, doctorPassword, 'doctor']]) {
      if (name && pw && !(await client.query('SELECT 1 FROM emr.users WHERE username = $1', [name.toLowerCase()])).rowCount) {
        await createUser(client, { username: name.toLowerCase(), password: pw, role });
      }
    }
  } finally { client.release(); }
  createApp({ pool, secureCookie: !!process.env.RENDER || process.env.EMR_SECURE_COOKIE === 'true', routes: (api) => { patientRoutes(pool)(api); problemRoutes(pool)(api); allergyRoutes(pool)(api); medicationRoutes(pool)(api); } }).listen(Number(PORT), HOST, () => console.log(`EMR running at http://${HOST}:${PORT}`));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
