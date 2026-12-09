# Tracker MAIN (task list: only work still to do)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08. Split into main and archive 2026-12-10.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

**Read order for a session:** `ARCHITECTURE.md` (small) -> this file -> only the repo files the row names. Do **not** read `TRACKER_ARCHIVE.md` unless asked.

**Archive rule:** finished rows live in `TRACKER_ARCHIVE.md`. Move rows there in one batch after about 5 rows turn `[x]` (or at a stage end), not every task. Until then, keep a finished row here, one line.

## Progress
| Stage | Done / total | File |
|---|---|---|
| S0 Baseline: prove what exists, decide what is open | 7 / 10 | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S1 Shared contracts and scaffold | 6 / 7 | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 6 / 6 | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 6 / 9 | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 6 / 8 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 2 / 9 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 3 / 16 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 0 / 11 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |

**Next row: S7.04c** [Market]. Order: S7.04c, S7.04d, S6.14, S3.08, S3.09, then S6.04c. (S5.08 waits for `run tests`; S3.06b3 and S0.10 wait for your SNOMED CT release and licence.) Rows marked `[~]` below are built and wait for `run tests`.

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] Run tests and browser checks for T-100a/b, T-101, T-102 and T-072e (UI-CHECK). Done: T-102, T-072e, T-072. Waiting for [Owner] real OpenRouter key run: T-100a/b, T-101 (UI-CHECK AI settings 4, 12-28)
- [~] **S0.04** [Case] Run IMPROVE_PLAN SNAPSHOT test list (steps 1 to 4); then TASKS.md E5, F4. Split below; tick when a, b and c are done
  - [~] **S0.04b2** [Case] Fix the 13 failing tests in 11 files (list in Case IMPROVE_PLAN LOG). Split below; tick when a to f are done. Done when `npm test` has no failure on a throwaway database
    - (7 finished sub-row(s) of S0.04b2 are in TRACKER_ARCHIVE.md)
  - (3 finished sub-row(s) of S0.04 are in TRACKER_ARCHIVE.md)
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts

## S1. Shared contracts and scaffold
- [x] **S1.06** [Market] Encyclopedia chunks 0.1, 0.2, 0.3 (audit, conventions, decisions D5 to D7). Split below; tick when a, b and c are done
  - (3 finished sub-row(s) of S1.06 are in TRACKER_ARCHIVE.md)

## S2. EMR core and terminology

## S3. Feed to the two analytics apps
- [ ] **S3.06** [Cohort] Integration EMR-1, EMR-2, EMR-3. Split into a, b, c (the Cohort row ids); tick when all are done
  - [ ] **S3.06b** [Cohort] EMR-2: cohorts and disease modules on EMR-shaped rows. Split below (the check found two gaps); tick when 1, 2 and 3 are done
    - [!] **S3.06b3** [Cohort] Vaccination coverage must count SNOMED CT vaccine codes (CVX only today). Needs SNOMED codes verified against a SNOMED release. Done when: the second KNOWN GAP test is turned into a passing count. Blocked 2026-12-10 on S0.10 [Owner]: no SNOMED CT release to check the vaccine codes against, and nothing here may be marked verified on the owner's behalf
    - (2 finished sub-row(s) of S3.06b are in TRACKER_ARCHIVE.md)
  - (3 finished sub-row(s) of S3.06 are in TRACKER_ARCHIVE.md)
- [ ] **S3.08** [Case] Check a case file: upload the EMR's downloaded Bundle and see which analytics suit it (added 2026-12-10 at the owner's request; for apps not connected to the EMR). Relationships come from the connectome slices of installed modules (S6.13, S6.14), by code, no LLM; the check stores nothing from the file. Split into a to c; tick when all are done
  - [ ] **S3.08a** [Case] After S6.14: copy the shared matcher and slices for the installed profiles and templates; Bundle in, suggestions out with matched and missing. Done when: a selftest on the four S1.05 Bundles passes, and fever says no matching profile
  - [ ] **S3.08b** [Case] Route for the matcher (signed in, one patient per file, size limit, nothing written to the database or logs from the file). Done when: a server test shows the answer, the refusals and that no table changes
  - [ ] **S3.08c** [Case] Screen: choose a file, see the suggestions, then optionally import it with the existing import (data-use confirmation unchanged, never batch `emr`) and open the analytic. Done when: browser check with a file downloaded from the EMR
- [ ] **S3.09** [Cohort] The same for the cohort app's disease modules. One patient only shows which modules apply; cohort results need many patients. Split into a to c; tick when all are done
  - [ ] **S3.09a** [Cohort] The same shared matcher over slices for the installed disease modules. Done when: a selftest on the four S1.05 Bundles passes
  - [ ] **S3.09b** [Cohort] Route, as S3.08b. Done when: a server test passes
  - [ ] **S3.09c** [Cohort] Screen, as S3.08c, also taking several files at once into one batch. Done when: browser check with files downloaded from the EMR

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
- [ ] **S4.08** [EMR] Complaints section in the chart, placed before Problems (owner request 2026-12-10). A complaint is what the patient reports and must stay distinct from a diagnosis, in the chart, the Bundle and the analytics feed. Split into a to c; tick when all are done
  - [ ] **S4.08a** [EMR] Decide and record the FHIR shape and codes (SNOMED CT finding, plus onset or duration), then store and API with the same permission and audit rules as problems. Done when: server tests on PostgreSQL pass and a complaint is not counted as a problem
  - [ ] **S4.08b** [EMR] Screen: Complaints above Problems, add and correct. Done when: browser check at 1200 px and 375 px
  - [ ] **S4.08c** [EMR] Complaints in the case Bundle (export and `/suggest`) and the de-identified feed, with no free text in the feed. Done when: tests show they arrive as complaints, not diagnoses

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
- [~] **S5.07** [EMR] E5.2 fill, extract, review, save with Provenance. Seven parts (the plan sizes it M), so split below; tick when a to g are done. Done when: fever to temperature works end to end and is not suggested twice (stage S5 exit gate)
  - [~] **S5.07a** [EMR] Client `extract(response, {patientId, formId, version})` in `src/vcf/client.js`: POST `/extract` (contract 2.3) with `subject=Patient/<id>`; a 200 passes through unchanged ... (full detail: TRACKER_ARCHIVE.md)
  - [~] **S5.07e** [EMR] Fill screen (`public/forms.js`). Split into e1 to e3; tick when all are done. Screen checks as in S4.06b
    - [~] **S5.07e3** [EMR] "Check form" in `public/forms.js` and `index.html`: builds a completed `QuestionnaireResponse` from the typed answers, POSTs `/extract`, lists the extracted observations (concept, value, unit), keeps the answer in `extracted` for S5.07f; refusal, unavailable and nothing-to-extract are said in words with the form kept; nothing is stored. Built: `node --check` only. Waiting for the browser checks as in S4.06b (real VCF `--demo`): doctor 1200 px, nurse 375 px, a refusal, no sideways scroll, no outside request
  - [~] **S5.07f** [EMR] Review and save screen: the extracted Observations listed with value, unit and code, each kept or dropped by the doctor, one Save button for `/forms/save`. Screen checks as in S4.06b. Done when: only kept observations are saved, nothing is saved without a click, a refusal is shown with the form kept. The Save button is disabled while saving: `/forms/save` does not refuse the same form sent twice. Built: `public/forms.js`, `index.html` (a tick box per observation, none ticked at first; Save for doctor only, disabled while saving and until one is ticked; refusal and outage said in words, form kept). `node --check` only; browser checks not run
  - [~] **S5.07g** [EMR] End to end against the real VCF (`EMR_VCF_DIR` and `EMR_TEST_ADMIN_URL`): fever suggests `body-temperature`, the form is filled, extracted, reviewed and saved, and the next `/suggest` no longer suggests it. Done when: that test passes, DM2 to HbA1c works the same way, and the full suite is green with both variables unset. Built: `test/forms-e2e-real-vcf.test.js` (through the EMR routes, real VCF `--demo`, PostgreSQL 16, `TZ=UTC`): 3/3 pass with both variables set, planted fault (save skipped) fails 2, with both unset the two real tests are skipped. Full suite not run
- [~] **S5.08** [EMR] Case export as a FHIR Bundle: a parallel test channel to the VCF app (added 2026-12-10 at the owner's request). A doctor or nurse downloads one patient's case as a Bundle file and uploads it by hand in VCF's fill page (`ui/fill.html` already takes a Bundle `.json` file), so VCF's suggestions can be checked without the EMR in the loop. The file is the same Bundle the EMR sends to `/suggest` (`buildPatientBundle`), so both channels judge the same input. Three parts; tick when a to c are done. Synthetic data only: the file holds identified EMR records
  - [~] **S5.08a** [EMR] Route `GET /api/patients/:id/export`: same roles, patient check and 404 as suggest (doctor and nurse), one extra audit row for the download (new permission `case.export`), body is the Bundle exactly as `buildPatientBundle` gives it, `Content-Type: application/fhir+json`, `Content-Disposition: attachment; filename="case-<id>.json"`. Done when: a server test on PostgreSQL 16 shows the body equals what `/suggest` sends, viewer, lab and admin get 403 with nothing returned, signed out 401, an unknown patient 404, the audit row is written, and a planted fault (a different Bundle) fails it. Built: `GET /api/patients/:id/export` in `src/server/vcf.js`, `canExportCase` and `authorizeCaseExport` (doctor and nurse), `test/server-case-export-db.test.js` 4/4 on PostgreSQL 16 (`TZ=UTC`); `permissions` and `server-forms-save-db` tests still pass; the rest of the suite not run
  - [~] **S5.08b** [EMR] Button "Download case for VCF" in the chart (`public/forms.js`, doctor and nurse only), with a one-line note that the file holds identified synthetic records. Screen checks as in S4.06b. Done when: the file saves, its content equals the route's, other roles see no button. Built: button and note in the Forms block (`public/index.html`, `public/forms.js`), saves `/export` as `case-<id>.json`. Headless Chromium on the real `scripts/serve.js` and PostgreSQL 16, 24/24: doctor 1200 px and nurse 375 px see it, download a Bundle named `case-<id>.json` (Patient first) by click, status says saved, no sideways scroll, no page error or outside request; viewer and lab have no button. File content not compared byte for byte with the route (the route test covers that)
  - [~] **S5.08c** [EMR] Parallel-channel test against a real VCF (`EMR_VCF_DIR`, `EMR_TEST_ADMIN_URL`): the exported file posted straight to VCF `/suggest` gives the same answer as the EMR's own `/suggest` for all four fixtures. Done when: that test passes and is skipped with its reason when either variable is unset. Built: `test/case-export-real-vcf.test.js` on PostgreSQL 16 and a real VCF `--demo` (`TZ=UTC`): the exported file posted to VCF `/suggest` equals the EMR route's answer for all four fixtures, the fill page's plain call (no query) is accepted, a file with the temperature removed gives a different answer (planted fault); skipped with its reason when either variable is unset. Full suite not run
  - (9 finished sub-row(s) of S5.07 are in TRACKER_ARCHIVE.md)
- [ ] **S5.09** [VCF] Read relationships from connectome slices instead of its own files (owner decision 2026-12-10; after S6.14 and S6.16). Split before building. Done when: the same suggestions as before for the four S1.05 Bundles, and draft links still labelled

## S6. Signals from VCC-FHIR
- [x] **S6.01** [VCC] T-020, T-022 LOINC subset and versioning. Built (VCC `3bb5d02`): T-020 was already in place (26 demo concepts, status `unverified`, not checked against a LOINC release); added `index.lookup(code)` giving `{system, version, entry}` and `src/terminology/pins.js` (`checkPins`: ok, version-changed, unknown-code, no-index; reports only). Selftests pass, 11/11 in VCC
- [x] **S6.03** [VCC] T-023 `is-a` terminology edges (`src/connectome/terminology-edges.js`). VCC `f041e11`; demo hierarchy unverified (S0.10)
- [ ] **S6.04** [VCC] T-030, T-031, T-032 FHIR extraction, fixtures (use S1.05), concept map. Split into a to c; tick when all are done
  - [x] **S6.04a** [VCC] T-030 FHIR R4 extraction (`src/fhir/extract.js`, `docs/FHIR-VERSIONS.md`). VCC `112fd82`
  - [x] **S6.04b** [VCC] T-031 seven synthetic Bundles in `fixtures/` and `src/fhir/fixtures-check.js`. VCC `da34292`
  - [ ] **S6.04c** [VCC] T-032 `mappings/fhir-concept-map.json`: for each demo concept, the FHIR resource and element that carries it. Done when: validator and selftest pass
- [ ] **S6.05** [VCC] T-044, T-045 Marketplace sync and diff
- [ ] **S6.06** [VCC] T-050, T-051, T-053 builder, identity, graph queries
- [ ] **S6.07** [VCC] T-055, T-056 review state and update script
- [ ] **S6.08** [VCC] T-054 publisher only. T-052 (editing and review of clinical edges in VCC) is dropped: relationships are written and reviewed only in the Marketplace (owner decision 2026-12-10)
- [ ] **S6.09** [VCC] T-060, T-061 context resolver and signal engine
- [ ] **S6.10** [VCC] T-062, T-063, T-064 demo rules, wording, safety tests
- [ ] **S6.11** [VCC] T-070 read-only API; integration EMR-2 signals contract
- [ ] **S6.12** [EMR] E6.1 signals panel
- [x] **S6.13** [VCC] Slice contract `connectome-slice/1`: validator, merge, draft fever example, `docs/SLICES.md`; relations in the Market format. VCC `dd7e2cb`
- [ ] **S6.14** [VCC] Shared matcher: merged slices and patient codes with dates in; suggested, not enough data or no match out. Done when: selftest on the fixtures, draft edges labelled and hidden outside demo mode
- [ ] **S6.15** [VCC] Export slices from a built connectome (after S6.06 and S6.08). Done when: same input gives the same checksum
- [x] **S6.16** [Market] VCF's two relationships (fever-temperature, dm2-hba1c) are draft relation sets in the encyclopedia with source and checksum; none reviewed. Market `d132a07`

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [ ] **S7.01** [Market] Integration EMR-1: coding coverage report for `fhir/`
- [x] **S7.02** [Market] Encyclopedia 1.1 to 1.5 element schema, bindings, validator. a to d done
  - [x] **S7.02a** [Market] 1.1 element schema validator, example, test. Market `dd28c55`
  - [x] **S7.02b** [Market] 1.2 and 1.3 bindings and crosswalks; ICD only as a crosswalk. Market `779fd9b`
  - [x] **S7.02c** [Market] 1.4 the 11 field sets as draft composite elements under `encyclopedia/`; all validate, `artefacts/` unchanged. Market `f7bdb36`
  - [x] **S7.02d** [Market] 1.5 `encyclopedia/index.json`, `--check`, CI step. Market `e44bc8f`
- [ ] **S7.03** [Market] Encyclopedia 2.1 to 2.5 terminology and crosswalks
- [ ] **S7.04** [Market] Encyclopedia 3.1 to 3.4 relationships. The one place relationships are written and reviewed. Split into a to d (split 2026-12-10); tick when all are done
  - [x] **S7.04a** [Market] 3.1 relation schema (`scripts/relation-schema.js`, type `relation-set`). Market `dccbbe9`
  - [x] **S7.04b** [Market] 3.3 relation checks across sets (`scripts/check-relations.js`: dangling ends, cycles, duplicates; draft warns, reviewed fails), CI step. Market `117ac16`
  - [ ] **S7.04c** [Market] 3.2 author the initial draft relations and the draft elements they name for diabetes, hypertension and metabolic risk (synthetic, nothing reviewed; the four elements S6.16 points at first). Done when: `check-relations.js --strict` has no warning and all validate
  - [ ] **S7.04d** [Market] 3.4 graph queries: from an element, from a disease, from a patient's available elements (by code, no LLM). Done when: a test on the S7.04c relations passes
- [ ] **S7.05** [Market] Encyclopedia 4.1 to 4.6 artifact types and packaging
- [ ] **S7.06** [Market] Encyclopedia 5.1 to 5.3 projections
- [ ] **S7.07** [Market] Publish VCF and VCC releases under `fhir/`, not `ccis-market/1` (see VCF `docs/ARTEFACT-PROPOSAL.md`)
- [ ] **S7.08** [Market] Encyclopedia 6.1 to 6.5 suggestion engine. First decide how it differs from VCF and VCC, so there are not three suggestion engines
- [ ] **S7.09** [Market] Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side)
- [ ] **S7.10** [Market] Encyclopedia 8.1 to 8.4 slice, end to end, clinical review, gaps
- [ ] **S7.11** [Market] Fever pathway and 6 hourly fever chart as draft packages that declare their data needs; publish a slice beside each package. Done when: checksums verify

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
| 2026-12-10 | S5.08b | "Download case for VCF" built in the chart. Headless Chromium, real server, PostgreSQL 16: 24/24 (doctor and nurse download a Bundle file, viewer and lab have no button, no sideways scroll, page error or outside request) |
| 2026-12-10 | S5.08c | Parallel-channel test: the exported file posted straight to a real VCF gives the EMR's own `/suggest` answer for all four fixtures (2/2 on PostgreSQL 16, real VCF `--demo`); S5.08 fully built |
| 2026-12-10 | S6.02b | VCC `f658718`: RF2 snapshot loader added, VCC selftests 13/13 (Marketplace real-clone checks skipped); not tried on a real release. S6.02 split; S6.02a (`5bb6b7f`) was pushed earlier without a tracker entry |
| 2026-12-10 | S6.02c | VCC `f180953`: V-024 recorded, EMR-1 ticked; S6.02 done. Documents only, no tests run |
| 2026-12-10 | S6.03 | VCC `f041e11`: is-a edges for chosen codes and their ancestors, all validate; VCC selftests 14/14 (Marketplace real-clone checks skipped) |
| 2026-12-10 | S6.04a | VCC `112fd82`: R4 extraction; VCC selftests 15/15 (Marketplace real-clone checks skipped); also read the four EMR fixtures, nothing uncoded. R5 notes are unchecked. S6.04 split |
| 2026-12-10 | S6.04b | VCC `da34292`: four S1.05 Bundles copied, three made (missing HbA1c, stale HbA1c, empty); VCC selftests 16/16 (Marketplace real-clone checks skipped) |
| 2026-12-10 | S7.02a | Market `dd28c55`: element validator; Market `node --test` 50 pass, 28 skipped (need a CCIS checkout). S7.02 split |
| 2026-12-10 | S7.02b | Market `779fd9b`: bindings and crosswalks; `node --test` 52 pass, 28 skipped (need a CCIS checkout) |
| 2026-12-10 | tests | Marketplace 80/80, catalog and market checks pass with CCIS at its head and at the CI pin `590dd54` (Studio copy check included); VCC 16/16 with the real Marketplace clone. S1.06 and S6.01 ticked |
| 2026-12-10 | S7.02c | Market `f7bdb36`: 11 ecosystem field sets written as draft composite elements (local codes as internal bindings, no SNOMED CT, LOINC or RxNorm code invented); Market `node --test` 56 pass, 28 skipped (need a CCIS checkout); `artefacts/` byte-identical |
| 2026-12-10 | S7.02d | Market `e44bc8f`: `scripts/build-encyclopedia-index.js` and `encyclopedia/index.json` (11 entries, sha256), `--check` mode, CI step; a changed file and an invalid file both fail it (tests); Market `node --test` 58 pass, 28 skipped (need a CCIS checkout). CI not yet seen running on GitHub. S7.02 done |
| 2026-12-10 | S7.04a | Market `dccbbe9`: relation-set schema (requires, signals, memberOf, measuredBy, involves; coOccursWith and derived refused per D6; reviewed needs reviewer and evidence), synthetic fever example; Market `node --test` 62 pass, 28 skipped (need a CCIS checkout) |
| 2026-12-10 | S6.13 | VCC `dd7e2cb`: `src/connectome/slice.js` (shape, relations, codes, requirements, checksum; merge reports conflicts and leaves them out), selftest in `run-tests.js`; VCC selftests 17/17. Relation rules are restated from Market `relation-schema.js` and pinned by the selftest (no cross-repo import) |
| 2026-12-10 | S6.16 | Market `d132a07`: both VCF drafts (status proposed, no reviewer, no evidence) written as draft relation sets `core.fever-relations` and `dm.hba1c-relations` (signals plus measuredBy to the VCF form), source and VCF checksum in provenance; index builder now takes `relation-set` (13 entries); Market `node --test` 64 pass, 28 skipped. Gaps: trigger codes and the recency checks stay in VCF until S5.09 (the relation format has no place for them); the four elements are not written yet (3.3 will report them dangling) |
| 2026-12-10 | S7.04b | Market `117ac16`: `check-relations.js` (draft sets warn on a missing end, reviewed sets fail; cycles in requires, memberOf, involves and duplicate relations always fail; forms, rules and fhir paths are notes) and CI step; run on today's files: 0 errors, 6 warnings (the four elements not written yet). Market `node --test` 71 pass, 28 skipped. S7.04 split into a to d. An earlier push `733d01f` had one wrong test expectation, fixed in `117ac16` |
