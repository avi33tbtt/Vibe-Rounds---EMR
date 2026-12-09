# Tracker MAIN (task list: only work still to do)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08. Split into main and archive 2026-12-10.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

**Read order for a session:** `ARCHITECTURE.md` (small) -> this file -> only the repo files the row names. Do **not** read `TRACKER_ARCHIVE.md` unless asked.

**Archive rule:** finished rows live in `TRACKER_ARCHIVE.md`. Move rows there in one batch after about 5 rows turn `[x]` (or at a stage end), not every task. Until then, keep a finished row here, one line.

## Progress
| Stage | Done / total | File |
|---|---|---|
| S0 Baseline: prove what exists, decide what is open | 8 / 10 | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S1 Shared contracts and scaffold | 6 / 7 | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 6 / 6 | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 8 / 9 | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 6 / 8 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 5 / 9 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 7 / 16 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 2 / 11 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |

**Next row: S6.06b** [VCC]. S3.08c and S3.09c are `[~]`: waiting for `run tests` (browser check with files from the running EMR and the real import). S3.09 and S3.08 tick when their c rows pass. (S5.08 waits for `run tests`; S3.06b3 and S0.10 wait for your SNOMED CT release and licence.) Rows marked `[~]` below are built and wait for `run tests`.

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] Run tests and browser checks for T-100a/b, T-101, T-102 and T-072e (UI-CHECK). Done: T-102, T-072e, T-072. Waiting for [Owner] real OpenRouter key run: T-100a/b, T-101 (UI-CHECK AI settings 4, 12-28)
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
  - [x] **S3.08a** [Case] Shared matcher and slices copied, `slice-check.js`. Case `4170946` (copies from VCC `8e39935`); tests on the four S1.05 Bundles pass, fever says no matching profile
  - [x] **S3.08b** [Case] Route `POST /api/case-file/check`. Case `d977910`; server tests show the answer, the refusals and that no query writes and nothing from the file is audited
  - [~] **S3.08c** [Case] Screen: choose a file, see the suggestions, then optionally import it with the existing import (data-use confirmation unchanged, never batch `emr`) and open the analytic. Done when: browser check with a file downloaded from the EMR. Built: Case `a0a2080`: card "Check a case file" at the top of the Import tab (`case-file-ui.js`, `index.html`), posts to `/api/case-file/check`, shows each suiting profile (fit, template, found, not found, draft label) or no matching profile, plain-words refusals (not JSON, over 2 MB, many patients); "Import this file..." adds the file to the existing import list and focuses the data-use box (never ticked for the person; a reserved batch name `emr` is replaced); after a clean import "Open this patient as a case" puts it in the basket and opens the workspace (the analytic is then chosen in the workspace). Headless Chromium on the real server, 40/40 at 1200 px and 375 px: card, check, no-match, three refusals, hand-off, keyboard, no sideways scroll, no page error, no outside request. Used the S1.05 EMR Bundles, not a file downloaded from a running EMR; the import itself was not run in the browser (no PostgreSQL here), the finished-import event was sent by hand. Also fixed `test/permissions.test.js` (route from S3.08b had no entry). Case tests 1392 pass; 1 fail already in main: `vendor.test.js` says `security.js` changed since `vendor-pin.json` (S3.08b audit rule; needs `--accept-local` with your reason)
- [ ] **S3.09** [Cohort] The same for the cohort app's disease modules. One patient only shows which modules apply; cohort results need many patients. Split into a to c; tick when all are done
  - [x] **S3.09a** [Cohort] Shared matcher over slices for the installed disease modules, `slice-check.js`. Cohort `4c7ef0b` (copies from VCC `8a1ab71`, which adds `cohort-module-*` slices); selftest 5/5 on the four S1.05 Bundles; `ckd` has no slice (no CKD element in the encyclopedia), listed as `withoutSlice`
  - [x] **S3.09b** [Cohort] Route `POST /api/case-file/check` (`case-file-routes.js`). Cohort `2f862b6`; server test 4/4 on the real server: 401 when anonymous, answers, 4 refusals, no draft without `SLICES_DEMO`
  - [~] **S3.09c** [Cohort] Screen, as S3.08c, also taking several files at once into one batch. Done when: browser check with files downloaded from the EMR. Built: Cohort `6a7645c`: card "Check case files" at the top of the Import data tab (`case-file-ui.js`, `index.html`, static route in `server.js`): several files, one `/api/case-file/check` call each, a table of the disease modules that apply per file (fit, draft label), a summary across files, "not covered" note for `ckd`, plain-words per-file refusals; "Use these files in the import below" puts the files into the existing file input so they go into one batch, never ticks the data-use box (the server still refuses batch `emr`). Headless Chromium on the real server (no database, `SLICES_DEMO`), 34/34 at 1200 px and 375 px: card, 4 EMR Bundles + a bad file + a many-patient file, hand-off of 6 files, data-use box untouched, keyboard, no sideways scroll, no new page error, no outside request beyond the page's existing font stylesheet. Used the S1.05 EMR Bundles, not files downloaded from a running EMR; the real import was not run (no PostgreSQL). Cohort `npm test` selftests pass, `npm run test:slices` 11 pass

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
- [~] **S5.07** [EMR] E5.2 fill, extract, review, save with Provenance. Seven parts (the plan sizes it M), so split below; tick when a to g are done. Done when: fever to temperature works end to end and is not suggested twice (stage S5 exit gate)
  - [~] **S5.07e** [EMR] Fill screen (`public/forms.js`). Split into e1 to e3; tick when all are done. Screen checks as in S4.06b
    - [~] **S5.07e3** [EMR] "Check form" in `public/forms.js` and `index.html`: builds a completed `QuestionnaireResponse` from the typed answers, POSTs `/extract`, lists the extracted observations (concept, value, unit), keeps the answer in `extracted` for S5.07f; refusal, unavailable and nothing-to-extract are said in words with the form kept; nothing is stored. Built: `node --check` only. Waiting for the browser checks as in S4.06b (real VCF `--demo`): doctor 1200 px, nurse 375 px, a refusal, no sideways scroll, no outside request
  - [~] **S5.07f** [EMR] Review and save screen: the extracted Observations listed with value, unit and code, each kept or dropped by the doctor, one Save button for `/forms/save`. Screen checks as in S4.06b. Done when: only kept observations are saved, nothing is saved without a click, a refusal is shown with the form kept. The Save button is disabled while saving: `/forms/save` does not refuse the same form sent twice. Built: `public/forms.js`, `index.html` (a tick box per observation, none ticked at first; Save for doctor only, disabled while saving and until one is ticked; refusal and outage said in words, form kept). `node --check` only; browser checks not run
  - (2 finished sub-row(s) of S5.07 are in TRACKER_ARCHIVE.md)
- [~] **S5.08** [EMR] Case export as a FHIR Bundle: a parallel test channel to the VCF app (added 2026-12-10 at the owner's request). A doctor or nurse downloads one patient's case as a Bundle file and uploads it by hand in VCF's fill page (`ui/fill.html` already takes a Bundle `.json` file), so VCF's suggestions can be checked without the EMR in the loop. The file is the same Bundle the EMR sends to `/suggest` (`buildPatientBundle`), so both channels judge the same input. Three parts; tick when a to c are done. Synthetic data only: the file holds identified EMR records
  - [~] **S5.08b** [EMR] Button "Download case for VCF" in the chart (`public/forms.js`, doctor and nurse only), with a one-line note that the file holds identified synthetic records. Screen checks as in S4.06b. Done when: the file saves, its content equals the route's, other roles see no button. Built: button and note in the Forms block (`public/index.html`, `public/forms.js`), saves `/export` as `case-<id>.json`. Headless Chromium on the real `scripts/serve.js` and PostgreSQL 16, 24/24: doctor 1200 px and nurse 375 px see it, download a Bundle named `case-<id>.json` (Patient first) by click, status says saved, no sideways scroll, no page error or outside request; viewer and lab have no button. File content not compared byte for byte with the route (the route test covers that)
  - (9 finished sub-row(s) of S5.07 are in TRACKER_ARCHIVE.md)
  - (2 finished sub-row(s) of S5.08 are in TRACKER_ARCHIVE.md)
- [ ] **S5.09** [VCF] Read relationships from connectome slices instead of its own files (owner decision 2026-12-10; after S6.14 and S6.16). Split before building. Done when: the same suggestions as before for the four S1.05 Bundles, and draft links still labelled

## S6. Signals from VCC-FHIR
- [x] **S6.01** [VCC] T-020, T-022 LOINC subset and versioning. Built (VCC `3bb5d02`): T-020 was already in place (26 demo concepts, status `unverified`, not checked against a LOINC release); added `index.lookup(code)` giving `{system, version, entry}` and `src/terminology/pins.js` (`checkPins`: ok, version-changed, unknown-code, no-index; reports only). Selftests pass, 11/11 in VCC
- [x] **S6.03** [VCC] T-023 `is-a` terminology edges (`src/connectome/terminology-edges.js`). VCC `f041e11`; demo hierarchy unverified (S0.10)
- [x] **S6.04** [VCC] T-030, T-031, T-032 FHIR extraction, fixtures, concept map. a to c done
  - [x] **S6.04a** [VCC] T-030 FHIR R4 extraction (`src/fhir/extract.js`, `docs/FHIR-VERSIONS.md`). VCC `112fd82`
  - [x] **S6.04b** [VCC] T-031 seven synthetic Bundles in `fixtures/` and `src/fhir/fixtures-check.js`. VCC `da34292`
  - [x] **S6.04c** [VCC] T-032 `mappings/fhir-concept-map.json` (39 demo concepts) and `src/fhir/concept-map.js`. VCC `50452ee`; selftest passes (19/19 VCC selftests)
- [x] **S6.05** [VCC] T-044, T-045 Marketplace sync and diff. a to c done
  - [x] **S6.05a** [VCC] T-044 core: `src/marketplace/sync.js`, verified snapshots under `cache/`, fails closed. VCC `723cfac`
  - [x] **S6.05b** [VCC] T-044 sources: `syncFrom` (Pages, raw GitHub, `git pull`) and the `refresh.json` rules. VCC `034c8a5`
  - [x] **S6.05c** [VCC] T-045 `src/marketplace/diff.js`: per package added, removed, changed (version, status, checksum), counts, stable JSON. VCC `e2427a0`; selftest and 21/21 VCC selftests pass
- [ ] **S6.06** [VCC] T-050, T-051, T-053 builder, identity, graph queries. Split 2026-12-10 into a to c; tick when all are done
  - [x] **S6.06a** [VCC] T-050 `src/connectome/builder.js`: package nodes, concept nodes, structural and is-a edges into a draft `connectome/1`, stable order, `checksumOf`. VCC `292cbee`; selftest (mini Marketplace on disk, and the real clone: 123 nodes, 182 edges, no problems, twice identical) and 22/22 VCC selftests pass
  - [ ] **S6.06b** [VCC] T-051 identity: same concept through different codes or versions, `system|code` normalisation, report of concepts that do not resolve. Done when: selftest covers a duplicate and an unresolved case
  - [ ] **S6.06c** [VCC] T-053 graph queries: neighbours, path between two concepts, packages that relate to a concept, concepts a package uses. Done when: selftests on the built DM2 and HTN connectome
- [ ] **S6.07** [VCC] T-055, T-056 review state and update script
- [ ] **S6.08** [VCC] T-054 publisher only. T-052 (editing and review of clinical edges in VCC) is dropped: relationships are written and reviewed only in the Marketplace (owner decision 2026-12-10)
- [ ] **S6.09** [VCC] T-060, T-061 context resolver and signal engine
- [ ] **S6.10** [VCC] T-062, T-063, T-064 demo rules, wording, safety tests
- [ ] **S6.11** [VCC] T-070 read-only API; integration EMR-2 signals contract
- [ ] **S6.12** [EMR] E6.1 signals panel
- [x] **S6.13** [VCC] Slice contract `connectome-slice/1`: validator, merge, draft fever example, `docs/SLICES.md`; relations in the Market format. VCC `dd7e2cb`
- [x] **S6.14** [VCC] Shared matcher `src/connectome/matcher.js`. VCC `c1679e9`; selftest on the seven fixtures passes (18/18 VCC selftests), draft hidden outside demo and labelled in demo.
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
- [x] **S7.04** [Market] Encyclopedia 3.1 to 3.4 relationships. The one place relationships are written and reviewed. Split into a to d (split 2026-12-10); tick when all are done
  - [x] **S7.04a** [Market] 3.1 relation schema (`scripts/relation-schema.js`, type `relation-set`). Market `dccbbe9`
  - [x] **S7.04b** [Market] 3.3 relation checks across sets (`scripts/check-relations.js`: dangling ends, cycles, duplicates; draft warns, reviewed fails), CI step. Market `117ac16`
  - [x] **S7.04c** [Market] 3.2 draft relations and the elements they name. Market `431dc69`; `check-relations.js --strict` 0 warnings, Market 74 pass
  - [x] **S7.04d** [Market] 3.4 graph queries (`scripts/graph-queries.js`). Market `c869a36`; test on the S7.04c relations passes, Market 79 pass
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
| 2026-12-10 | S6.06a | VCC `292cbee`: S6.06 split into a to c. `src/connectome/builder.js` (`buildConnectome(mp, {marketplaceCommit})` gives `{connectome, checksum, stats, problems}`; package nodes (T-042), concept nodes, structural edges (T-043), SNOMED is-a edges (T-023); sorted, no timestamps; returned only if the whole thing validates). Decision V-025: the connectome stays `draft` with checksum null as the schema says, and `checksumOf` (sha256 of the sorted-key JSON with checksum null) gives the value the publisher T-054 will write and re-check. Concepts named by the Marketplace but absent from the demo indexes (ICD-10, RxNorm, other codes) are kept as nodes, version `unversioned`, status `unverified`. Selftest: mini Marketplace on disk always runs; real clone (found beside the repo or by `VCC_MARKETPLACE_DIR`): 123 nodes, 182 edges, 0 problems, same bytes twice. VCC 22/22. T-050 ticked in VCC PLAN. Not done: identity resolution (S6.06b) so two codes for one concept are still two nodes |
| 2026-12-10 | S6.05c | VCC `e2427a0`: `src/marketplace/diff.js` (`diff(before, after)`, `diffSnapshots(dirA, dirB)` through the reader, `toJson`): packages are CCIS artefacts (`type:id`, one entry per version) and FHIR catalogue items (case pathways and analytics, cohort modules and analytics; checksum is the item's own file or, with no file, the hash of its catalogue entry); output lists added, removed, changed (version, status, checksum per version) and counts the unchanged. A version bump is paired only when each side has one version; otherwise a dropped and an added version are listed separately. Selftest: none, add, remove, version, status, checksum, FHIR items, same bytes twice, two real snapshots from `sync`; VCC 21/21; the real Marketplace snapshot against itself: 0 changes, 64 unchanged. T-045 ticked in VCC PLAN. S6.05 ticked. Not done: `scripts/update-connectome.js` that calls sync and diff is S6.07 (T-056) |
| 2026-12-10 | S6.05b | VCC `034c8a5`: `sync.js` gains `syncFrom(sources)` (default: Pages address, then raw GitHub; a source is skipped only when not reachable: fetch-failed, http-error, missing; a checksum or format problem stops everything), `pull: true` on a local source (`git pull --ff-only`, failure counts as not reachable), and `checkRefresh`: a file listed in `refresh.json` must be at its `to` checksum, and an artefact that changed since the current snapshot must be listed with the matching `from` and `to` (else `unlisted-change`). T-044 ticked in VCC PLAN. Selftest (refresh accept and refuse, 404 Pages falls back to raw, tampered copy does not fall back, failed pull, real `git pull`) passes; VCC 20/20. Real checks: the Marketplace clone syncs (9 FHIR files, 28 artefacts) and a second run is up to date; the live default sources worked on the second source (Pages gave nothing, so Pages does not look live yet). Not judged: etag or commit in the state file (the state records source and time only) |
| 2026-12-10 | S6.05a | VCC `723cfac`: S6.05 split into a to c. `src/marketplace/sync.js` (`sync(source, {cacheDir})` on top of `loadMarketplace`, so a local clone or an HTTP source both work; snapshot built in a temp folder then renamed; state file replaced after; same fingerprint writes nothing; any mismatch throws and the old snapshot stays; old snapshots never deleted; damaged state file refused), `cache/` in `.gitignore`. `catalog.json` and `refresh.json` are stored re-serialised, not byte for byte. Selftest passes, VCC 20/20. Not done: HTTP fallback order, `git pull`, refresh rule (S6.05b) |
| 2026-12-10 | S6.04c | VCC `50452ee`: `mappings/fhir-concept-map.json` (one entry for each of the 26 LOINC and 13 SNOMED demo concepts: role, carrier element, value kind, UCUM unit, panel components; three grouping concepts have no carrier; status `unverified`, value set links from memory) and `src/fhir/concept-map.js` (`check` against the two demo indexes: unknown code, role, unit, version, carrier, component, missing concept; `carriers` lookup). Selftest: real map valid, 13 broken copies each caught, and the map agrees with what `extract.js` reads from the seven Bundles. VCC selftests 19/19. S6.04 ticked. Gaps found (listed in the selftest): body temperature `8310-5` (used by the fever fixture) is not in the LOINC demo subset, and there is no RxNorm demo subset for the three medicines in the fixtures; both need a decision before S6.09 |
| 2026-12-10 | S3.09c | Cohort `6a7645c`: `case-file-ui.js` card in the Import data tab (several files, one check call each, per-file table, summary, hand-off to the existing import input so all files go into one batch; data-use box never ticked for the person), `case-file-ui.test.js`; browser 34/34 at 1200 and 375 px on S1.05 Bundles; real import not run in the browser. `npm test` pass, `test:slices` 11 pass |
| 2026-12-10 | S3.09b | Cohort `2f862b6`: `case-file-routes.js` (`POST /api/case-file/check` returns `checkModules`; signed in through the existing gate, one Bundle, its own 2 MB body limit mounted before the 10 GB parser, fixed-text refusals NOT_A_BUNDLE, MANY_PATIENTS, BAD_JSON, TOO_LARGE 413, no database use), audit rule `case.file_check` (action only; `security.js` selftest asserts no capture), `case-file-routes.test.js` spawns the real server with no database: 401, answer, 4 refusals, no draft without `SLICES_DEMO`. `npm test` selftests pass. Audit content (that a planted name is not recorded) not checked against a database here. Several files at once is S3.09c (one call per file) |
| 2026-12-10 | S3.09a | Cohort `4c7ef0b`: `slice-check.js` (`checkModules(bundle, {demo})`: which installed disease modules suit, fit, matched, missing, draft; `withoutSlice` lists installed modules with no slice, today `ckd`), `connectome/` byte copies of the VCC matcher, slice code, extractor and 4 slices with `PROVENANCE.json` (sha256 checked by a test), 4 Bundles in `fixtures/emr-bundles/`, `npm run test:slices` 5 pass; `disease-module.js` selftest still 159. VCC `8a1ab71`: three `cohort-module-*` slices (same elements as the Case profiles, ids `cohort.module.<key>`, package type `disease-module`) and a matcher selftest section; VCC selftests 18/18. Gap to decide: a CKD element and code in the Marketplace so `ckd` can match. Case copy done in S3.08a; route is S3.09b |
| 2026-12-10 | S3.08c | Case `a0a2080`: "Check a case file" card in the Import tab (`case-file-ui.js`; `import-ui.js` exposes `ImportUI.addFiles` and sends `import-done` after a clean import); `test/case-file-ui.test.js`; `permissions.test.js` entry for the S3.08b route. Browser 40/40 (1200 and 375 px) on S1.05 Bundles; real import not run in browser. Case `node --test` 1392 pass, 1 fail already in main (`vendor.test.js`, `security.js` vs pin) |
| 2026-12-10 | S3.08b | Case `d977910`: `case-file-routes.js` (`POST /api/case-file/check`: signed in through the existing gate, one Bundle, its own 2 MB body limit mounted before the import-sized parser, fixed-text refusals NOT_A_BUNDLE, MANY_PATIENTS, BAD_JSON, TOO_LARGE 413, no database use), audit rule `case.file_check` (action only), `test/case-file-routes.test.js` on the real server: answer, 401, 4 refusals, no write query, a name planted in the file not in the audit. Related Case tests 27 pass. Draft slices answer only with `SLICES_DEMO=true`; without it every file says no matching profile. Cohort copy S3.09b |
| 2026-12-10 | S3.08a | Case `4170946`: `slice-check.js` (`checkCase(bundle, {demo})`: profiles that suit with the template each runs, matched and missing, next elements; pure, nothing stored), `connectome/` byte copies of the VCC matcher, slice code, extractor and 4 slices with `PROVENANCE.json` (sha256 checked by a test), 4 Bundles in `test/fixtures/emr-bundles/`; Case slice-check, profile and vendor tests 16 pass 1 skipped. VCC `8e39935`: added shared `matchSpecs` (an analytics-spec `requires` elements: complete, partial, none) and 3 profile slices; VCC selftests 18/18. Modelling choice to confirm: a Case profile is an `analytics-spec` node that requires its elements, so it suits when the data is there (the relation format cannot signal to an analytics-spec). Cohort copy is S3.09a. Draft only, so nothing shows unless demo is on |
| 2026-12-10 | S6.14 | VCC `c1679e9`: `src/connectome/matcher.js` (`match(merged, items, {demo})`: suggested, not-enough-data with what is missing, or no-match; by code, no clock, nothing from the patient kept), two fixture slices (`fever-profile`, `dm2-htn`, from the S7.04c relations), docs in `docs/SLICES.md`; selftest on the seven S1.05-style Bundles: nothing shown outside demo, fever gives not-enough-data (1 of 2 temperatures), dm2 missing HbA1c gives suggestions plus a missing HbA1c; VCC selftests 18/18. Not judged: recency (90 days), crosswalk codes |
| 2026-12-10 | S7.04d | Market `c869a36`: `scripts/graph-queries.js` (`fromElement`, `fromDisease`, `fromAvailable`; id and code only, no LLM; draft relations left out unless `includeDraft`, every line carries its reviewStatus); 5 tests on the S7.04c relations; Market `node --test` 79 pass, 28 skipped. S7.04 ticked (a to d done). Not done: matching by crosswalk codes (anchor codes only), `requires` as not-enough-data (that is S6.14) |
| 2026-12-10 | S7.04c | Market `431dc69`: 7 draft elements (the four S6.16 points at, plus `htn.hypertension`, `core.blood-pressure`, `core.body-mass-index`) and relation set `core.metabolic-risk-relations` (5 draft signals, none reviewed, codes `demo-1` and unchecked, S0.10). `check-relations.js --strict`: 0 errors, 0 warnings, 2 notes (forms held in VCF). Index 21 entries; Market `node --test` 74 pass, 28 skipped. Two count tests widened (11 migrated elements, 13 index entries) |
| 2026-12-10 | S6.13 | VCC `dd7e2cb`: `src/connectome/slice.js` (shape, relations, codes, requirements, checksum; merge reports conflicts and leaves them out), selftest in `run-tests.js`; VCC selftests 17/17. Relation rules are restated from Market `relation-schema.js` and pinned by the selftest (no cross-repo import) |
| 2026-12-10 | S6.16 | Market `d132a07`: both VCF drafts (status proposed, no reviewer, no evidence) written as draft relation sets `core.fever-relations` and `dm.hba1c-relations` (signals plus measuredBy to the VCF form), source and VCF checksum in provenance; index builder now takes `relation-set` (13 entries); Market `node --test` 64 pass, 28 skipped. Gaps: trigger codes and the recency checks stay in VCF until S5.09 (the relation format has no place for them); the four elements are not written yet (3.3 will report them dangling) |
| 2026-12-10 | S7.04b | Market `117ac16`: `check-relations.js` (draft sets warn on a missing end, reviewed sets fail; cycles in requires, memberOf, involves and duplicate relations always fail; forms, rules and fhir paths are notes) and CI step; run on today's files: 0 errors, 6 warnings (the four elements not written yet). Market `node --test` 71 pass, 28 skipped. S7.04 split into a to d. An earlier push `733d01f` had one wrong test expectation, fixed in `117ac16` |
| 2026-12-10 | run tests | EMR 375 pass, 0 fail, 10 skipped on PostgreSQL 16 (`TZ=UTC`); with `EMR_VCF_DIR` the real-VCF tests 21/21; VCF selftests 36/36, browser checks 20/20 (five pages, 1280 and 390, light and dark) and fill page; Case smoke 72/72 and `node --test` 1432 pass, 0 fail, 1 skipped with `TEST_DATABASE_URL` and `EMR_REPO_DIR` set. Ticked and archived S0.04, S5.04, S5.05, S5.06, S5.07a, S5.07g, S5.08a, S5.08c. Browser checks for the EMR screens (S4.07i2b, i2c, i3, S5.07e3, f, S5.08b) not run |
