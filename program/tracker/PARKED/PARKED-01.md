# Tracker PARKED, chunk 01 (index: `../PARKED.md`)

## S8.12 (from S8)
**Why parked:** split: the export half became S19.03 (FHIR read API), the import half S21.05; this row is kept for its text

- [ ] **S8.12** [EMR] E7.1 FHIR export and staged import (plan: identified, permission-gated, audited export; import only through a review staging step). Sized 2026-12-11: four jobs, split into a to d; tick when all are done. Done when: round trip
  - (finished sub-rows S8.12a, S8.12c, S8.12d and rows S8.13, S8.14 are in TRACKER_ARCHIVE.md, batch 2026-12-11 b)
  - [~] **S8.12b** [EMR] "Download chart (FHIR)" button on an opened chart, doctor only. Log: `logs/PARKED.md`

## S8.15 (from S8)
**Why parked:** release tags wait until S19 to S20 are done

- [ ] **S8.15** [All] VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags. Sized 2026-12-11: six repos plus an owner decision, so split into a to h; tick when all are done
  - [~] **S8.15a** [VCC] T-090: full test run 38/38 with and without a Marketplace clone; fixed the two selftests that failed on `analytics-spec` (encyclopedia reader now skips the … Log: `logs/PARKED.md`
  - [~] **S8.15b** [EMR] README tidy and `docs/KNOWN-LIMITS.md` (open EMR findings 3, 4, 5, 8, 9, 10; TZ note; browser checks not run). Log: `logs/PARKED.md`
  - [~] **S8.15c** [VCF] README tidy and `docs/KNOWN-LIMITS.md` refreshed (security finding 6, current status). Log: `logs/PARKED.md`
  - (finished rows S8.15d, S8.15e are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [~] **S8.15f** [Market] README status and new `docs/KNOWN-LIMITS.md`. Log: `logs/PARKED.md`
  - [~] **S8.15g** [Owner] Owner 2026-12-11: "fix as needed". Log: `logs/PARKED.md`
    - [~] **S8.15g3** [VCC] Findings 7, 8, 10: listens on 127.0.0.1 by default (HOST wins; 0.0.0.0 on Render), Host check (421, `VCC_ALLOWED_HOSTS`), CSP and Referrer-Policy, HSTS over … Log: `logs/PARKED.md`
    - [~] **S8.15g4** [Case] Findings 12, 13, 15, 16, 18. Log: `logs/PARKED.md`
      - [~] **S8.15g4a** [Case] Findings 12, 13, 15: JSON limit 6 MB (`JSON_MAX_BYTES`), import route only `IMPORT_MAX_BYTES`; listens on 127.0.0.1 (`HOST`; 0.0.0.0 on Render); DB certificate … Log: `logs/PARKED.md`
      - [~] **S8.15g4b** [Case] Finding 16: new `http-headers.js` first in `createApp`: CSP (inline allowed, `connect-src` http and https for the browser's LLM calls), frame protection, … Log: `logs/PARKED.md`
      - [~] **S8.15g4c** [Case] Finding 18: `knowledge.js` (vendored from Cohort; pin recorded with `--accept-local`, reason cites your "fix as needed"): a name that resolves to a private, … Log: `logs/PARKED.md`
    - [~] **S8.15g5** [Cohort] Findings 12, 13, 17, 18. Log: `logs/PARKED.md`
      - [~] **S8.15g5a** [Cohort] Findings 12, 13, 17: new `http-limits.js` (6 MB default; `IMPORT_MAX_BYTES` 512 MB only for `/api/import-fhir` and `/api/snomed/hierarchy/load`; saved sessions … Log: `logs/PARKED.md`
      - [~] **S8.15g5b** [Cohort] Finding 18: the same patch as Case's S8.15g4c applied to Cohort's `knowledge.js` (private-address check, redirects by hand). Log: `logs/PARKED.md`
    - [~] **S8.15g6** [Cohort] Findings 11, 15, 16. Log: `logs/PARKED.md`
      - [~] **S8.15g6a** [Cohort] Findings 15, 16: new `db-ssl.js` (certificate checked; `DB_SSL_CA`, `DB_SSL_INSECURE`) and `http-headers.js` (CSP with Google Fonts, frame protection, nosniff, … Log: `logs/PARKED.md`
  - (finished sub-rows S8.15g1, S8.15g2, S8.15g6b are in TRACKER_ARCHIVE.md, batch 2026-12-11 b)
  - [ ] **S8.15h** [All] T-091: `CHANGES.md` entry, tag `v0.1.0-demo` in each repo, first connectome release (DM2 + HTN). Blocked on a to g and a final `run tests` on all repos
