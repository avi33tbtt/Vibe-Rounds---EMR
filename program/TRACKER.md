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
| S4 EMR clinical screens | 7 / 8 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 11 / 17 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 22 / 23 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 5 / 12 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles | 0 / 2 | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem | 0 / 3 | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide | 0 / 1 | [stages/S11-user-guide.md](stages/S11-user-guide.md) |

**Next row: S5.13b [VCF]** (S5.12b waits for S7.11; S5.12c and S5.12d wait for your decision on the relation format). S5.17 parent stays open until its sub-rows are tested. All `[~]` rows wait for `run tests`. S0.10 waits for your SNOMED CT release and licence.

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] T-100a/b, T-101 wait for [Owner] real OpenRouter key run (UI-CHECK AI settings 4, 12-28)
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts

## S3. Feed to the two analytics apps
- [ ] **S3.08** [Case] Check a case file: upload the EMR's downloaded Bundle and see which analytics suit it (added 2026-12-10 at the owner's request; for apps not connected to the EMR). Relationships come from the connectome slices of installed modules (S6.13, S6.14), by code, no LLM; the check stores nothing from the file. Split into a to c; tick when all are done
  - [~] **S3.08c** [Case] Built `a0a2080`; `vendor.test.js` fails in main (needs `--accept-local` with your reason). Done when: browser check with a file downloaded from the EMR
- [ ] **S3.09** [Cohort] The same for the cohort app's disease modules. One patient only shows which modules apply; cohort results need many patients. Split into a to c; tick when all are done
  - [~] **S3.09c** [Cohort] Built `6a7645c`. Done when: browser check with files downloaded from the EMR

## S4. EMR clinical screens
- [ ] **S4.07** [EMR] E4.7 coding queue and formulary. Split into a to i; tick when all are done. Model (PLAN section 3): a coded element with text and no code is never guessed; it is listed in the Needs coding queue (found with `validateResourceCodings`, `unmapped`), with review states proposed, approved, edited, rejected. A local drug (Nepal brand) is mapped in a formulary table to an RxNorm ingredient or clinical drug, reviewed by a named person; many may have no match. Terminology release status is shown. Demo codes stay marked unverified (S0.10). Done: a to i
  - [ ] **S4.07i** [EMR] Needs coding on screen (`public/needs-coding.js`). Split into i1 to i3; tick when all are done. Screen checks for each: headless Chromium, keyboard, 1200 px and 375 px, no sideways scroll, no outside request, no page errors.
    - [ ] **S4.07i2** [EMR] Decide (doctor only). Split into a to c; tick when all are done. The reviewer is the signed-in user and is never typed; every decision sends `version` as `resourceVersion` and `decision.version` (0 if none) as `expectedVersion`. Done: a to c
      - [~] **S4.07i2b** [EMR] Decide panel (code search, propose, reject). Waits for tests
      - [~] **S4.07i2c** [EMR] Approve (doctor only). Done when: approve shows approved, no Approve in other states, stale version handled, S4.07i1 browser checks
    - [~] **S4.07i3** [EMR] Apply button (doctor only). Waits for tests

## S5. Forms from VCF
- [!] **S5.02** [Owner] Review the three demo relationships and forms (named reviewer, evidence). Prepared 2026-12-09: `docs/REVIEW_S5_02.md`. Blocked on your answers. Found: only two relationship drafts exist (fever, DM2); HTN to Blood pressure has none Since S5.09 (2026-12-10) VCF serves these links from slices, so review them in the Marketplace relation sets (`core.fever-relations`, `dm.hba1c-relations`), not in VCF's old files
- [!] **S5.03** [VCF] T-111 tag and first released package; integration EMR-4. Blocked on S5.02: `releasePackage` refuses proposed or draft relationships and a form needs a named reviewer, and nothing here may be marked reviewed on the owner's behalf. D-11 (2026-12-10): VCF no longer releases relationships; rescope this row to forms only in S5.09d4b5 Rescoped 2026-12-10 (S5.09d4b5): forms only, since VCF packages and exports hold no relationships.
- [x] **S5.07** [EMR] Fill, extract, review, save. Done when: fever to temperature works end to end and is not suggested twice
  - [x] **S5.07e** [EMR] Fill screen (`public/forms.js`)
    - [x] **S5.07e3** [EMR] "Check form" built, `node --check` only. Needs browser checks (real VCF `--demo`)
  - [x] **S5.07f** [EMR] Review and save screen. Done when: only kept observations saved, only on click, refusal keeps the form
- [x] **S5.08** [EMR] Case export as FHIR Bundle for VCF (synthetic data only)
  - [x] **S5.08b** [EMR] "Download case for VCF" button built, browser 24/24. Waits for tests
- [x] **S5.09** [VCF] Relationships from connectome slices. Done when: same suggestions for the four S1.05 Bundles, drafts labelled
  - [x] **S5.09b** [Market] `when` on `signals` relations, `e40db76`
Owner 2026-12-10: VCF recommends (1) contextual elements (fever -> temperature), (2) pathways (fever -> 6 hourly fever charting), (3) case app analytics and (4) cohort app analytics (diabetes or hypertension -> that module). Only what an admin has activated in VCF is recommended. The connectome shows the whole encyclopedia; VCF shows only what is implemented.
- [x] **S5.11** [VCF] Nothing recommended until an admin activates it. VCF `2b643a8`; admin and suggest selftests pass. Waits for tests
- [ ] **S5.12** [Market] Draft relations for pathways, case modules and cohort modules (fever, diabetes, hypertension), as far as the relation format allows; needs S7.11 for the fever pathway. Split first
  - Sized 2026-12-11 (Market `scripts/relation-schema.js`): a `signals` relation goes from element or group to **pathway or element only**; `analytics-spec` is allowed only as the start of `requires`; there is no kind for a Cohort disease module; and `check-relations.js` resolves a `pathway` end only to `index.json` entries of type `pathway`, not to encyclopedia trajectories (so `core.fever-trajectory` cannot be an end yet). Split into a to d; tick when all are done
  - [x] **S5.12a** [Market] `dm.pathway-relations` (type 2 diabetes signals pathway `dm`), Market `0689e3b`; no HTN relation because `index.json` has no hypertension pathway (none invented). 194 tests pass, all `--check` and `check-relations --strict` clean, planted-fault test added. **Found:** VCF `relationSetToSlice` refuses this set ("slice.nodes: must be a non-empty list"), so installing it in VCF gives an error, not a suggestion; fixing that is part of S5.13. Tested 2026-12-11 on a fresh clone: 194 pass, 0 fail; listed in `install-list.json`.
  - [ ] **S5.12b** [Market] Fever to the fever pathway. Needs S7.11 first, and a decision whether a trajectory definition may be a `pathway` end (extend `check-relations.js`) or the fever pathway is published as an `index.json` pathway. Size S after that
  - [ ] **S5.12c** [Market] Diabetes or hypertension signals a Case analytic. The format cannot say it: needs `signals` element to `analytics-spec` in `relation-schema.js`, `check-relations.js`, and VCF `to-slice.js` (it reports unknown kinds as left out). **Owner decision**: extend the format this way? Then size S per repo
  - [ ] **S5.12d** [Market] Diabetes or hypertension signals a Cohort module. The format has no kind for a disease module. **Owner decision**: add a kind `module` (ends = `index.json` `disease-module` entries)? Then size S per repo
- [ ] **S5.13** [VCF] Recommend pathways, case analytics and cohort analytics, and list them in the admin screen. Split first; after S5.11, S5.12
  - Split 2026-12-11 (VCF `src/market/to-slice.js`, `src/slices/source.js`): a to d, tick when all are done. Case and Cohort recommendations wait for the S5.12c and S5.12d format decisions
  - [x] **S5.13a** [VCF] Converter keeps `signals` element to pathway when the pathway is given (`relationSetToSlice(set, elements, pathways)`), `9237e94`; selftest and 37/37 modules pass; the real `dm.pathway-relations` is not yet converted end to end (needs b). Tested 2026-12-11 on a fresh clone: 37/37 modules pass.
  - [ ] **S5.13b** [VCF] Install passes the pathway's version and name from the Marketplace index entry (`add-slice.js`, `install.js`); refuses an altered or missing pathway entry. Done when: the real `dm.pathway-relations` installs as a slice, not activated
  - [ ] **S5.13c** [VCF] The reader and `/suggest` recommend an activated pathway relation as a separate list `pathways` (never a form), only for an active condition or complaint; API doc, schema, CDS Hooks unchanged. Size first; may split into c1 (reader) and c2 (API). Done when: diabetes gives the `dm` pathway only after activation
  - [ ] **S5.13d** [VCF] Admin screen lists pathway relations beside form relations. Done when: browser check at 1200 and 375 px
- [ ] **S5.14** [EMR] Show those recommendations in the chart. Split first; after S5.13
- [x] **S5.15** [VCF] Complaint triggers suggestions, `25638a1`: an Observation with category `complaint` (EMR S4.08a shape) is read into `context.complaints` and its SNOMED code joins `triggers`; never a condition. Fever complaint with no Condition gets the temperature form (slice selftest, real fixture); absent, entered in error or non-SNOMED does not. 37/37 modules pass
- [ ] **S5.16** [VCF] Admin explores what the Marketplace offers and installs it from VCF, then activates it, as the Case and Cohort apps install analytics (S3.10, S3.11) (owner 2026-12-10). Flow: browse (what it is, draft or reviewed, version), install (checksum verified), activate (nothing is on until then, S5.11). Split 2026-12-10 into a to d (reuses how S3.10 and S3.11 install); tick when all are done. Done when: an admin finds, installs and activates an item without editing files, and an altered file is refused
  - [x] **S5.16a** [VCF] Offered list from the Marketplace `install-list.json` and checksum-verified install (`src/market/install.js`), `b1caac9`. 35/35 selftests pass; the real Marketplace's 3 relation sets install; altered file refused. Done when: those checks pass in `run tests`
  - [x] **S5.16b** [VCF] Admin routes `GET /admin/market`, `POST /admin/market/install` (`--allow-admin`, `--market DIR`, `--installed DIR`), `db12617`. Server selftest passes; real Marketplace's 3 relation sets install; altered file gets 422 and the record is unchanged. Waits for tests
  - [x] **S5.16c** [VCF] Installed relation sets can be activated and then suggest. VCF reads slices only, so a relation set needs converting. Sized 2026-12-10: split into c1 to c3; tick when all are done. Done when: nothing is suggested before activation, fever suggests temperature after
    - [x] **S5.16c1** [VCF] Converter `src/market/to-slice.js`, `24ba3a6`: relation set plus encyclopedia elements to a sealed draft slice; codes only from element anchors, nothing invented; `measuredBy` form relations reported as left out; the real 3 sets convert (1, 5, 1 relations kept). Selftest passes, VCF 36/36 modules. Waits for tests
    - [x] **S5.16c2** [VCF] Install verifies the elements, writes the converted slice and lists it, not activated (`src/market/add-slice.js`); altered element refused, nothing written; 37/37 modules pass. VCF `b1f0103`
    - [x] **S5.16c3** [VCF] Activate through `PUT /admin/relations`, over HTTP: nothing suggested before, fever suggests temperature after (selftest, and the real Marketplace); API, UI-CHECK, KNOWN-LIMITS updated; 37/37 pass. VCF `4c003ab`
  - [~] **S5.16d** [VCF] Admin screen `/ui/admin.html`: browse, install, activate. Scripted browser check at 1200 and 375 px passed; 37/37 modules pass. VCF `013e45e`. Waits for tests
- [ ] **S5.17** [Market] List what VCF can install (forms, relations, pathways, module links), extending S7.12 to VCF. Sized 2026-12-10: needs the S7.12 list format, and its four kinds come from different places, so split into a to d; tick when all are done. Done when: VCF can list from it alone and CI fails on a missing file or checksum
  - [x] **S5.17a** [Market] VCF kinds and rules in the install-list schema and doc, `b68494f`; selftest passes
  - [x] **S5.17b** [Market] 3 relation sets (`core.fever`, `core.metabolic-risk`, `dm.hba1c`) listed with checksums, `cd768c8`; 181 Market tests pass. No module-link files exist, so none listed (none invented). Waits for tests
  - [~] **S5.17c** [Market] Nothing listed for VCF, on purpose: no released forms (`fhir/vcf/` absent, S7.07b blocked), no VCF-readable pathway (S5.12, S7.11). A test pins it; `8fe5d04`. Owner: confirm this reading of "list what exists"
  - [~] **S5.17d** [Market] `7538214`: `check-market.js` checks the install list: 7 rule codes (missing, invalid, stale, source, file, checksum, slice), plain-words text, docs; planted-fault tests pass (192 pass, 0 fail, 29 skipped). Full `check-market.js --ccis` not run here (needs the CCIS checkout, CI has it); GitHub CI not checked

## S6. Signals from VCC-FHIR
Owner 2026-12-10: only VCF suggests to the EMR. The connectome only shows content to analysts and builders.
- [ ] **S6.22** [VCC] Retire the setup that chooses what drives EMR signals (S6.17 to S6.20) and the EMR signals contract; keep browsing. Size and split first. Done when: VCC offers nothing to the EMR Split 2026-12-11 into a and b; tick when both are done
  - [~] **S6.22a** [VCC] Server no longer has `/signals`, `/context` or `/setup*`; `ui/setup.html` deleted; browsing stays; 42 selftests pass. VCC `69479af`. Waits for tests
  - [~] **S6.22b** [VCC] `src/setup/`, its two browser checks and the setup docs deleted; signal engine kept; 35 selftests, 0 failed. VCC `58c916d`. Waits for tests

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [ ] **S7.03** [Market] Encyclopedia 2.1 to 2.5 terminology and crosswalks. Five chunks, so split into a to e (the plan's chunk numbers); tick when all are done
  - [~] **S7.03a** [Market] Terminology records `2371acf`; owner to check licence notes
  - [~] **S7.03e** [Market] Mapping coverage report `45bf7fb`
- [ ] **S7.05** [Market] Encyclopedia 4.1 to 4.6 artifact types and packaging. Six chunks, so split into a to f (the plan's chunk numbers; sized 2026-12-10); tick when all are done
  - [~] **S7.05a** [Market] Internal forms `7898371`
  - [~] **S7.05b** [Market] Trajectories and pathways `9e0b6fa`; old pathways not converted
  - [ ] **S7.05c** [Market] 4.3 CQL libraries and decision-support packages. Sized 2026-12-10: two artifact types, so split into c1 and c2; tick when both are done
    - [~] **S7.05c1** [Market] Decision-support packages `9347c3a`
    - [~] **S7.05c2** [Market] CQL libraries `1d49781`; compile NOT verified (needs Java translator)
  - [~] **S7.05d** [Market] Analytics specs `098e748`; apps do not read them yet
  - [~] **S7.05e** [Market] Dependency metadata `f2ef720`
  - [~] **S7.05f** [Market] Governance check `f5560f5`. Done when: packages validate
- [ ] **S7.06** [Market] Encyclopedia 5.1 to 5.3 projections. Sized 2026-12-10: more than one module, so split into a to e; tick when all are done. Done when: FHIR output validates
  - [~] **S7.06a** [Market] Native package `feaee7e`
  - [~] **S7.06b** [Market] FHIR package: definitions `6f708cf`
  - [~] **S7.06c** [Market] FHIR package: PlanDefinition `36f11a6`
  - [~] **S7.06d** [Market] FHIR package: Library, Measure `ac1ffb9`; CQL not compiled
  - [~] **S7.06e** [Market] Structure check only, `83be649`; full HL7 validator NOT run. Done when: it passes where packages.fhir.org is reachable (or owner approves another check)
- [ ] **S7.07** [Market] Publish released VCF forms under `fhir/` (owner 2026-12-10: released only; nothing from VCC). Tick when b and c are done
  - [!] **S7.07b** [Market] Released VCF forms only into `fhir/vcf/`: import script separate from `import-fhir.js`, byte-for-byte, manifest with source commit and sha256, `--check`. Blocked on S5.02, then S5.03. Done when: a package imports, checksums verify
  - [!] **S7.07c** [Market] Catalog and `check-market.js` read the new `fhir/vcf/` section (no unlisted or changed file). Blocked on S7.07b. Done when: tests with planted faults pass
- [ ] **S7.09** [Market] Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side)
- [ ] **S7.10** [Market] Encyclopedia 8.1 to 8.4 slice, end to end, clinical review, gaps
- [ ] **S7.11** [Market] Fever pathway and 6 hourly fever chart as draft packages that declare their data needs; publish a slice beside each package. Done when: checksums verify
- [ ] **S7.12** [Market] Install list (owner 2026-12-10): a machine-readable list of what the Case and Cohort apps can install (id, kind, version, status, checksum, slice path, which app it fits, data needs), built from the manifest and checked in CI, so the apps do not parse folders. Sized 2026-12-10: split into a to d; tick when all are done. Done when: the install screens S3.10 and S3.11 can list from it alone, and CI fails on a missing slice or checksum
  - [~] **S7.12a** [Market] Format, schema, selftest (`scripts/install-list-schema.js`, `docs/INSTALL_LIST.md`), `6a16052`. Selftest and its test pass
  - [~] **S7.12b** [Market] `scripts/build-install-list.js` and `install-list.json` (9 entries: 3 pathways, 3 profiles, 3 modules), `d8b98d7`. Own tests pass. Case and Cohort analytics not listed (no file of their own); profiles have no status or version, so listed `draft` and `unversioned`
  - [x] **S7.12c** [Market] 5 pathways and 10 analytics packages from `index.json` listed once each (24 entries), `60303b7`. Marked `fits: case`, but no app reads this format yet; no slices exist; encyclopedia specs not listed
  - [~] **S7.12d** [Market] `--check` in CI, also verifies the committed list's files, checksums and slices, `d9e42ac`. Planted-fault tests pass (179 total); GitHub CI run not checked. Open: S3.10 and S3.11 screens not tried against the list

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
- [ ] **S8.10** [VCC] T-072, T-073, T-074 signal viewer, review screen, accessibility (EMR-3 integration dropped: only VCF suggests to the EMR)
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
- Found 2026-12-11: `test/feed-project-db.test.js` (feed rows equal `mapResource`) fails when the machine's time zone is not UTC (here Asia/Katmandu, +05:45: expected 1646006400000, got 1645985700000, the zone offset); passes with `TZ=UTC`. Real VCF tests also needed the helper to activate VCF's shipped relations (S5.11); fixed in `test/helpers/real-vcf.js`. Still not run: S4.07i2b, i2c, i3 browser checks (no script exists), S3.08c and S3.09c (Case and Cohort repos), S5.16d admin screen check, S0.02 (your OpenRouter key).
- Draft codes (owner 2026-12-10): all codes today are draft placeholders; Claude may add draft codes where a row needs them (S3.06b3 vaccine codes; body temperature and the three fixture medicines before S6.09), marked unverified, never verified. Replacing them with real terminology is S10.
- VCF and VCC reading the feed tables directly (integration VCF EMR-3, VCC EMR-4). Needs an owner decision.
- Encyclopedia 6.4, 6.5 (suggestion response log, feedback to authors).
- EMR E7.2 CCIS FHIR Mode mapping.
- Case app IR10b, IR10c.
- CCIS Studio building analytics and publishing them, with their relations, to the Marketplace is the CCIS side; S7.04 and S7.12 only receive and check what arrives.
- The `CCIS_TASK_TRACKER.md` files belong to the CCIS side and are not part of this programme.


## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-11 | run tests (DB and browser) | EMR 390/390 with PostgreSQL 16 and real VCF `9237e94` (TZ=UTC); new `test/browser/forms.check.py` 28/28 at 1200 and 375 px: fever complaint gets the temperature form, check, save, not suggested twice, case download; S5.07, S5.08, S5.09, S5.11, S5.16a to c3, S5.17b ticked |
| 2026-12-11 | run tests | S5.12a (Market `0689e3b`: 194 pass, all checks clean) and S5.13a (VCF `9237e94`: 37/37) passed on fresh clones; EMR DB tests not run here |
| 2026-12-11 | S5.13a | VCF `9237e94`: S5.13 split into a to d; converter keeps element to pathway signals; 37/37 pass |
| 2026-12-11 | S5.12a | Market `0689e3b`: `dm.pathway-relations` draft set; 194 tests pass; VCF converter refuses it (S5.13) |
| 2026-12-11 | S5.12 | split into a to d after reading the relation format: pathways fit now (a), fever pathway needs S7.11 (b), Case analytics (c) and Cohort modules (d) need a format decision |
| 2026-12-11 | S5.15 | VCF `25638a1`: complaint Observation triggers suggestions; fever complaint gets temperature form; 37/37 pass |
| 2026-12-11 | S6.22b | VCC `58c916d`: setup code, browser checks and docs deleted; 35 selftests pass |
| 2026-12-11 | S6.22a | VCC `69479af`: signals, context and setup routes and setup screen retired; 42 selftests pass |
| 2026-12-11 | S5.16d | VCF `013e45e`: admin screen browse, install, activate; browser check 1200 and 375 px passed |
| 2026-12-11 | S5.16c3 | VCF `4c003ab`: install then activate over HTTP; fever suggests temperature only after activation; 37/37 pass |
| 2026-12-11 | S5.16c2 | VCF `b1f0103`: install converts and lists the slice, not activated; altered element refused; 37/37 pass |
| 2026-12-10 | S5.16c1 | VCF `24ba3a6`: S5.16c split into c1 to c3; converter relation set to slice; real sets convert |
| 2026-12-10 | S5.16b | VCF `db12617`: admin routes browse and install; altered file refused, record unchanged |
| 2026-12-10 | S5.16a | VCF `b1caac9`: S5.16 split into a to d; offered list and verified install; 35/35 selftests pass |
