'use strict';
// S3.04b (E3.3, part b): read access to the nine feed tables. PROTOTYPE. Synthetic data only. Not for clinical use.
//   grantFeed(client, { roles }) -> roles granted      roles default: env EMR_FEED_READERS (comma separated), else ['vibe_readonly']
// Grants SELECT, and only SELECT, on each public.fhir_*_emr table to each named role, in one transaction (PLAN 4.2: default privileges cover only the
// analytics owner role, so the read-only role and the analytics app role need an explicit grant). Nothing is granted on schema `emr` or on
// `terminology`, so those roles cannot read the private record (PLAN 4.1). The roles must already exist: creating them is the deployer's job
// (S8.13, S8.14). GRANT is repeatable. A feed table that is dropped and made again loses its grants, so call this again after `ensureFeed` or a
// rebuild (S3.04c does). Call on a connection that is not inside a transaction.
const { FEED_TABLES } = require('./schema');

const NAME = /^[A-Za-z_][A-Za-z0-9_$]{0,62}$/;
function checkRole(r) {
  if (typeof r !== 'string' || !NAME.test(r) || r.toLowerCase() === 'public' || r.toLowerCase().startsWith('pg_')) {
    const e = new Error(`not a usable role name: ${String(r).slice(0, 40)}`); e.code = 'role-name-invalid'; throw e;
  }
  return r;
}
function defaultRoles() {
  const env = (process.env.EMR_FEED_READERS || '').split(',').map((x) => x.trim()).filter(Boolean);
  return env.length ? env : ['vibe_readonly'];
}

async function grantFeed(client, { roles = defaultRoles() } = {}) {
  if (!Array.isArray(roles) || !roles.length) throw new Error('roles must be a non-empty list');
  const list = [...new Set(roles.map(checkRole))];
  const have = new Set((await client.query('SELECT rolname FROM pg_roles WHERE rolname = ANY($1::text[])', [list])).rows.map((r) => r.rolname));
  const missing = list.filter((r) => !have.has(r));
  if (missing.length) { const e = new Error(`role does not exist: ${missing.join(', ')}`); e.code = 'role-missing'; throw e; }
  try {
    await client.query('BEGIN');
    for (const role of list) for (const t of FEED_TABLES) await client.query(`GRANT SELECT ON public.${t} TO "${role}"`);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
  return list;
}

module.exports = { grantFeed, checkRole };
