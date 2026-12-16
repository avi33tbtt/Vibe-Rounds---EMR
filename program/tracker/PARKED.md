# Parked rows (not deleted)

> Part of `../TRACKER.md`. Taken out of the stage files on 2026-12-14 (owner: sort the tracker, FHIR-native direction, decision E-11). Full row text kept below. To revive a row, move it back into its stage file. Read only when asked.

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

## S12.09 (from S12)
**Why parked:** covered by S14.09 (Fill pathway); live check goes to the owner list

- [ ] **S12.09** [EMR] Find why pathways do not show; show the VCF pathway suggestion in the chart. Sized 2026-12-11: finding plus two builds across VCF and EMR, so split into a to d; tick when all are done
  - (finished sub-rows S12.09a, S12.09b are in TRACKER_ARCHIVE.md, batch 2026-12-12)
  - [~] **S12.09c** [EMR] Chart panel shows name, why suggested, steps (text only). Log: `logs/PARKED.md`
  - [ ] **S12.09d** [Owner, EMR, VCF] Check the live apps (after S12.14): installs kept, admin page and demo switch reachable, panel shows

## S12.13 (from S12)
**Why parked:** content pack: author it after definitions are FHIR (S20), not in the old format

- [ ] **S12.13** [Market] (was blocked on the generator carrier; the route is now proven by S12.12: an authored Case pathway and profile with a generator block, then the pack) Snake bite pack (20 min clotting time, pathway): proof that the route repeats
  - [~] **S12.13a** [Market] Log: `logs/PARKED.md`
  - [~] **S12.13b** [Market] Log: `logs/PARKED.md`
  - [~] **S12.13c** [Market] Log: `logs/PARKED.md`

## S12.14 (from S12)
**Why parked:** S12.14a and S12.14b (https address allow-list, optional token) are reused by S19.06; the Render settings (S12.14d) are done when S19.06 needs them

- [ ] **S12.14** [EMR, VCF] Connect the two Render apps and add a live smoke-test script
  - [~] **S12.14a** [EMR] `src/vcf/client.js`: https VCF address allowed only for a host named in `EMR_VCF_ALLOWED_HOSTS` (none by default; loopback http unchanged); `EMR_VCF_TOKEN` … Log: `logs/PARKED.md`
  - [~] **S12.14b** [VCF] Optional `VCF_API_TOKEN`: when set, `/suggest`, `/prefill`, `/extract`, `/forms/*/questionnaire` and CDS Hooks need the bearer token (constant-time compare, … Log: `logs/PARKED.md`
  - (finished rows S12.14c are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [ ] **S12.14d** [Owner] Set the Render environment variables (EMR: `EMR_VCF_URL`, `EMR_VCF_ALLOWED_HOSTS`, `EMR_VCF_TOKEN`; VCF: `VCF_API_TOKEN`, `VCF_ALLOWED_HOSTS`), then run the smoke script Checklist prepared 2026-12-12: `docs/S12_14d_CHECKLIST.md` (token, variables, VCF steps, smoke command, failure table). Waiting for you

## S12.17 (from S12)
**Why parked:** import half is S21.05; kept for its text

- [ ] **S12.17** [EMR] Outside-file converter: transaction, searchset or batch Bundle to `collection`; `urn:uuid` references to `Type/id`; several Patients: choose one; nothing guessed silently. Sized 2026-12-12: converter, route and screen are over size S. Split into a to c; tick when all are done. Decisions made while sizing (tell me to change): one new file `src/import/convert-bundle.js`; a Bundle that names several Patients is never guessed: the answer is the list to choose from; an id that is not usable gets a stable new one (`imp-` and 16 hex), or the `urn:uuid` of its fullUrl
  - (finished rows S12.17b are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [~] **S12.17c** [EMR] Import screen: show the changes, and a choose-Patient list that sends the pick. Log: `logs/PARKED.md`
  - (finished sub-row S12.17a is in TRACKER_ARCHIVE.md, batch 2026-12-14)

## S12.19 (from S12)
**Why parked:** the sample files (big Synthea patient, HAPI-style example, a bad file) are the fixtures for S19.04 and S21.05

- [ ] **S12.19** [EMR] 3 outside sample files as test fixtures (big Synthea patient, HAPI-style example, a bad file) with their source in a README. Split 2026-12-12 into a and b (the HAPI file was not attached yet); tick when both are done
  - (finished sub-rows S12.19a, S12.19b are in TRACKER_ARCHIVE.md, batch 2026-12-14)

## S14.11 (from S14)
**Why parked:** needed only while the `fhir_*` feed lives; skip if S19.07 retires the feed (D-19c)

- [ ] **S14.11** [EMR] Feed parity for encounter-built data. Done when: real-PostgreSQL test passes

## S14.12 (from S14)
**Why parked:** moved into S20.05 (recommender contract)

- [ ] **S14.12** [EMR] `engine` setting local or vcf, parity on the live demo. Done when: both give the same suggestions

## S16.09 (from S16)
**Why parked:** covered by S19.05 (Case and Cohort ingest) once the feed is retired; revive if the owner keeps the feed

- [ ] **S16.09** [Case, Cohort] Engine-recorded data is counted by the installed disease modules. Done when: a synthetic encounter changes the expected counts

## S0.10 (from S0)
**Why parked:** SNOMED CT licence enquiry after 1 January 2027 (owner 2026-12-11); part of real terminology

- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts. Owner 2026-12-11: **after 1 January 2027**; not blocking anything before then

## Stage S9 (whole stage file)
**Why parked:** replaced by S21 (profile packs), after S19 and S20; the owner plan is the 2026-12-14 direction

# Tracker S9 (open rows only)

> Part of `../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../TRACKER_ARCHIVE.md`. Stage design note: `../stages/`.

## S9. EMR ease of use and FHIR profiles
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S9.01** (on hold, owner plan needed) [Owner] Describe the EMR ease-of-use changes and the FHIR profiles wanted (after S0 to S8 are complete). Claude then splits the work into rows here. Done when: the owner's description is written down as rows
- [!] **S9.02** (on hold, owner plan needed) [EMR] Modify the EMR for ease of use and FHIR profiles, as described in S9.01. Split before building. Done when: set per sub-row when S9.01 is answered


## Stage S10 (whole stage file)
**Why parked:** real terminology: waits for the licences (after 1 January 2027)

# Tracker S10 (open rows only)

> Part of `../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../TRACKER_ARCHIVE.md`. Stage design note: `../stages/`.

## S10. Real terminology across the whole ecosystem
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S10.01** (on hold, owner plan needed) [All] Inventory every place each repo uses demo or draft codes, and how each could load real SNOMED CT, LOINC and RxNorm files (the Cohort app already can add SNOMED files). Propose one shared way. Also check the Cohort `htn` module, which has only one SNOMED code beside six ICD-10 codes (S7.01 report). Done when: the list and proposal are agreed by the owner
- [!] **S10.02** (on hold, owner plan needed) [All] Load real terminology files from the owner's own licensed copies in every app (EMR, VCF, VCC, Case, Cohort, Market), easily, with the release and version shown. Licensed files are never committed. Split before building. Done when: each app loads a release and shows its version
- [!] **S10.03** (on hold, owner plan needed) [All] Real terminology takes over: once loaded, demo and draft codes are not used; a missing code is reported, never filled from the demo set. Split before building. Done when: end-to-end test: with a release loaded no app reads a demo code


## Stage S11 (whole stage file)
**Why parked:** user guide: write it when the build is stable, after S20

# Tracker S11 (open rows only)

> Part of `../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../TRACKER_ARCHIVE.md`. Stage design note: `../stages/`.

## S11. User guide
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S11.01** (on hold, owner plan needed) [All] User guide: first, everything critically important (prototype, synthetic data only, not for clinical use, draft and unreviewed content, licences, security, known limits); then how to set up the whole stack, load real terminology, and use each app. Split before building. Done when: the owner follows it on a clean machine and it works

**Order:** S9, S10 and S11 are ON HOLD until the owner gives the plan for each. `do next` and `do next small` skip them, and nothing in them is touched until then.
