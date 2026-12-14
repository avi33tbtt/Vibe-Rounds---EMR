# VibeRounds EMR (FHIR edition)

> **PROTOTYPE. Synthetic data only. Not for clinical use. No real patient data, ever.**

A FHIR R4 (4.0.1) EMR that is the system of record for the VibeRounds FHIR stack. It records coded data (SNOMED CT, LOINC, RxNorm: demo and draft codes only), takes form suggestions from VCF, exports and imports charts as FHIR Bundles (import only through a doctor's review step), and feeds the Case and Cohort analytics apps with a de-identified copy.

## Working with Claude (free plan limits)
Every task is sized before building. Anything medium (M) or bigger is split into small (S) sub-rows first, and only the first is built per chat. Read [`program/README.md`](program/README.md) ("Split before building") before starting any task.

## Status
A working prototype (programme stages S1 to S8). Read [`docs/KNOWN-LIMITS.md`](docs/KNOWN-LIMITS.md) before relying on anything. Task order is in [`program/TRACKER.md`](program/TRACKER.md) (finished rows: `program/TRACKER_ARCHIVE.md`); the layout is in [`ARCHITECTURE.md`](ARCHITECTURE.md); the design is in [`PLAN.md`](PLAN.md); the security review is in [`docs/SECURITY_REVIEW_S8_14.md`](docs/SECURITY_REVIEW_S8_14.md).

## Run the checks
Needs Node 22.

```
npm ci
npm test
```

The database tests need a throwaway PostgreSQL 16 and a role that may create databases. Without the variable they are **skipped** (not proven):

```
EMR_TEST_ADMIN_URL=postgres://user:password@127.0.0.1:5432/postgres npm test
```

Each run makes its own database and drops it at the end.

To also run the contract tests against a real VCF (clone `avi33tbtt/VibeRounds-Context-Forms---VCF`; both variables are needed, otherwise those tests are skipped with the reason):

```
EMR_VCF_DIR=/path/to/VCF EMR_TEST_ADMIN_URL=postgres://user:password@127.0.0.1:5432/postgres npm test
```

## Files
| File | Purpose |
|---|---|
| `PLAN.md` | EMR design and task list |
| `program/` | Programme README, master plan, tracker and stage files |
| `vendor/` | Code copied from the Case app, each file with its source commit and checksum in `vendor/vendor-pin.json` |
| `contracts/` | Shared contracts: coding rules, integration contracts and the synthetic fixture Bundles (`fixtures/`) |
| `migrations/` | Numbered SQL files for schema `emr`; `src/db/migrate.js` applies them and refuses a changed one |
| `docs/` | Reviews, decisions and `KNOWN-LIMITS.md` |
| `DECISIONS.md` | Decisions and their status |
| `NOTICE.md` | Terminology licence notice and data rules |
| `.github/workflows/ci.yml` | CI: `npm test` on every push and pull request |

## Rules
- Never commit `.env` or anything under `terminology/licensed/` (both are in `.gitignore`).
- Only synthetic data is used.

## Run the stack (S8.13: EMR, VCF, VCC, Case, Cohort)
Needs a running PostgreSQL, and clones of VCF, VCC, Case and Cohort (`npm install` in the last two; and optionally the Marketplace) beside this folder.

    STACK_DATABASE_URL=postgres://user:password@127.0.0.1:5432/vr_stack STACK_READONLY_PASSWORD=choose-a-long-one STACK_ANALYTICS_PASSWORD=choose-another npm run stack

Other settings are listed at the top of `scripts/stack.js`. To sign in to the analytics apps set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12 characters or more). They share the EMR's database, so they share accounts and the audit log. Their feed is empty until `npm run feed:rebuild`.

End-to-end test: `npm run stack:e2e` (settings are listed at the top of `test/stack-e2e.test.js`).

## Backup and restore (S8.14a)
    EMR_DATABASE_URL=... node scripts/backup.js backup stack.dump
    EMR_RESTORE_URL=postgres://.../a_new_database node scripts/backup.js restore stack.dump

The file is not encrypted and holds identified records and password hashes. What it leaves out is listed at the top of `scripts/backup.js`.

## HTTPS for the stack (S8.14b)
Make a local certificate once (the browser will warn, because it is self-signed), keep the key out of git, then add the two settings to `npm run stack`:

    openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj /CN=localhost -addext "subjectAltName=IP:127.0.0.1,DNS:localhost" -keyout ~/vr-key.pem -out ~/vr-cert.pem
    STACK_TLS_CERT=$HOME/vr-cert.pem STACK_TLS_KEY=$HOME/vr-key.pem ... npm run stack

EMR https://127.0.0.1:3443, VCC :3444, Case :3445, Cohort :3446. This machine only.
