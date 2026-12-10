# Tracker MAIN (task list: only work still to do)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08. Split into main and archive 2026-12-10.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

**Read order for a session:** `ARCHITECTURE.md` (small) -> this file -> only the repo files the row names. Do **not** read `TRACKER_ARCHIVE.md` unless asked.

**Archive rule:** finished rows live in `TRACKER_ARCHIVE.md`. Move rows there in one batch after about 5 rows turn `[x]` (or at a stage end), not every task. Until then, keep a finished row here, one line.

## Progress
| Stage | Done / total | File |
|---|---|---|
| 2026-12-10 | S5.09d4b4 | VCF `a4ffbe6`: no fallback to VCF's own relationships (a, b, c done in one session); `npm test` 36 of 36; EMR real-VCF contract 5 pass, 7 skipped (no PostgreSQL) |
| 2026-12-10 | S5.09c1 | VCC `98385f1`: `src/connectome/when.js` and `slice.js` accept `when` on signals relations (grammar pinned to Market by selftest); VCC selftests 42 of 42. S5.09c split into c1 to c3 (evaluator, then matcher) |
| 2026-12-10 | S5.09a, S5.09b, S7.01 | Owner chose option 1 (D-10). Market `e40db76`: optional `when` on signals relations, VCF conditions moved into the two draft sets, 3 tests; CI runs the coding coverage report; Market `node --test` 88 pass. S7.01 ticked. New row S7.13 (pathway SNOMED codes); htn check added to S10.01 |
| 2026-12-10 | S7.03a | Market `2371acf`: Encyclopedia 2.1 terminology reference records (4, draft, no content, no release claimed); validator and tests; index 25 entries; Market `node --test` 85 pass. S7.03 split into a to e |
| 2026-12-10 | S7.01 | Market: `scripts/coding-coverage.js` and `test/coding-coverage.test.js` (4). `fhir/`: 9 packages, 0 violations (cohort dm2 and htn hold SNOMED, ICD-10 as crosswalk, LOINC, RxNorm; 3 pathways match by words only; 3 case profiles LOINC only). Market `node --test` 83 pass, 28 skipped. Market `721a599` |
| S0 Baseline: prove what exists, decide what is open | 8 / 10 | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S1 Shared contracts and scaffold | 6 / 7 | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 6 / 6 | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 9 / 11 | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 7 / 8 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 5 / 9 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 20 / 20 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 4 / 12 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles | 0 / 2 | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem | 0 / 3 | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide | 0 / 1 | [stages/S11-user-guide.md](stages/S11-user-guide.md) |

**Next row: S4.07i2b/c and i3 are `[~]` (waiting for `run tests`); the next `[ ]` row is S7.03e [Market] (S5.09 is `[~]`, waiting for `run tests`).** S4.08 is done (a to c). Finished rows were moved to the archive in one batch on 2026-12-10 (owner request); main keeps only rows still to do or waiting for tests. S3.08c and S3.09c are `[~]`: waiting for `run tests` (browser check with files from the running EMR and the real import). S3.09 and S3.08 tick when their c rows pass. (S5.08 waits for `run tests`; S0.10 waits for your SNOMED CT release and licence.) Rows marked `[~]` below are built and wait for `run tests`.

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] Run tests and browser checks for T-100a/b, T-101, T-102 and T-072e (UI-CHECK). Done: T-102, T-072e, T-072. Waiting for [Owner] real OpenRouter key run: T-100a/b, T-101 (UI-CHECK AI settings 4, 12-28)
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts

## S1. Shared contracts and scaffold

## S2. EMR core and terminology

## S3. Feed to the two analytics apps
- [ ] **S3.08** [Case] Check a case file: upload the EMR's downloaded Bundle and see which analytics suit it (added 2026-12-10 at the owner's request; for apps not connected to the EMR). Relationships come from the connectome slices of installed modules (S6.13, S6.14), by code, no LLM; the check stores nothing from the file. Split into a to c; tick when all are done
  - [~] **S3.08c** [Case] Screen: choose a file, see the suggestions, then optionally import it with the existing import (data-use confirmation unchanged, never batch `emr`) and open the analytic. Done when: browser check with a file downloaded from the EMR. Built: Case `a0a2080`: card "Check a case file" at the top of the Import tab (`case-file-ui.js`, `index.html`), posts to `/api/case-file/check`, shows each suiting profile (fit, template, found, not found, draft label) or no matching profile, plain-words refusals (not JSON, over 2 MB, many patients); "Import this file..." adds the file to the existing import list and focuses the data-use box (never ticked for the person; a reserved batch name `emr` is replaced); after a clean import "Open this patient as a case" puts it in the basket and opens the workspace (the analytic is then chosen in the workspace). Headless Chromium on the real server, 40/40 at 1200 px and 375 px: card, check, no-match, three refusals, hand-off, keyboard, no sideways scroll, no page error, no outside request. Used the S1.05 EMR Bundles, not a file downloaded from a running EMR; the import itself was not run in the browser (no PostgreSQL here), the finished-import event was sent by hand. Also fixed `test/permissions.test.js` (route from S3.08b had no entry). Case tests 1392 pass; 1 fail already in main: `vendor.test.js` says `security.js` changed since `vendor-pin.json` (S3.08b audit rule; needs `--accept-local` with your reason)
  - (2 finished sub-row(s) of S3.08 are in TRACKER_ARCHIVE.md)
- [ ] **S3.09** [Cohort] The same for the cohort app's disease modules. One patient only shows which modules apply; cohort results need many patients. Split into a to c; tick when all are done
  - [~] **S3.09c** [Cohort] Screen, as S3.08c, also taking several files at once into one batch. Done when: browser check with files downloaded from the EMR. Built: Cohort `6a7645c`: card "Check case files" at the top of the Import data tab (`case-file-ui.js`, `index.html`, static route in `server.js`): several files, one `/api/case-file/check` call each, a table of the disease modules that apply per file (fit, draft label), a summary across files, "not covered" note for `ckd`, plain-words per-file refusals; "Use these files in the import below" puts the files into the existing file input so they go into one batch, never ticks the data-use box (the server still refuses batch `emr`). Headless Chromium on the real server (no database, `SLICES_DEMO`), 34/34 at 1200 px and 375 px: card, 4 EMR Bundles + a bad file + a many-patient file, hand-off of 6 files, data-use box untouched, keyboard, no sideways scroll, no new page error, no outside request beyond the page's existing font stylesheet. Used the S1.05 EMR Bundles, not files downloaded from a running EMR; the real import was not run (no PostgreSQL). Cohort `npm test` selftests pass, `npm run test:slices` 11 pass
  - (2 finished sub-row(s) of S3.09 are in TRACKER_ARCHIVE.md)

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
- [x] **S4.08** [EMR] Complaints section in the chart, placed before Problems (owner request 2026-12-10). A complaint is what the patient reports and must stay distinct from a diagnosis, in the chart, the Bundle and the analytics feed. Split into a to c; tick when all are done
  - [x] **S4.08a** [EMR] Complaint is an Observation (category `complaint`), never a Condition; store and API: `src/server/complaints.js`, `docs/DECISIONS_S4_08a.md`; full suite passes on PostgreSQL 16
  - [x] **S4.08b** [EMR] Complaints above Problems, add and correct: `public/complaints.js`; browser check 30/30 at 1200 and 375 px
  - [x] **S4.08c** [EMR] Complaints in the case Bundle and the de-identified feed. Result: the Bundle (`buildPatientBundle`, so export and `/suggest`) already carried complaints as Observations; the feed kept the category but dropped the onset (`effectivePeriod`), so an onset complaint showed the time it was recorded. Fixed in `src/feed/deidentify.js` (onset becomes the one feed date). Tests: `test/complaints-bundle-feed-db.test.js` (2, PostgreSQL 16: in the Bundle as an Observation not a Condition, entered in error left out, feed observation row with category `complaint` and onset date, nothing in the diagnosis table, planted free text absent, a real Condition does reach the diagnosis table) and a unit test in `test/deidentify.test.js`; fails without the fix. Full `npm test` 387 pass, 0 fail, 11 skipped (with `TZ=UTC`)

## S5. Forms from VCF
- [!] **S5.02** [Owner] Review the three demo relationships and forms (named reviewer, evidence). Prepared 2026-12-09: `docs/REVIEW_S5_02.md`. Blocked on your answers. Found: only two relationship drafts exist (fever, DM2); HTN to Blood pressure has none Since S5.09 (2026-12-10) VCF serves these links from slices, so review them in the Marketplace relation sets (`core.fever-relations`, `dm.hba1c-relations`), not in VCF's old files
- [!] **S5.03** [VCF] T-111 tag and first released package; integration EMR-4. Blocked on S5.02: `releasePackage` refuses proposed or draft relationships and a form needs a named reviewer, and nothing here may be marked reviewed on the owner's behalf. D-11 (2026-12-10): VCF no longer releases relationships; rescope this row to forms only in S5.09d4b5 Rescoped 2026-12-10 (S5.09d4b5): forms only, since VCF packages and exports hold no relationships.
- [~] **S5.07** [EMR] E5.2 fill, extract, review, save with Provenance. Seven parts (the plan sizes it M), so split below; tick when a to g are done. Done when: fever to temperature works end to end and is not suggested twice (stage S5 exit gate)
  - [~] **S5.07e** [EMR] Fill screen (`public/forms.js`). Split into e1 to e3; tick when all are done. Screen checks as in S4.06b
    - [~] **S5.07e3** [EMR] "Check form" in `public/forms.js` and `index.html`: builds a completed `QuestionnaireResponse` from the typed answers, POSTs `/extract`, lists the extracted observations (concept, value, unit), keeps the answer in `extracted` for S5.07f; refusal, unavailable and nothing-to-extract are said in words with the form kept; nothing is stored. Built: `node --check` only. Waiting for the browser checks as in S4.06b (real VCF `--demo`): doctor 1200 px, nurse 375 px, a refusal, no sideways scroll, no outside request
  - [~] **S5.07f** [EMR] Review and save screen: the extracted Observations listed with value, unit and code, each kept or dropped by the doctor, one Save button for `/forms/save`. Screen checks as in S4.06b. Done when: only kept observations are saved, nothing is saved without a click, a refusal is shown with the form kept. The Save button is disabled while saving: `/forms/save` does not refuse the same form sent twice. Built: `public/forms.js`, `index.html` (a tick box per observation, none ticked at first; Save for doctor only, disabled while saving and until one is ticked; refusal and outage said in words, form kept). `node --check` only; browser checks not run
  - (11 finished sub-row(s) of S5.07 are in TRACKER_ARCHIVE.md)
- [~] **S5.08** [EMR] Case export as a FHIR Bundle: a parallel test channel to the VCF app (added 2026-12-10 at the owner's request). A doctor or nurse downloads one patient's case as a Bundle file and uploads it by hand in VCF's fill page (`ui/fill.html` already takes a Bundle `.json` file), so VCF's suggestions can be checked without the EMR in the loop. The file is the same Bundle the EMR sends to `/suggest` (`buildPatientBundle`), so both channels judge the same input. Three parts; tick when a to c are done. Synthetic data only: the file holds identified EMR records
  - [~] **S5.08b** [EMR] Button "Download case for VCF" in the chart (`public/forms.js`, doctor and nurse only), with a one-line note that the file holds identified synthetic records. Screen checks as in S4.06b. Done when: the file saves, its content equals the route's, other roles see no button. Built: button and note in the Forms block (`public/index.html`, `public/forms.js`), saves `/export` as `case-<id>.json`. Headless Chromium on the real `scripts/serve.js` and PostgreSQL 16, 24/24: doctor 1200 px and nurse 375 px see it, download a Bundle named `case-<id>.json` (Patient first) by click, status says saved, no sideways scroll, no page error or outside request; viewer and lab have no button. File content not compared byte for byte with the route (the route test covers that)
  - (2 finished sub-row(s) of S5.08 are in TRACKER_ARCHIVE.md)
- [~] **S5.09** [VCF] Read relationships from connectome slices instead of its own files (owner decision 2026-12-10; after S6.14 and S6.16, both done). Sized 2026-12-10: bigger than one task. VCF's two relationships carry what the slice relation format cannot hold: trigger codes (`anyOf`) and `when` conditions (`recency`, `form-completed`); the shared matcher (VCC `src/connectome/matcher.js`) judges neither. So split into a to d; tick when all are done. Done when: the same suggestions as before for the four S1.05 Bundles, and draft links still labelled
  - [x] **S5.09a** [Owner] Option 1 chosen 2026-12-10 (as recommended): the relation format and the slice carry `when`; recorded as D-10 in `MASTER_PLAN.md`
  - [~] **S5.09b** [Market] Built, Market `e40db76`: optional `when` on `signals` relations in `scripts/relation-schema.js` (closed grammar, leaves recency and form-completed, combinators all, any, not; limits depth 4, 20 parts), both VCF conditions copied unchanged into `core.fever-relations` and `dm.hba1c-relations` (still draft, no reviewer), trigger codes come from the elements' anchor codes (no new field), `test/relation-when.test.js` (3, planted faults); `check-relations.js`: 0 errors, 0 warnings; Market `node --test` 88 pass, 0 fail, 28 skipped. Edited the two draft 0.1.0 files in place (not released; a second version would load each relation twice). Not covered: VCF leaves present, absent, value, age (no VCF relationship uses them; a later row adds one when needed)
  - [x] **S5.09c** [VCC] Matcher judges the new fields (c1 to c3 done)
    - [x] **S5.09c1** [VCC] Slice validator accepts `when` on `signals` relations, VCC `98385f1`; full selftests 42 of 42
    - [x] **S5.09c2** [VCC] Evaluator `evaluateWhen(when, ctx)` in `src/connectome/when.js`, VCC `166becf`: selftest 40 evaluation cases (VCF's recency and form-completed tables and Kleene logic) pass; same answers as VCF's evaluator on 20000 random cases
    - [x] **S5.09c3** [VCC] Matcher judges `when` (`suppressed`, `gaps`), VCC `d9bc11c`: same suggested, suppressed and gap outcomes as VCF `suggest` on the four S1.05 Bundles over 200 dates each (800 of 800)
  - [x] **S5.09d** [VCF] Slice source. Split into d1 to d4; tick when all are done. Done when: the same suggestions as before for the four S1.05 Bundles, draft links labelled, VCF `npm test` passes
    - [x] **S5.09d1** [VCF] VCC `slice.js`, `when.js`, `matcher.js` copied into `vendor/vcc/` with provenance, VCF `f1cde5e`; `verify-vendor.js` checks them; `npm test` 36 of 36
    - [x] **S5.09d2** [VCF] Slice reader `src/slices/source.js` (installed list `installed.json`, form by concept code), VCF `a2cf756`: selftest passes (altered, unlisted, doubled and missing slices left out and said); `npm test` 37 of 37
    - [x] **S5.09d3** [VCF] Serve from slices (a and b done)
      - [x] **S5.09d3a** [VCF] `src/slices/suggest.js`: VCF's suggestion result from the slices through the matcher (active conditions only), VCF `9ece02b`: same as before on the four S1.05 Bundles over 200 dates each; draft labelled; `npm test` 38 of 38. Relationship ids are now the slice relation ids, and version 0.1.0 is given as 100
      - [x] **S5.09d3b** [VCF] `/suggest`, `/relationships` and CDS Hooks answer from `slices/` when it has `installed.json`, VCF `6fbb9bc`: `npm test` 38 of 38; EMR `vcf-real-contract.test.js` 12 of 12 against it (ids updated). Draft links now say `draft`, not `proposed`. VCF's own authored relationships are not served while slices are installed ([Owner] to decide if those screens stay)
    - [x] **S5.09d4** [VCF] Retire VCF's own relationship files. Split into a and b; tick when both are done
      - [x] **S5.09d4a** [VCF] The two demo files moved to `fixtures/relationships/` (tests only), VCF `2a209ff`: no run-time read of them; `npm test` 38 of 38
      - [x] **S5.09d4b** [VCF] Owner chose 2026-12-10 (D-11): remove VCF's writing and review of relationships. Split into b1 to b5; tick when all are done
        - [x] **S5.09d4b1** [VCF] Relationship mapper page and its check removed, VCF `d0b8c11`; `npm test` 37 of 37
        - [x] **S5.09d4b2** [VCF] AI page stops proposing and saving relationships; `POST /authoring/relationships` removed, VCF `66d52b5`: `npm test` 37 of 37, route gives 404
        - [x] **S5.09d4b3** [VCF] Review command removed, VCF `231cbe2`: `npm test` 36 of 36. Store promotion functions stay until b4 and b5 (still called by the old file source, release code and tests)
        - [x] **S5.09d4b4** [VCF] No fallback to VCF's own relationships, VCF `a4ffbe6`: `/suggest`, `/relationships`, `/health` and CDS Hooks read installed slices only; no install list gives empty answers and `/health` says `no-install-list`; server, CDS Hooks and UI selftests use temp slice folders; docs updated. `npm test` 36 of 36; nothing in `src/server` or `src/runtime/suggest.js` reads `relationships/`. EMR `vcf-real-contract.test.js` against it: 5 pass, 0 fail, 7 skipped (need PostgreSQL, so not run here: do them in `run tests`)
        - [x] **S5.09d4b5** [VCF] Take relationships out of release and export, then remove the unused store and queries; say what this changes for S5.02, S5.03 and S7.07. Sized 2026-12-10: bigger than one task (package, export, llm-gate and store all call each other). Split into a to e; tick when all are done. Done when: `npm test` passes and nothing in `src/release/` reads `relationships/`
          - [x] **S5.09d4b5a** [VCF] LLM gate test keeps the form half only (llm form needs a different named reviewer, blocks a package until released), VCF `6271060`: `npm test` 36 of 36
          - [x] **S5.09d4b5b** [VCF] Package release forms only; `relationships` out of `vcf/package/1` (schema, JSON schema, example), VCF `df42dd4`: a spec naming relationships is refused (`invalid-package`); no released packages existed, so none to migrate; `npm test` 36 of 36
          - [x] **S5.09d4b5c** [VCF] Export forms only (no `form-relationship` entries), VCF `df42dd4` (done in the same commit: the old export selftest released a package with a relationship)
          - [x] **S5.09d4b5d** [VCF] `store.js`, `queries.js` and the `relationships/` folder removed; `audit.js`, `roundtrip.js`, `run-tests.js` fixed; `schema.js` and `when.js` kept, VCF `b196271`: `npm test` 34 of 34
          - [x] **S5.09d4b5e** [VCF] Docs (`ARCHITECTURE.md` with file map, `KNOWN-LIMITS.md`, `DECISIONS.md`), VCF `cd4781d`: `npm test` 34 of 34. Effects: S5.02 review happens in the Marketplace relation sets; S5.03 releases forms only; S7.07 publishes forms only

## S6. Signals from VCC-FHIR

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [x] **S7.01** [Market] Integration EMR-1: coding coverage report for `fhir/`. Market `721a599`; 9 packages, 0 violations; CI now runs it (Market `e40db76`)
- [x] **S7.13** [Market] Case pathway SNOMED CT draft codes, Market `36f82f7`: dm2 44054006, htn 38341003 (dm2-htn both), status draft, unverified (S0.10); kept in `scripts/import-fhir.js` and `fhir/manifest.json` (`case.pathways[].appliesWhen.codes`), not in the copied template files (they stay byte for byte; a re-import would erase edits); `coding-coverage.js` reads them from the manifest: 9 packages, 0 violations, no `terms-only`; Market `node --test` 89 pass, 28 skipped. Case app reading these codes is not part of this row
- [ ] **S7.03** [Market] Encyclopedia 2.1 to 2.5 terminology and crosswalks. Five chunks, so split into a to e (the plan's chunk numbers); tick when all are done
  - [~] **S7.03a** [Market] 2.1 Terminology reference records. Built, Market `2371acf`: type `terminology-reference` (`scripts/terminology-schema.js`), four draft records (SNOMED CT, LOINC, RxNorm as anchors; ICD-10 crosswalk-only), no real release claimed (`release` null, S0.10), `license.redistributed` must be false so no content is held; index 25 entries; `test/terminology-schema.test.js` (2, planted faults). Market `node --test` 85 pass, 0 fail, 28 skipped. Licence notes are plain summaries written by Claude: owner to check
  - [x] **S7.03b** [Market] 2.2 Crosswalk records, Market `c29b87f`: draft ICD-10 crosswalks on `dm.type-2-diabetes` (E11 broader), `htn.hypertension` (I10 to I13, I15 narrower), `core.fever` (R50.9 related), source version "edition not verified (S0.10)", no reviewer; observation elements have none (ICD maps to conditions); no local codes exist for these elements, none invented (the Cohort module also lists I16: not added, not sure it is in WHO ICD-10); `test/crosswalks.test.js` (3); Market `node --test` 92 pass, 28 skipped; index rebuilt
  - [x] **S7.03c** [Market] 2.3 Inbound resolver, Market `bfa57ec`: `scripts/resolve-inbound.js` (`resolveCode`, `resolveCodes`, command line); SNOMED CT, LOINC, RxNorm anchors, then ICD-10 crosswalks; a dotted ICD-10 code is also tried without the dot (labelled `parent-code`), nothing else fuzzy; several elements are listed as `ambiguous`, never chosen; unmapped gives a reason (unknown-system, bad-code, no-match); draft labelled, `reviewedOnly` option; local codes are not supported (no local system registry exists); `test/resolve-inbound.test.js` (6); Market `node --test` 98 pass, 28 skipped
  - [x] **S7.03d** [Market] 2.4 Outbound resolver, Market `9c89c13`: `scripts/resolve-outbound.js` (`resolveElement`, command line): codes (primary and crosswalk, draft labelled, mapType and sourceVersion) and a FHIR definition (resource, code path, value path, coding from primary codes only, value type and unit), not a resource (D7); `systems` filter with `missing` listed; `reviewedOnly`; composite elements say why they have no FHIR form; ICD-10 is never in the coding (D3); `test/resolve-outbound.test.js` (7, with a round trip through S7.03c); Market `node --test` 105 pass, 28 skipped
  - [ ] **S7.03e** [Market] 2.5 Mapping coverage report (mapped and unmapped, by element and system)
- [ ] **S7.05** [Market] Encyclopedia 4.1 to 4.6 artifact types and packaging
- [ ] **S7.06** [Market] Encyclopedia 5.1 to 5.3 projections
- [ ] **S7.07** [Market] Publish VCF and VCC releases under `fhir/`, not `ccis-market/1` (see VCF `docs/ARTEFACT-PROPOSAL.md`) Since S5.09d4b5 VCF publishes forms only; its relations come from the Market slices (S5.09b).
- [ ] **S7.08** [Market] Encyclopedia 6.1 to 6.5 suggestion engine. First decide how it differs from VCF and VCC, so there are not three suggestion engines
- [ ] **S7.09** [Market] Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side)
- [ ] **S7.10** [Market] Encyclopedia 8.1 to 8.4 slice, end to end, clinical review, gaps
- [ ] **S7.11** [Market] Fever pathway and 6 hourly fever chart as draft packages that declare their data needs; publish a slice beside each package. Done when: checksums verify
- [ ] **S7.12** [Market] Install list (owner 2026-12-10): a machine-readable list of what the Case and Cohort apps can install (id, kind, version, status, checksum, slice path, which app it fits, data needs), built from the manifest and checked in CI, so the apps do not parse folders. Done when: the install screens S3.10 and S3.11 can list from it alone, and CI fails on a missing slice or checksum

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

## S9. EMR ease of use and FHIR profiles
- [ ] **S9.01** [Owner] Describe the EMR ease-of-use changes and the FHIR profiles wanted (after S0 to S8 are complete). Claude then splits the work into rows here. Done when: the owner's description is written down as rows
- [ ] **S9.02** [EMR] Modify the EMR for ease of use and FHIR profiles, as described in S9.01. Split before building. Done when: set per sub-row when S9.01 is answered

## S10. Real terminology across the whole ecosystem
- [ ] **S10.01** [All] Inventory every place each repo uses demo or draft codes, and how each could load real SNOMED CT, LOINC and RxNorm files (the Cohort app already can add SNOMED files). Propose one shared way. Also check the Cohort `htn` module, which has only one SNOMED code beside six ICD-10 codes (S7.01 report). Done when: the list and proposal are agreed by the owner
- [ ] **S10.02** [All] Load real terminology files from the owner's own licensed copies in every app (EMR, VCF, VCC, Case, Cohort, Market), easily, with the release and version shown. Licensed files are never committed. Split before building. Done when: each app loads a release and shows its version
- [ ] **S10.03** [All] Real terminology takes over: once loaded, demo and draft codes are not used; a missing code is reported, never filled from the demo set. Split before building. Done when: end-to-end test: with a release loaded no app reads a demo code

## S11. User guide
- [ ] **S11.01** [All] User guide: first, everything critically important (prototype, synthetic data only, not for clinical use, draft and unreviewed content, licences, security, known limits); then how to set up the whole stack, load real terminology, and use each app. Split before building. Done when: the owner follows it on a clean machine and it works

**Order:** S9, then S10, then S11, all after S0 to S8. `do next` does not start them earlier.

## Later, not scheduled
- Draft codes (owner 2026-12-10): all codes today are draft placeholders; Claude may add draft codes where a row needs them (S3.06b3 vaccine codes; body temperature and the three fixture medicines before S6.09), marked unverified, never verified. Replacing them with real terminology is S10.
- VCF and VCC reading the feed tables directly (integration VCF EMR-3, VCC EMR-4). Needs an owner decision.
- EMR E7.2 CCIS FHIR Mode mapping.
- Case app IR10b, IR10c.
- CCIS Studio building analytics and publishing them, with their relations, to the Marketplace is the CCIS side; S7.04 and S7.12 only receive and check what arrives.
- The `CCIS_TASK_TRACKER.md` files belong to the CCIS side and are not part of this programme.


## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-10 | S7.03d | Market `9c89c13`: outbound resolver (element to codes and FHIR definition); `node --test` 105 pass |
| 2026-12-10 | S7.03c | Market `bfa57ec`: inbound resolver (code from any system to an element); `node --test` 98 pass |
| 2026-12-10 | S7.03b | Market `c29b87f`: draft ICD-10 crosswalks on three condition elements; `node --test` 92 pass |
| 2026-12-10 | S7.13 | Market `36f82f7`: draft SNOMED CT code for each Case pathway (manifest and importer); coverage 0 violations, no terms-only; `node --test` 89 pass |
