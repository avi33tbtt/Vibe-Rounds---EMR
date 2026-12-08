'use strict';
// Start the EMR on loopback. PROTOTYPE. Synthetic data only. Not for clinical use.
// Environment: EMR_DATABASE_URL (required), PORT (default 3070), EMR_ADMIN_USER and EMR_ADMIN_PASSWORD (optional: creates that admin once).
const { Pool } = require('pg');
const { migrate } = require('../src/db/migrate');
const { createUser } = require('../src/auth/accounts');
const { createApp } = require('../src/server/app');
const { patientRoutes } = require('../src/server/patients');
const { problemRoutes } = require('../src/server/problems');

async function main() {
  const { EMR_DATABASE_URL: url, EMR_ADMIN_USER: user, EMR_ADMIN_PASSWORD: password, PORT = '3070' } = process.env;
  if (!url) throw new Error('EMR_DATABASE_URL is not set');
  const pool = new Pool({ connectionString: url });
  pool.on('error', (e) => console.error('database pool error:', e.message));
  const client = await pool.connect();
  try {
    await migrate(client);
    if (user && password && !(await client.query('SELECT 1 FROM emr.users WHERE username = $1', [user.toLowerCase()])).rowCount) {
      await createUser(client, { username: user.toLowerCase(), password, role: 'admin' });
    }
  } finally { client.release(); }
  createApp({ pool, routes: (api) => { patientRoutes(pool)(api); problemRoutes(pool)(api); } }).listen(Number(PORT), '127.0.0.1', () => console.log(`EMR running at http://127.0.0.1:${PORT}`));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
