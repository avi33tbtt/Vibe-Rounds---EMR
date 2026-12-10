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
| S3 Feed to the two analytics apps | 9 / 11 | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 6 / 8 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 5 / 9 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 20 / 20 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 2 / 12 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles | 0 / 2 | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem | 0 / 3 | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide | 0 / 1 | [stages/S11-user-guide.md](stages/S11-user-guide.md) |

**Next row: S3.10c2c** [Case] (S3.10a, b and c1 done; c2a and c2b are `[~]`). Finished rows were moved to the archive in one batch on 2026-12-10 (owner request); main keeps only rows still to do or waiting for tests. S3.08c and S3.09c are `[~]`: waiting for `run tests` (browser check with files from the running EMR and the real import). S3.09 and S3.08 tick when their c rows pass. (S5.08 waits for `run tests`; S0.10 waits for your SNOMED CT release and licence.) Rows marked `[~]` below are built and wait for `run tests`.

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
- [ ] **S3.10** [Case] Install from the Marketplace (owner 2026-12-10): an admin lists the case pathways, profiles and analytics the Marketplace offers, installs one, switches it off or removes it. The install is checksum-verified with a copy of VCC's verified read (`sync.js`, with provenance), shows draft or reviewed, brings the item's slice (S7.11), pins the version and records who and when. Nothing installs by itself: an Update (S6.05) only reports newer versions. Split 2026-12-10 into a to c; tick when all are done. Done when: browser check; a tampered file is refused and the installed list does not change
  - [ ] **S3.10c** [Case] Screen and use. Split 2026-12-10 into c1 and c2; tick when both are done
    - [ ] **S3.10c2** [Case] An installed pathway or profile is used by the app only while it is on. Split 2026-12-10 into a to c (it touches the template loader, the profile loader and the report summary); tick when all are done
      - [~] **S3.10c2a** [Case] Pathways: an installed pathway that is on is used as a template (`market-active.js`, `loadTemplates` hook); off, removed, altered copy, invalid or draft: not used and said. Case `f8677f3`; 8 server and unit tests pass (including the real server, `GET /api/templates` through install, off, on, remove); a deliberate break made 3 fail. Built, waiting for the browser check in c2c
      - [~] **S3.10c2b** [Case] Profiles: an installed profile that is on is used where the app reads profiles (`disease-profile.js` `loadProfiles`, read by `case-summary.js`); off, removed, altered copy, invalid or unknown template: not used and said. Case `9ff9914`; 9 tests pass (unit, report summary, real server through install, off, on, altered copy, remove); a deliberate break made 7 fail. Built, waiting for the browser check in c2c. `slice-check.js` not changed (needs a slice, S7.11)
      - [ ] **S3.10c2c** [Case] Browser check at 1200 px and 375 px: install, switch off and on, remove a pathway in the card and see it appear and disappear in the template list of the Case workspace
    - (1 finished sub-row(s) of S3.10c are in TRACKER_ARCHIVE.md)
  - (2 finished sub-row(s) of S3.10 are in TRACKER_ARCHIVE.md)
- [ ] **S3.11** [Cohort] The same for disease modules and cohort analytics (owner 2026-12-10). A module with no slice (today `ckd`) installs but says it cannot be matched to a case file. Split as S3.10. Done when: browser check; a tampered file is refused and the installed list does not change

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
  - (11 finished sub-row(s) of S5.07 are in TRACKER_ARCHIVE.md)
- [~] **S5.08** [EMR] Case export as a FHIR Bundle: a parallel test channel to the VCF app (added 2026-12-10 at the owner's request). A doctor or nurse downloads one patient's case as a Bundle file and uploads it by hand in VCF's fill page (`ui/fill.html` already takes a Bundle `.json` file), so VCF's suggestions can be checked without the EMR in the loop. The file is the same Bundle the EMR sends to `/suggest` (`buildPatientBundle`), so both channels judge the same input. Three parts; tick when a to c are done. Synthetic data only: the file holds identified EMR records
  - [~] **S5.08b** [EMR] Button "Download case for VCF" in the chart (`public/forms.js`, doctor and nurse only), with a one-line note that the file holds identified synthetic records. Screen checks as in S4.06b. Done when: the file saves, its content equals the route's, other roles see no button. Built: button and note in the Forms block (`public/index.html`, `public/forms.js`), saves `/export` as `case-<id>.json`. Headless Chromium on the real `scripts/serve.js` and PostgreSQL 16, 24/24: doctor 1200 px and nurse 375 px see it, download a Bundle named `case-<id>.json` (Patient first) by click, status says saved, no sideways scroll, no page error or outside request; viewer and lab have no button. File content not compared byte for byte with the route (the route test covers that)
  - (2 finished sub-row(s) of S5.08 are in TRACKER_ARCHIVE.md)
- [ ] **S5.09** [VCF] Read relationships from connectome slices instead of its own files (owner decision 2026-12-10; after S6.14 and S6.16). Split before building. Done when: the same suggestions as before for the four S1.05 Bundles, and draft links still labelled

## S6. Signals from VCC-FHIR

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [ ] **S7.01** [Market] Integration EMR-1: coding coverage report for `fhir/`
- [ ] **S7.03** [Market] Encyclopedia 2.1 to 2.5 terminology and crosswalks
- [ ] **S7.05** [Market] Encyclopedia 4.1 to 4.6 artifact types and packaging
- [ ] **S7.06** [Market] Encyclopedia 5.1 to 5.3 projections
- [ ] **S7.07** [Market] Publish VCF and VCC releases under `fhir/`, not `ccis-market/1` (see VCF `docs/ARTEFACT-PROPOSAL.md`)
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
- [ ] **S10.01** [All] Inventory every place each repo uses demo or draft codes, and how each could load real SNOMED CT, LOINC and RxNorm files (the Cohort app already can add SNOMED files). Propose one shared way. Done when: the list and proposal are agreed by the owner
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
| 2026-12-10 | S3.10c2b | Case `9ff9914`: `disease-profile.js` `setActive` hook (wired in server.js) and `loadProfilesChecked()` -> `{ profiles, errors }` (`loadProfiles()` unchanged for callers; a bad built-in file still throws, a bad installed one never does); `case-summary.js` no longer caches profiles, so a switch takes effect at once; left-out installed profiles are said in `GET /api/templates` `errors` as `marketplace:<key>`. Choices, owner may correct: an installed profile with a built-in key REPLACES it only while on; a profile whose template already has another profile is left out (one profile per template); its template must be a built-in or an installed pathway that is on (turn the pathway off and its profile drops out, said); a profile has no `status` field to check (the validator refuses extra fields, CD-8), so draft status of a profile is shown by the card only. Tests 9 (`test/market-profiles.test.js`); with market, template, permissions, vendor, slice-check, case-file, disease-profile and case-summary suites 164 pass, 0 fail, 1 skipped. No browser check yet (c2c). Full Case suite not run |
| 2026-12-10 | S3.10c2a | Case `f8677f3`: S3.10c2 split into a to c. `market-install.js` `activeItems` (only items that are on; a copy missing, altered or not JSON is a problem and never used), `market-active.js` (`paths`, `active`), `template-routes.js` `setActive` hook read by `loadTemplates` for the default folder only (so every caller, including `llm-routes.js`, sees installed pathways; tests that pass their own folder do not). Choices, owner may correct: an installed pathway with a built-in key REPLACES that built-in only while it is on (off or removed: the built-in is back; today the three Marketplace pathways are byte-identical to the built-in files, so switching them changes nothing visible); an installed pathway must pass the same checks as a file (known analytics, `starter` or `reviewed`, 20 KB), else it is reported in the list's `errors` as `marketplace:<key>` and left out. The hook is module-wide, so several `createApp` calls in one process share the last one (tests only). Tests 8 (`test/market-active.test.js`), with market, template, permissions and vendor suites 143 pass, 0 fail, 1 skipped. No browser check yet (c2c). Archive batch done first at the owner's request (30 rows and 51 log lines moved; main 70 KB to 24 KB) |
| 2026-12-10 | S3.10c1 | Case `be67969`: S3.10c split into c1 (screen) and c2 (the app uses an installed item only while it is on). `market-ui.js` card in the Import tab, lazy-loaded when opened; Remove asks in the page (no dialog); a non-admin gets a plain sentence; a tampered copy shows the fixed refusal and the installed items still listed, with no Install button. Choice, owner may correct: the card is in the Import tab (not Connect). Browser 34/34 at 1200 and 375 px (`test/browser/market-ui.check.py`, own launcher `market-ui-server.js` with a temp Marketplace). Owner asked for `--accept-local security.js --reason "to be sorted later"`: recorded in `vendor-pin.json` (I kept the earlier S0.04b2g reason in the same text, since the command replaces it); `vendor.test.js` passes again. Not done: c2. Full Case suite not run |
| 2026-12-10 | S3.10b | Case `f814519`: `market-routes.js`, admin only through a new permission `market:admin` in `ROUTE_PERMISSIONS` (admin has `*`; reviewer gets 403). Routes: `GET /api/market/items`, `POST /api/market/sync|install|on|off|remove`. Choices, owner may correct: what is offered is read only from the last synced snapshot (`<MARKET_DATA_DIR>/cache`, default `data/market`, ignored by git), and the snapshot is re-verified on every call; `sync` is run only when the admin asks (source `MARKETPLACE_DIR` if set, else the default web sources); `GET` on a tampered snapshot answers 409 `MARKET_UNVERIFIED` with the installed list and no offered items; changes run one at a time; `offered` also says `newerOffered` when the Marketplace has a different checksum than the pin (report only). Audit rules `market.sync|install|on|off|remove`, action only (no target, no body). Tests: `test/market-routes.test.js` 7, `permissions.test.js` 3, `case-file-routes` and `market-install` pass; `security.js` self-test passes. Known: `vendor.test.js` failed because `security.js` changed since `vendor-pin.json`; fixed in S3.10c1 with the owner's accept-local. Not done: the screen (S3.10c); the installed items are not yet read by the app |
