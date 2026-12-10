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
| S5 Forms from VCF | 5 / 9 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 20 / 20 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 4 / 12 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles | 0 / 2 | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem | 0 / 3 | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide | 0 / 1 | [stages/S11-user-guide.md](stages/S11-user-guide.md) |

**Next row: S7.05a, S7.05b, S7.05c1, S7.05c2, S7.05d, S7.06a, S7.06b, S7.06c, S7.06d, S7.06e, S7.05e, S7.05f, S7.03e, S4.07i2b/c, S4.07i3, S5.07e3, S5.07f, S5.08b, S5.09b, S3.08c, S3.09c and S0.02 are `[~]` (waiting for `run tests`); the next `[ ]` row is S7.07a [Owner] (two decisions); after it S7.08 [Market].** Finished rows were moved to the archive in batches on 2026-12-10 (the latest at owner request); main keeps only rows still to do or waiting for tests. S3.08 and S3.09 tick when their c rows pass. (S5.08 waits for `run tests`; S0.10 waits for your SNOMED CT release and licence.)

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] Run tests and browser checks for T-100a/b, T-101, T-102 and T-072e (UI-CHECK). Done: T-102, T-072e, T-072. Waiting for [Owner] real OpenRouter key run: T-100a/b, T-101 (UI-CHECK AI settings 4, 12-28)
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts

## S1. Shared contracts and scaffold

## S2. EMR core and terminology

## S3. Feed to the two analytics apps
- [ ] **S3.08** [Case] Check a case file: upload the EMR's downloaded Bundle and see which analytics suit it (added 2026-12-10 at the owner's request; for apps not connected to the EMR). Relationships come from the connectome slices of installed modules (S6.13, S6.14), by code, no LLM; the check stores nothing from the file. Split into a to c; tick when all are done
  - [~] **S3.08c** [Case] Screen: choose a file, see suggestions, optionally import it. Built: Case `a0a2080`, browser 40/40; real import not run (no PostgreSQL); not tested with a file from a running EMR. Case tests 1392 pass; 1 fail already in main: `vendor.test.js` (`security.js` changed since `vendor-pin.json`; needs `--accept-local` with your reason). Done when: browser check with a file downloaded from the EMR (full detail: TRACKER_ARCHIVE.md)
  - (2 finished sub-row(s) of S3.08 are in TRACKER_ARCHIVE.md)
- [ ] **S3.09** [Cohort] The same for the cohort app's disease modules. One patient only shows which modules apply; cohort results need many patients. Split into a to c; tick when all are done
  - [~] **S3.09c** [Cohort] Screen, as S3.08c, several files into one batch. Built: Cohort `6a7645c`, browser 34/34; real import not run (no PostgreSQL); S1.05 Bundles used. Done when: browser check with files downloaded from the EMR (full detail: TRACKER_ARCHIVE.md)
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

## S5. Forms from VCF
- [!] **S5.02** [Owner] Review the three demo relationships and forms (named reviewer, evidence). Prepared 2026-12-09: `docs/REVIEW_S5_02.md`. Blocked on your answers. Found: only two relationship drafts exist (fever, DM2); HTN to Blood pressure has none Since S5.09 (2026-12-10) VCF serves these links from slices, so review them in the Marketplace relation sets (`core.fever-relations`, `dm.hba1c-relations`), not in VCF's old files
- [!] **S5.03** [VCF] T-111 tag and first released package; integration EMR-4. Blocked on S5.02: `releasePackage` refuses proposed or draft relationships and a form needs a named reviewer, and nothing here may be marked reviewed on the owner's behalf. D-11 (2026-12-10): VCF no longer releases relationships; rescope this row to forms only in S5.09d4b5 Rescoped 2026-12-10 (S5.09d4b5): forms only, since VCF packages and exports hold no relationships.
- [~] **S5.07** [EMR] E5.2 fill, extract, review, save with Provenance. Seven parts (the plan sizes it M), so split below; tick when a to g are done. Done when: fever to temperature works end to end and is not suggested twice (stage S5 exit gate)
  - [~] **S5.07e** [EMR] Fill screen (`public/forms.js`). Split into e1 to e3; tick when all are done. Screen checks as in S4.06b
    - [~] **S5.07e3** [EMR] "Check form" in `public/forms.js`: POSTs `/extract`, lists extracted observations, stores nothing. Built: `node --check` only. Waiting for browser checks as in S4.06b (real VCF `--demo`) (full detail: TRACKER_ARCHIVE.md)
  - [~] **S5.07f** [EMR] Review and save screen: kept or dropped per observation, one Save for `/forms/save`. Built: `public/forms.js`, `index.html`; `node --check` only, browser checks not run. Done when: only kept observations are saved, nothing saved without a click, refusal shown with form kept (full detail: TRACKER_ARCHIVE.md)
  - (11 finished sub-row(s) of S5.07 are in TRACKER_ARCHIVE.md)
- [~] **S5.08** [EMR] Case export as a FHIR Bundle: a parallel test channel to the VCF app (added 2026-12-10 at the owner's request). A doctor or nurse downloads one patient's case as a Bundle file and uploads it by hand in VCF's fill page (`ui/fill.html` already takes a Bundle `.json` file), so VCF's suggestions can be checked without the EMR in the loop. The file is the same Bundle the EMR sends to `/suggest` (`buildPatientBundle`), so both channels judge the same input. Three parts; tick when a to c are done. Synthetic data only: the file holds identified EMR records
  - [~] **S5.08b** [EMR] Button "Download case for VCF" (doctor and nurse only). Built: `public/index.html`, `public/forms.js`; headless Chromium 24/24 on real server and PostgreSQL 16; file not compared byte for byte with the route (route test covers that) (full detail: TRACKER_ARCHIVE.md)
  - (2 finished sub-row(s) of S5.08 are in TRACKER_ARCHIVE.md)
- [~] **S5.09** [VCF] Read relationships from connectome slices instead of its own files (owner decision 2026-12-10; after S6.14 and S6.16, both done). Sized 2026-12-10: bigger than one task. VCF's two relationships carry what the slice relation format cannot hold: trigger codes (`anyOf`) and `when` conditions (`recency`, `form-completed`); the shared matcher (VCC `src/connectome/matcher.js`) judges neither. So split into a to d; tick when all are done. Done when: the same suggestions as before for the four S1.05 Bundles, and draft links still labelled
  - [~] **S5.09b** [Market] Optional `when` on `signals` relations; VCF conditions copied into `core.fever-relations` and `dm.hba1c-relations` (still draft). Built: Market `e40db76`; `node --test` 88 pass. Not covered: VCF leaves present, absent, value, age (full detail: TRACKER_ARCHIVE.md)
  - (3 finished sub-row(s) of S5.09 are in TRACKER_ARCHIVE.md)

## S6. Signals from VCC-FHIR

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [ ] **S7.03** [Market] Encyclopedia 2.1 to 2.5 terminology and crosswalks. Five chunks, so split into a to e (the plan's chunk numbers); tick when all are done
  - [~] **S7.03a** [Market] 2.1 Terminology reference records. Built: Market `2371acf`, 4 draft records, no real release claimed (S0.10). Licence notes written by Claude: owner to check (full detail: TRACKER_ARCHIVE.md)
  - [~] **S7.03e** [Market] 2.5 Mapping coverage report. Built: Market `45bf7fb` (18 elements, 7 mapped, 0 unmapped, 11 composite). Waits for `run tests` (then S7.03 ticks) (full detail: TRACKER_ARCHIVE.md)
  - (3 finished sub-row(s) of S7.03 are in TRACKER_ARCHIVE.md)
- [ ] **S7.05** [Market] Encyclopedia 4.1 to 4.6 artifact types and packaging. Six chunks, so split into a to f (the plan's chunk numbers; sized 2026-12-10); tick when all are done
  - [~] **S7.05a** [Market] 4.1 Internal forms. Built: Market `7898371`, type `form`, draft `core.vitals-form` (full detail: TRACKER_ARCHIVE.md)
  - [~] **S7.05b** [Market] 4.2 Trajectories and pathways. Built: Market `9e0b6fa`; existing `ccis-market/1` pathways not converted (later row) (full detail: TRACKER_ARCHIVE.md)
  - [ ] **S7.05c** [Market] 4.3 CQL libraries and decision-support packages. Sized 2026-12-10: two artifact types, so split into c1 and c2; tick when both are done
    - [~] **S7.05c1** [Market] Decision-support packages as data. Built: Market `9347c3a`, draft `core.fever-support` (full detail: TRACKER_ARCHIVE.md)
    - [~] **S7.05c2** [Market] CQL libraries. Built: Market `1d49781`; NOT verified that the CQL compiles (needs Java CQL translator; owner to decide if that waits for a machine with Java) (full detail: TRACKER_ARCHIVE.md)
  - [~] **S7.05d** [Market] 4.4 Analytics specs for case and cohort. Built: Market `098e748`, draft `dm.hba1c-recency`; apps do not read specs yet (S7.09, S7.12) (full detail: TRACKER_ARCHIVE.md)
  - [~] **S7.05e** [Market] 4.5 Dependency and compatibility metadata. Built: Market `f2ef720` (found already pushed, tracker was behind; re-run: `check-dependencies` 0 errors, its test 4/4)
  - [~] **S7.05f** [Market] 4.6 Review status, provenance and license across all artifact types. Built: Market `f5560f5`, `scripts/check-governance.js` over all 8 types, CI step; real content 30 artifacts, 0 errors; `node --test` 140 pass, 0 fail, 28 skipped. Done when: packages validate (S7.05 parent ticks after `run tests`)
- [ ] **S7.06** [Market] Encyclopedia 5.1 to 5.3 projections. Sized 2026-12-10: more than one module, so split into a to e; tick when all are done. Done when: FHIR output validates
  - [~] **S7.06a** [Market] 5.1 Native package. Built: Market `feaee7e`, `scripts/build-native-package.js`, generated `encyclopedia/projections/native/package.json` (30 artifacts), `--check`, CI step; `node --test` 144 pass, 0 fail, 28 skipped
  - [~] **S7.06b** [Market] 5.2 FHIR package, part 1: elements to ObservationDefinition, ValueSet, code system references. Built: Market `6f708cf`, `scripts/build-fhir-package.js`, generated `encyclopedia/projections/fhir/package.json` (4 ObservationDefinition, 7 ValueSet, 2 code systems, 11 composites skipped), anchor codes only, draft stays draft and experimental, `--check`, CI step; `node --test` 151 pass, 0 fail, 28 skipped. Not validated against a FHIR validator (S7.06e)
  - [~] **S7.06c** [Market] 5.2 part 2: trajectories to PlanDefinition. Built: Market `36f11a6`, added to `build-fhir-package.js`: entry action keeps its label, steps in order, element inputs bound to ValueSets, forms as urn references (no Questionnaire), due time as relatedAction offsetRange; fever trajectory gives 1 PlanDefinition; `node --test` 154 pass, 0 fail, 28 skipped. Not validated by a FHIR validator (S7.06e)
  - [~] **S7.06d** [Market] 5.2 part 3: CQL libraries to Library, analytics specs to Measure. Built: Market `ac1ffb9`, in `build-fhir-package.js`: Library carries the CQL text unchanged (base64 text/cql), NOT compiled or checked; Measure has kind, inputs as references, scoring only for proportion-in-range, no population criteria and no CQL invented; 1 Library, 1 Measure; `node --test` 157 pass, 0 fail, 28 skipped. Not validated by a FHIR validator (S7.06e)
  - [~] **S7.06e** [Market] 5.3 Projection validation. PARTLY done, Market `83be649`: `scripts/check-fhir-structure.js` reads all 14 generated resources with the R4 model from the HL7 validator jar (Java 21 here) and flags anything R4 does not allow; it found and I fixed two errors (`status` on ObservationDefinition, `relatedArtifact` on a PlanDefinition action); now 0 errors; `node --test` 161 pass, 0 fail, 29 skipped (the jar test skips without `VALIDATOR_JAR`). **The full HL7 validator (profiles, invariants, terminology) was NOT run**: it needs the R4 core package from packages.fhir.org, unreachable here (blocked; the npm package of that name is a placeholder). Done when: run the full validator where that package is reachable, e.g. `java -jar validator_cli.jar package.json-resources -version 4.0.1 -tx n/a`, and it passes with no manual edits. Owner can run it on a normal machine or approve a different check. CQL is now marked an optional export (owner 2026-12-10): plan 4.3 and 5.2, `ARCHITECTURE.md`, Library description
- [ ] **S7.07** [Market] Publish VCF and VCC releases under `fhir/`, not `ccis-market/1` (see VCF `docs/ARTEFACT-PROPOSAL.md`, route 2). Since S5.09d4b5 VCF publishes forms only; its relations come from the Market slices (S5.09b). Sized 2026-12-10: bigger than one task and nothing real to publish yet (VCF `released/forms` is empty, only drafts exist; VCC relations already reach Market as slices, S6.15c), so split into a to d; tick when all are done. Facts: `scripts/import-fhir.js` rebuilds all of `fhir/` and `fhir/manifest.json` from the two analytics apps and removes everything first; the catalog fails on any manifest file no entry uses (`CAT-FHIR-FILE-UNLISTED`), so new sections need catalog support too
  - [ ] **S7.07a** [Owner] Two decisions. (1) VCF: publish only a released package (needs a named reviewer, so S5.02 and S5.03 first), or also allow VCF's draft forms (`forms/drafts/`: body-temperature, hba1c, blood-pressure) copied under `fhir/vcf/` clearly labelled draft and unreviewed? VCF's own rule today refuses to release a draft. (2) VCC: its connectome releases are replaced by slices in Market (S6.15c); confirm nothing from VCC needs `fhir/`, or say what should be published. Done when: both answered
  - [!] **S7.07b** [Market] VCF forms into `fhir/vcf/`: an import script (separate from `import-fhir.js`, which wipes `fhir/`), byte-for-byte copy, manifest section with source commit and sha256, `--check`. Blocked on S7.07a (and S5.03 for a real release). Done when: a package imports, checksums verify
  - [!] **S7.07c** [Market] Catalog and `check-market.js` read the new `fhir/vcf/` section (draft labelled; no unlisted or changed file). Blocked on S7.07b. Done when: tests with planted faults pass
  - [!] **S7.07d** [Market] VCC part, only if S7.07a(2) names something to publish. Blocked on S7.07a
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
| 2026-12-10 | S7.07 | Split into a to d, nothing built: no released VCF package exists, VCC relations already reach Market as slices; two owner decisions asked (S7.07a) |
| 2026-12-10 | S7.06e | Market `83be649`: R4 structure check (found and fixed 2 errors), CQL marked optional; full HL7 validator NOT run (packages.fhir.org blocked); `node --test` 161 pass |
| 2026-12-10 | S7.06d | Market `ac1ffb9`: Library and Measure in the FHIR package (CQL carried, not compiled); `node --test` 157 pass |
| 2026-12-10 | S7.06c | Market `36f11a6`: trajectories to PlanDefinition in the FHIR package; `node --test` 154 pass |
