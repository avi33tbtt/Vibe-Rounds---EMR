# Tracker MAIN (task list: only work still to do)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08. Split into main and archive 2026-12-10.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

**Read order for a session:** `ARCHITECTURE.md` (small) -> this file -> only the repo files the row names. Do **not** read `TRACKER_ARCHIVE.md` unless asked.

**Archive rule:** finished rows live in `TRACKER_ARCHIVE.md`. Move rows there in one batch after about 5 rows turn `[x]` (or at a stage end), not every task. Until then, keep a finished row here, one line.

## Progress
| Stage | Done / total | File |
|---|---|---|
| S0 Baseline: prove what exists, decide what is open | 7 / 10 | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S1 Shared contracts and scaffold | 5 / 7 | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 6 / 6 | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 6 / 7 | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 6 / 7 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 2 / 8 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 0 / 12 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 0 / 10 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |

**Next row: S5.07c** (E: `emr.form_capture` migration). Rows marked `[~]` below are built and wait for `run tests`.

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] Run tests and browser checks for T-100a/b, T-101, T-102 and T-072e (UI-CHECK). Done: T-102, T-072e, T-072. Waiting for [Owner] real OpenRouter key run: T-100a/b, T-101 (UI-CHECK AI settings 4, 12-28)
- [~] **S0.04** [Case] Run IMPROVE_PLAN SNAPSHOT test list (steps 1 to 4); then TASKS.md E5, F4. Split below; tick when a, b and c are done
  - [~] **S0.04b2** [Case] Fix the 13 failing tests in 11 files (list in Case IMPROVE_PLAN LOG). Split below; tick when a to f are done. Done when `npm test` has no failure on a throwaway database
    - (7 finished sub-row(s) of S0.04b2 are in TRACKER_ARCHIVE.md)
  - (3 finished sub-row(s) of S0.04 are in TRACKER_ARCHIVE.md)
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts

## S1. Shared contracts and scaffold
- [~] **S1.06** [Market] Encyclopedia chunks 0.1, 0.2, 0.3 (audit, conventions, decisions D5 to D7). Split below; tick when a, b and c are done
  - [!] **S1.06c** [Owner] Chunk 0.3: record final choices for D5, D6, D7 in ENCYCLOPEDIA_PLAN section 2. Blocked on your answer. Prepared: Market `docs/DECISIONS_D5_D7.md` (recommends confirming all three). Done when: recorded as Confirmed
  - (2 finished sub-row(s) of S1.06 are in TRACKER_ARCHIVE.md)
- [ ] **S1.07** [Market] Integration EMR-2 and EMR-3: confirm D2 wording and ICD-as-crosswalk

## S2. EMR core and terminology

## S3. Feed to the two analytics apps
- [ ] **S3.06** [Cohort] Integration EMR-1, EMR-2, EMR-3. Split into a, b, c (the Cohort row ids); tick when all are done
  - [ ] **S3.06b** [Cohort] EMR-2: cohorts and disease modules on EMR-shaped rows. Split below (the check found two gaps); tick when 1, 2 and 3 are done
    - [ ] **S3.06b3** [Cohort] Vaccination coverage must count SNOMED CT vaccine codes (CVX only today). Needs SNOMED codes verified against a SNOMED release. Done when: the second KNOWN GAP test is turned into a passing count
    - (2 finished sub-row(s) of S3.06b are in TRACKER_ARCHIVE.md)
  - (3 finished sub-row(s) of S3.06 are in TRACKER_ARCHIVE.md)

## S4. EMR clinical screens
- [ ] **S4.07** [EMR] E4.7 coding queue and formulary. Split into a to i; tick when all are done. Model (PLAN section 3): a coded element with text and no code is never guessed; it is listed in the Needs coding queue (found with `validateResourceCodings`, `unmapped`), with review states proposed, approved, edited, rejected. A local drug (Nepal brand) is mapped in a formulary table to an RxNorm ingredient or clinical drug, reviewed by a named person; many may have no match. Terminology release status is shown. Demo codes stay marked unverified (S0.10). Done: a to i
  - [ ] **S4.07i** [EMR] Needs coding on screen (`public/needs-coding.js`). Split into i1 to i3; tick when all are done. Screen checks for each: headless Chromium, keyboard, 1200 px and 375 px, no sideways scroll, no outside request, no page errors.
    - [ ] **S4.07i2** [EMR] Decide (doctor only). Split into a to c; tick when all are done. The reviewer is the signed-in user and is never typed; every decision sends `version` as `resourceVersion` and `decision.version` (0 if none) as `expectedVersion`. Done: a to c
      - [~] **S4.07i2b** [EMR] Screen: a Decide button on each row of the Needs coding list (doctor only) opens a panel with code search (system choice only when the element allows two, nothing chosen by default) and Propose or Save new code, and Reject (asks first) ... (full detail: TRACKER_ARCHIVE.md)
      - [~] **S4.07i2c** [EMR] Screen: Approve on a proposed element (doctor only), sending no code. Done when: doctor approves and the row shows approved, other states have no Approve, a stale version shows a message and the list is read again, browser checks as in S4.07i1
      - (1 finished sub-row(s) of S4.07i2 are in TRACKER_ARCHIVE.md)
    - [~] **S4.07i3** [EMR] Apply (doctor only): a button on approved and edited elements for `POST /api/coding/queue/apply`, sending `version` and `decision.version`; the list is read again so the element leaves the queue ... (full detail: TRACKER_ARCHIVE.md)
    - (1 finished sub-row(s) of S4.07i are in TRACKER_ARCHIVE.md)
  - (8 finished sub-row(s) of S4.07 are in TRACKER_ARCHIVE.md)

## S5. Forms from VCF
- [!] **S5.02** [Owner] Review the three demo relationships and forms (named reviewer, evidence). Prepared 2026-12-09: `docs/REVIEW_S5_02.md`. Blocked on your answers. Found: only two relationship drafts exist (fever, DM2); HTN to Blood pressure has none
- [!] **S5.03** [VCF] T-111 tag and first released package; integration EMR-4. Blocked on S5.02: `releasePackage` refuses proposed or draft relationships and a form needs a named reviewer, and nothing here may be marked reviewed on the owner's behalf
- [~] **S5.04** [VCF] Integration EMR-2 contract test with the S1.05 Bundles. Built: VCF `src/integration/emr-contract.js` (selftest, registered in `scripts/run-tests.js`), the four Bundles in VCF `fixtures/emr/` with a checksum pin; EMR fixtures got `+05:45` on five times (see S5.04b). Module selftest passes ... (full detail: TRACKER_ARCHIVE.md)
- [~] **S5.05** [VCF] Integration EMR-1 shared UI. All five sub-rows built, wait for tests (tick when a to e are `[x]`). Five pages, so split below (a shared stylesheet, then one page each); tick when a to e are done ... (full detail: TRACKER_ARCHIVE.md)
  - [~] **S5.05a** [VCF] Shared sheet `ui/vcf-ui.css` (the Case tokens verbatim, sha256 pinned, plus layout built only from them), served from the allowlist (`vcf-ui.css`, ten names now) with CSP `style-src 'self' 'unsafe-inline'` (inline kept until b to e are done); `fill.html` restyled with no inline style ... (full detail: TRACKER_ARCHIVE.md)
  - [~] **S5.05b** [VCF] `ui/builder.html` onto the shared sheet (its inline `<style>` dropped, builder rules added to `vcf-ui.css`, page added to `RESTYLED` in `src/ui/ui-style.js`). Built (VCF `64af468`): `ui-style`, `ui-check`, `builder-check`, `llm-check` and server selftests pass ... (full detail: TRACKER_ARCHIVE.md)
  - [~] **S5.05c** [VCF] `ui/mapper.html` onto the shared sheet. Built (VCF `4e6cde7`): inline style dropped, label and input rules extended to labels outside a fieldset, page added to `RESTYLED`. Selftests pass (`ui-style`, `ui-check`, `builder-check`, `llm-check`, server) ... (full detail: TRACKER_ARCHIVE.md)
  - [~] **S5.05d** [VCF] `ui/llm.html` onto the shared sheet. Built (VCF `9080281`): inline style dropped, `.mut` and paragraph wrapping added, page added to `RESTYLED`; its own CSP (openrouter.ai for connect) is unchanged. Selftests pass; browser check 16 of 16 (four pages, 1280 and 390, light and dark ... (full detail: TRACKER_ARCHIVE.md)
  - [~] **S5.05e** [VCF] `ui/preview.html` and the CSP. Built (VCF `5c6c7dd`): the page is generated and opens from disk under a no-network CSP, so it cannot link the sheet; `scripts/build-preview.js` now inlines `ui/vcf-ui.css` (the two `http` hits were FHIR extension URIs in the data, not network use) ... (full detail: TRACKER_ARCHIVE.md)
- [ ] **S5.06** [EMR] E5.1 suggest and prefill proxy. Four parts, so split below (the plan sizes it M); tick when a to d are done. Done when the contract test passes
  - [~] **S5.06d** [EMR] Contract test against a real VCF (`--demo`), run when env `EMR_VCF_DIR` points at a VCF clone: the four fixtures, built into Bundles through the store, give the suggestions and prefill shown in `contracts/integration.md` ... (full detail: TRACKER_ARCHIVE.md)
    - [ ] **S5.06d2** [EMR] Suggest against the real VCF (needs `EMR_TEST_ADMIN_URL` too). Split into a to c (a store helper with the first answers, then suppression, then removal and planted faults); tick when all are done. Compare every answer with `contracts/integration.md` section 2.1. Reuse `test/helpers/real-vcf.js` and the store set-up of `test/vcf-bundle-db.test.js`; add to `test/vcf-real-contract.test.js`. Skipped, with the reason, unless both `EMR_VCF_DIR` and `EMR_TEST_ADMIN_URL` are set. Done: a to c
      - [~] **S5.06d2a** [EMR] Helper `test/helpers/fixture-store.js` (`makeFixtureStore()`: throwaway database, `migrate`, one user per role, the four S1.05 fixtures stored through `store.create`, `close()` drops the database even on failure) and the first two answers: each of the four patients built with ... (full detail: TRACKER_ARCHIVE.md)
      - [~] **S5.06d2b** [EMR] Suppression by a recent result. Done when: DM2+HTN (`pt-dm2htn-c`) has `hba1c` suppressed by the recent result, with the reason VCF gives passed through unchanged; fever (`pt-fever-d`) has `body-temperature` suppressed; both equal the section 2.1 text ... (full detail: TRACKER_ARCHIVE.md)
      - (1 finished sub-row(s) of S5.06d2 are in TRACKER_ARCHIVE.md)
    - [~] **S5.06d3** [EMR] Prefill against the real VCF, and how to run it: `client.prefill` for `hba1c` (8.2), blood pressure (148/92) and body temperature (38.6) with their sources, against section 2.2; `insufficient-context` passes through unchanged; run instructions (`EMR_VCF_DIR=... EMR_TEST_ADMIN_URL= ... (full detail: TRACKER_ARCHIVE.md)
    - (1 finished sub-row(s) of S5.06d are in TRACKER_ARCHIVE.md)
  - (3 finished sub-row(s) of S5.06 are in TRACKER_ARCHIVE.md)
- [ ] **S5.07** [EMR] E5.2 fill, extract, review, save with Provenance. Seven parts (the plan sizes it M), so split below; tick when a to g are done. Done when: fever to temperature works end to end and is not suggested twice (stage S5 exit gate)
  - [~] **S5.07a** [EMR] Client `extract(response, {patientId, formId, version})` in `src/vcf/client.js`: POST `/extract` (contract 2.3) with `subject=Patient/<id>`; a 200 passes through unchanged ... (full detail: TRACKER_ARCHIVE.md)
  - [ ] **S5.07c** [EMR] Migration `emr.form_capture` (QuestionnaireResponse id and version, form id, form version, checksum, saved by, time; append only) and store `src/store/form-capture.js` (`record`, `forPatient`). Done when: a store test passes on PostgreSQL 16, a capture needs an existing stored QuestionnaireResponse of that patient, the checksum is of the stored response, UPDATE and DELETE are refused, and a planted fault fails it
  - [ ] **S5.07d** [EMR] Save route `POST /api/patients/:id/forms/save` `{ formId, version, response, reviewed: [observation ids kept] }`: the doctor-reviewed extract is written through the store (QuestionnaireResponse, then the kept Observations with EMR ids, then one Provenance naming them), each coding-rule checked, then `form_capture` recorded. Done when: a server test passes on PostgreSQL 16, an unreviewed or dropped observation is not written, a refused write stores none of the three, the Provenance targets the saved Observations, and a planted fault fails it
  - [ ] **S5.07e** [EMR] Fill screen (`public/forms.js`): a Forms block in the chart with the suggestions from `/suggest` (demo and review state shown as VCF sends them), a prefilled form from `/prefill` and a completed response sent to `/extract`. Screen checks as in S4.06b. Done when: doctor and nurse see suggestions and fill a form, viewer and lab have no block, an unavailable VCF is not drawn as an empty list
  - [ ] **S5.07f** [EMR] Review and save screen: the extracted Observations listed with value, unit and code, each kept or dropped by the doctor, one Save button for `/forms/save`. Screen checks as in S4.06b. Done when: only kept observations are saved, nothing is saved without a click, a refusal is shown with the form kept
  - [ ] **S5.07g** [EMR] End to end against the real VCF (`EMR_VCF_DIR` and `EMR_TEST_ADMIN_URL`): fever suggests `body-temperature`, the form is filled, extracted, reviewed and saved, and the next `/suggest` no longer suggests it. Done when: that test passes, DM2 to HbA1c works the same way, and the full suite is green with both variables unset
  - (1 finished sub-row(s) of S5.07 are in TRACKER_ARCHIVE.md)

## S6. Signals from VCC-FHIR
- [ ] **S6.01** [VCC] T-020, T-022 LOINC subset and versioning
- [ ] **S6.02** [VCC] T-021 SNOMED CT loader and demo subset; integration EMR-1 (ICD as crosswalk only)
- [ ] **S6.03** [VCC] T-023 terminology edges
- [ ] **S6.04** [VCC] T-030, T-031, T-032 FHIR extraction, fixtures (use S1.05), concept map
- [ ] **S6.05** [VCC] T-044, T-045 Marketplace sync and diff
- [ ] **S6.06** [VCC] T-050, T-051, T-053 builder, identity, graph queries
- [ ] **S6.07** [VCC] T-055, T-056 review state and update script
- [ ] **S6.08** [VCC] T-052, T-054 reviewed edges and publisher
- [ ] **S6.09** [VCC] T-060, T-061 context resolver and signal engine
- [ ] **S6.10** [VCC] T-062, T-063, T-064 demo rules, wording, safety tests
- [ ] **S6.11** [VCC] T-070 read-only API; integration EMR-2 signals contract
- [ ] **S6.12** [EMR] E6.1 signals panel

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [ ] **S7.01** [Market] Integration EMR-1: coding coverage report for `fhir/`
- [ ] **S7.02** [Market] Encyclopedia 1.1 to 1.5 element schema, bindings, validator
- [ ] **S7.03** [Market] Encyclopedia 2.1 to 2.5 terminology and crosswalks
- [ ] **S7.04** [Market] Encyclopedia 3.1 to 3.4 relationships
- [ ] **S7.05** [Market] Encyclopedia 4.1 to 4.6 artifact types and packaging
- [ ] **S7.06** [Market] Encyclopedia 5.1 to 5.3 projections
- [ ] **S7.07** [Market] Publish VCF and VCC releases under `fhir/`, not `ccis-market/1` (see VCF `docs/ARTEFACT-PROPOSAL.md`)
- [ ] **S7.08** [Market] Encyclopedia 6.1 to 6.5 suggestion engine. First decide how it differs from VCF and VCC, so there are not three suggestion engines
- [ ] **S7.09** [Market] Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side)
- [ ] **S7.10** [Market] Encyclopedia 8.1 to 8.4 slice, end to end, clinical review, gaps

## S8. Visual Connectome explorer, interoperability, hardening, release
- [ ] **S8.01** [VCC] T-075 explorer API (read-only)
- [ ] **S8.02** [VCC] T-076 searchable list browser with filters
- [ ] **S8.03** [VCC] T-076b Marketplace value view
- [ ] **S8.04** [VCC] T-077 **visual graph canvas** (Cytoscape.js vendored, no CDN)
- [ ] **S8.05** [VCC] T-078 detail panel and version history
- [ ] **S8.06** [VCC] T-079 four browsing modes: global, concept, pathway, analytics
- [ ] **S8.07** [VCC] T-079b shortest path and subgraph export
- [ ] **S8.08** [EMR] Open the visual explorer from a chart, problem or signal, at that concept (no patient data sent, only the code)
- [ ] **S8.09** [Owner] Browse the connectome yourself: DM2 and HTN, all four modes, `Reviewed only` and `Show all`
- [ ] **S8.10** [VCC] T-072, T-073, T-074 signal viewer, review screen, accessibility; integration EMR-3
- [ ] **S8.11** [VCC] T-080 to T-084 FHIR client, CDS Hooks, docs, consumption proof, CCIS map stub
- [ ] **S8.12** [EMR] E7.1 FHIR export and staged import
- [ ] **S8.13** [EMR] Stack script: PostgreSQL, EMR, VCF, VCC, both analytics apps; end-to-end test
- [ ] **S8.14** [EMR] E7.3 HTTPS, backup, restore test; security review of every service
- [ ] **S8.15** [All] VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags

## Later, not scheduled
- VCF and VCC reading the feed tables directly (integration VCF EMR-3, VCC EMR-4). Needs an owner decision.
- EMR E7.2 CCIS FHIR Mode mapping.
- Case app IR10b, IR10c.
- The `CCIS_TASK_TRACKER.md` files belong to the CCIS side and are not part of this programme.


## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-09 | S5.06d2c | Passed on PostgreSQL 16 and the VCF clone at `9778812` (`TZ=UTC`): `test/vcf-real-contract.test.js` 8/8; both variables unset: 3 pass, 5 skipped with reasons. Fever Bundle before: `body-temperature` suppressed; after `markEnteredInError` on `obs-temp-d-1` through the store: suggested again (`fever-temperature`), equal to a direct VCF call ... (full detail: TRACKER_ARCHIVE.md)
| 2026-12-09 | S5.06d3 | Passed on PostgreSQL 16 and the VCF clone at `9778812` (`TZ=UTC`): `test/vcf-real-contract.test.js` 16/16 and `test/integration-contract.test.js` with both variables set; with both unset the full suite is 142 pass, 0 fail, 209 skipped with reasons ... (full detail: TRACKER_ARCHIVE.md)
| 2026-12-09 | S5.07a | Built, tested without a database (`TZ=UTC`): `test/vcf-client-extract.test.js` 7/7 with `vcf-client` 10/10; `scaffold`, `integration-contract`, `clock` pass; full suite not run. S5.07 was fill, extract, review and save with Provenance, two server routes, a migration, a store and two screens, so it is split into a to g; only a is built ... (full detail: TRACKER_ARCHIVE.md)
| 2026-12-09 | S5.07b | Passed on a real PostgreSQL 16 (`apt-get update`, `apt-get install postgresql`, `pg_ctlcluster 16 main start`; `TZ=UTC`). `POST /api/patients/:id/extract?formId&version` in `src/server/vcf.js`, body a completed `QuestionnaireResponse`. Order: query judged, then permission and patient, then the body ... (full detail: TRACKER_ARCHIVE.md)
| 2026-12-10 | housekeeping | Tracker split into `TRACKER.md` (open rows, 240 KB to about 19 KB) and `TRACKER_ARCHIVE.md` (finished rows, full log). Added `STACK_ARCHITECTURE.md` and an `ARCHITECTURE.md` in each of the six repos, with `program/tools/gen_filemap.py` to refresh the file maps |
