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

**Next row: S7.07a [Owner] (two decisions), then S7.08 [Market].** All `[~]` rows wait for `run tests`. S0.10 waits for your SNOMED CT release and licence.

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
- [~] **S5.07** [EMR] Fill, extract, review, save. Done when: fever to temperature works end to end and is not suggested twice
  - [~] **S5.07e** [EMR] Fill screen (`public/forms.js`)
    - [~] **S5.07e3** [EMR] "Check form" built, `node --check` only. Needs browser checks (real VCF `--demo`)
  - [~] **S5.07f** [EMR] Review and save screen. Done when: only kept observations saved, only on click, refusal keeps the form
- [~] **S5.08** [EMR] Case export as FHIR Bundle for VCF (synthetic data only)
  - [~] **S5.08b** [EMR] "Download case for VCF" button built, browser 24/24. Waits for tests
- [~] **S5.09** [VCF] Relationships from connectome slices. Done when: same suggestions for the four S1.05 Bundles, drafts labelled
  - [~] **S5.09b** [Market] `when` on `signals` relations, `e40db76`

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
| 2026-12-10 | Tracker | Long text of `[~]` rows moved to the archive; no status changed; S7.07a waiting on owner |
| 2026-12-10 | S7.07 | Split into a to d, nothing built: no released VCF package exists, VCC relations already reach Market as slices; two owner decisions asked (S7.07a) |
| 2026-12-10 | S7.06e | Market `83be649`: R4 structure check (found and fixed 2 errors), CQL marked optional; full HL7 validator NOT run (packages.fhir.org blocked); `node --test` 161 pass |
| 2026-12-10 | S7.06d | Market `ac1ffb9`: Library and Measure in the FHIR package (CQL carried, not compiled); `node --test` 157 pass |
