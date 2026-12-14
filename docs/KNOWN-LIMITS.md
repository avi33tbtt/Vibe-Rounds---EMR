# Known limits (EMR, v0.1.0-demo candidate)

> **PROTOTYPE. Synthetic data only. Not for clinical use. No real patient data, ever.** Written 2026-12-11 (S8.15b).

## Content and terminology
- All codes are draft placeholders from small demo sets, marked unverified. No licensed SNOMED CT, LOINC or RxNorm is loaded; loading real files is stage S10 (on hold).
- Forms, relations and pathways suggested through VCF are drafts: S5.02 and S7.10c (clinical review) are waiting for the owner, so nothing is marked reviewed.

## Security (review: `docs/SECURITY_REVIEW_S8_14.md`)
Findings 1 and 2 are fixed. Open, EMR side (the owner decides in S8.15g which get fixed before the tags):
- 3: fixed 2026-12-11 (S8.15g1): sign-ins, failed sign-ins, throttled attempts and sign-outs now write audit rows (the typed user name is kept, never the password).
- 4: the app connects as the owner of its tables, so it could switch off the append-only protections.
- 5: no screen or route to change a password or switch an account off.
- 8 and 7: fixed 2026-12-11 (S8.15g2 EMR, S8.15g3 VCC): the EMR answers only to loopback names, plus any in `EMR_ALLOWED_HOSTS`; others get 421. On Render, with no name set, nothing is checked (set `EMR_ALLOWED_HOSTS` or `RENDER_EXTERNAL_HOSTNAME`). Reaching the EMR by another name, such as a LAN address, needs it listed.
- 9: `scripts/backup.js` writes an unencrypted file holding identified records and password hashes.
- 10: EMR part fixed 2026-12-11 (S8.15g2): `Strict-Transport-Security` (180 days) is sent when the request came over HTTPS (the stack's TLS proxy or `X-Forwarded-Proto: https`). A browser that visited the EMR by a name (not an IP address) over HTTPS will then refuse plain http for it.
- SMART on FHIR (S19.09c): the backend (client_credentials) flow and the standalone app flow (authorization code, PKCE) exist; no EHR launch (S19.09e), no id token, no refresh token, no revocation endpoint (a 5 minute life is the control). A wrong or expired bearer token writes one audit row each time and is not throttled. Clients exist only as reviewed files in `smart-clients/` (none shipped); a real deployment needs HTTPS and `EMR_PUBLIC_URL`. No certification is claimed.
- The sign-in lockout (8 failures in 15 minutes) is kept in memory and resets on restart.
- HTTPS in the stack uses a self-signed local certificate, for this machine only.
- Findings 6, 7, 11 to 19 concern the other repos (see the review).

## Behaviour
- The EMR still records when VCF or the analytics apps are down; missing suggestions are shown as missing.
- FHIR import has no screen: a doctor stages and decides items through the API. Accepting a Patient creates a new EMR patient; nothing is merged into an existing one.
- Backup and restore are proven on PostgreSQL 16 for the tables it lists; what it leaves out is listed at the top of `scripts/backup.js`.

## Tests not yet run or machine-dependent
- Database tests are skipped without `EMR_TEST_ADMIN_URL`; Case database tests collide if run in parallel on one database.
- `test/feed-project-db.test.js` fails when the machine's time zone is not UTC (passes with `TZ=UTC`).
- Browser checks not run: S8.12b (`chart-export.check.py`), S4.07i2b, i2c, i3. S0.02 needs your OpenRouter key.
