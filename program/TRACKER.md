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
| S5 Forms from VCF | 12 / 17 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 22 / 23 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 5 / 12 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles | 0 / 2 | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem | 0 / 3 | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide | 0 / 1 | [stages/S11-user-guide.md](stages/S11-user-guide.md) |

**Next row: S8.01 [VCC]** (S7.11b is blocked on your choice A or B) (S7.10c waits for your review answers) (S7.09b waits for `run tests` on b1 to b3; S7.09c is all built and waits for `run tests` on c1, c2 and c4a; S7.09e and the 7.1 question wait for your decision). S5.12b waits for S7.11; S5.12c and S5.12d wait for your decision on the relation format. S4.07i sub-rows have no browser script yet (see Later). All `[~]` rows wait for `run tests` (S5.14a and S5.14b included; S5.14 is browser-checked). S0.10 waits for your SNOMED CT release and licence.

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
Owner 2026-12-10: VCF recommends (1) contextual elements (fever -> temperature), (2) pathways (fever -> 6 hourly fever charting), (3) case app analytics and (4) cohort app analytics (diabetes or hypertension -> that module). Only what an admin has activated in VCF is recommended. The connectome shows the whole encyclopedia; VCF shows only what is implemented.
- [ ] **S5.12** [Market] Draft relations for pathways, case modules and cohort modules (fever, diabetes, hypertension), as far as the relation format allows; needs S7.11 for the fever pathway. Split first
  - Sized 2026-12-11 (Market `scripts/relation-schema.js`): a `signals` relation goes from element or group to **pathway or element only**; `analytics-spec` is allowed only as the start of `requires`; there is no kind for a Cohort disease module; and `check-relations.js` resolves a `pathway` end only to `index.json` entries of type `pathway`, not to encyclopedia trajectories (so `core.fever-trajectory` cannot be an end yet). Split into a to d; tick when all are done
  - [ ] **S5.12b** [Market] Fever to the fever pathway. Needs S7.11 first, and a decision whether a trajectory definition may be a `pathway` end (extend `check-relations.js`) or the fever pathway is published as an `index.json` pathway. Size S after that
  - [ ] **S5.12c** [Market] Diabetes or hypertension signals a Case analytic. The format cannot say it: needs `signals` element to `analytics-spec` in `relation-schema.js`, `check-relations.js`, and VCF `to-slice.js` (it reports unknown kinds as left out). **Owner decision**: extend the format this way? Then size S per repo
  - [ ] **S5.12d** [Market] Diabetes or hypertension signals a Cohort module. The format has no kind for a disease module. **Owner decision**: add a kind `module` (ends = `index.json` `disease-module` entries)? Then size S per repo
- [ ] **S5.13** [VCF] Recommend pathways, case analytics and cohort analytics, and list them in the admin screen. Split first; after S5.11, S5.12
  - Split 2026-12-11 (VCF `src/market/to-slice.js`, `src/slices/source.js`): a to d, tick when all are done. Case and Cohort recommendations wait for the S5.12c and S5.12d format decisions
  - [x] **S5.13b** [VCF] Install pins the pathway from the Marketplace `index.json` (checksum verified; missing, altered or doubled pathway refuses, nothing written), VCF `b5205c5`; the real `dm.pathway-relations` installs as a slice, not activated; 37/37 modules pass. Once activated the reader still says `target-not-an-element` until c
  - [ ] **S5.13c** [VCF] The reader and `/suggest` recommend an activated pathway relation as a separate list `pathways` (never a form), only for an active condition or complaint. Sized 2026-12-11: split into c1 to c3; tick when all are done. Done when: diabetes gives the `dm` pathway only after activation
    - [~] **S5.13c1** [VCF] `loadSlices` returns `pathways` (activated element or group to pathway signals; pathway must be a slice node; drafts hidden outside demo), VCF `a4a9f2a`; selftest passes, 37/37 modules; the real installed `dm.pathway-relations` reads as one pathway recommendation. Waits for tests
    - [~] **S5.13c2** [VCF] `suggestFromSlices` returns `pathways` (separate from forms; activated, active condition or complaint, `when`); VCF `5130644`; selftest passes (DM2 gives `dm` only after activation, fever none, draft hidden outside demo), 37/37 modules. Waits for tests
    - [~] **S5.13c3** [VCF] `/suggest` answers with `pathways` (always present); contract `validatePathwayRecommendation` and schema; `docs/API.md`, KNOWN-LIMITS; CDS Hooks unchanged; VCF `fb112e8`; server selftest and 37/37 modules pass. Waits for tests
  - [x] **S5.13d** [VCF] Admin screen lists form and pathway relations in two groups; browser check `scripts/ui-check-admin.py` passed at 1200 and 375 px; VCF `d05caf6`
- [ ] **S5.14** [EMR] Show those recommendations in the chart. Sized 2026-12-11 (EMR `src/vcf/client.js` and `src/server/vcf.js` hand VCF's `/suggest` answer on unchanged, so `pathways` already reaches the browser; the screen `public/forms.js` reads only `suggestions`). Split into a to c; tick when all are done. Only pathways: Case and Cohort analytics wait for S5.12c and S5.12d
  - [~] **S5.14a** [EMR] Contract `contracts/integration.md` 2.1 describes `pathways` (example with one entry; an older VCF may leave it out); client test: pathways come back unchanged, and an answer without them is not changed. `vcf-client.test.js` and `integration-contract.test.js` 15/15. The DB server test (`server-vcf-db.test.js`) uses the same example and was not run here. Waits for tests
  - [~] **S5.14b** [EMR] (browser check passed in S5.14c) "Suggested pathways" block in the chart (`public/pathways.js`, `index.html`; `forms.js` hands its one `/suggest` answer on in a `suggestions` event, so no second request). Doctor and nurse only (viewer and lab never ask); name, version, review state, DEMO, VCF text; no button; unavailable, insufficient-context and an answer without `pathways` said in words. `node --check` and a throwaway fake-DOM run of the six cases passed; no browser yet. Waits for S5.14c
  - [x] **S5.14c** [EMR] `test/browser/pathways.check.py` passed 24/24 on a real VCF `--demo` with the real Marketplace `dm.pathway-relations` installed by VCF's own installer and activated (helper `real-vcf.js` got an `install` option): doctor 1200 px and nurse 375 px see the dm pathway for a DM2 chart (version, draft, DEMO, no button) and none for fever; viewer sees no block; lab cannot read a chart (403) so no block; no sideways scroll, page error or outside request
- [ ] **S5.16** [VCF] Admin explores what the Marketplace offers and installs it from VCF, then activates it, as the Case and Cohort apps install analytics (S3.10, S3.11) (owner 2026-12-10). Flow: browse (what it is, draft or reviewed, version), install (checksum verified), activate (nothing is on until then, S5.11). Split 2026-12-10 into a to d (reuses how S3.10 and S3.11 install); tick when all are done. Done when: an admin finds, installs and activates an item without editing files, and an altered file is refused
  - [~] **S5.16d** [VCF] Admin screen `/ui/admin.html`: browse, install, activate. Scripted browser check at 1200 and 375 px passed; 37/37 modules pass. VCF `013e45e`. Waits for tests
- [ ] **S5.17** [Market] List what VCF can install (forms, relations, pathways, module links), extending S7.12 to VCF. Sized 2026-12-10: needs the S7.12 list format, and its four kinds come from different places, so split into a to d; tick when all are done. Done when: VCF can list from it alone and CI fails on a missing file or checksum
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
- [ ] **S7.09** [Market] Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side). Sized 2026-12-11: more than one repo and module, so split into a to e; tick when all are done. 7.1 (Studio shows Channel A suggestions) is the CCIS side, so it has no row here; **Owner**: confirm 7.1 is out of this programme
  - [~] **S7.09a** [Market] 7.4 field-mapping tool `scripts/field-mapping.js`: an EMR lists its own fields with their codes, the tool maps each to an element by code only (mapped, ambiguous, unmapped; field names never guessed); Market `29022f4`; 7 tests pass, full Market tests 201 pass, 0 fail. Waits for tests
  - [ ] **S7.09b** [Case] 7.3 Case app reads element definitions and analytics specs. Sized 2026-12-11 (Case installs only Marketplace `fhir/case` pathways and profiles today, `market-install.js`; nothing lists or reads a spec): split into b1 to b4; tick when all are done. b4 done and browser-checked; the parent stays open until b1 to b3 are tested. Done when: a case file shows which specs it can feed (ready, partial, missing)
    - [~] **S7.09b1** [Market] The install list also lists analytics specs (`kind analytics-spec`, `fits` = the spec's apps, `dataNeeds` `element:<id>`); schema, builder, docs, 2 tests; Market `5f77446`; full Market tests 208 pass, 0 fail. Waits for tests (CI `check-market --ccis` not run here)
    - [~] **S7.09b2** [Case] `market-copy/` (23 byte-identical files from Market `5f77446`: reader, schema, resolve-inbound, graph-queries, 18 elements, the spec) with `PROVENANCE.json`; `market-copy-sync.js` copies and `--check`s against a clone; Case `78324c3`; 5 new tests pass; the reader runs from the copy. Waits for tests. Case suite also has failures in UI panel tests (`document.querySelector is not a function`, e.g. `report-modenote.test.js`) that fail the same without this change
    - [~] **S7.09b3** [Case] `spec-check.js`: a case file's codes (`extractBundle`) give each Case spec ready, partial, missing or refused; a quantity measure needs a value; draft counts only with `demo`; nothing stored; 6 tests pass; Case `443b3c6`. Specs come from `market-copy/` because Case cannot yet install specs from the Marketplace (no row for that: **Owner**, do you want Case to install specs like pathways, S3.10?). Waits for tests
    - [x] **S7.09b4** [Case] Case `4652380`: `/api/case-file/check` also answers `specs`; the check card shows "Measures this file can feed" (text only, draft labelled, hidden-draft note); route and screen tests 9/9 pass (+1 new); `test/browser/case-file-spec.check.py` 26/26 (demo and no-demo, 1200 and 375 px, no sideways scroll, page error or outside request)
  - [ ] **S7.09c** [Cohort] 7.3 the same for the Cohort app (after S7.09b2 to b4 show the way; S7.09b1 already lists the specs for it). Sized 2026-12-11: three modules like Case b2 to b4, so split into c1 to c3; tick when all are done. Done when: a cohort's data shows which specs it can feed (ready, partial, missing)
    - [~] **S7.09c1** [Cohort] `market-copy/` (23 byte-identical files from Market `5f77446`, with `PROVENANCE.json`); `market-copy-sync.js` copies and `--check`s against a clone; Cohort `2aca329`; `market-copy.test.js` 5/5 pass; the reader runs from the copy. Waits for tests
    - [~] **S7.09c2** [Cohort] `spec-check.js`: one case file's codes (`extractBundle`) give each Cohort spec ready, partial, missing or refused; a quantity measure needs a value; draft counts only with `demo`; nothing stored; Cohort `1d44de1`; 7 tests pass (the four S1.05 Bundles: DM2 ready, HTN-only and fever missing). One patient file only, like S3.09; a whole cohort's rows are not read (no row for that: **Owner**, wanted?). Waits for tests
    - [x] **S7.09c3** [Cohort] Cohort `f5cc365`: `/api/case-file/check` also answers `specs`; the Check case files card shows "Measures the checked files can feed" (counts over the files, text only, draft labelled, hidden-draft note); route and screen tests pass (24/24 with c1, c2); `case-file-spec.check.py` 32/32 (demo and no-demo, 1200 and 375 px, no sideways scroll, page error or non-font outside request; the page's existing Google Fonts link is blocked and not counted)
    - [ ] **S7.09c4** [Cohort] (added 2026-12-11, owner: yes) Read a whole cohort: which specs the rows of a cohort can feed (ready, partial, missing counts over its patients), from the cohort's FHIR rows, read-only. Sized 2026-12-11 (`population.js`, `server.js` schema, `spec-check.js`): three modules, so split into a to c; tick when all are done. Done when: a cohort on EMR-shaped rows shows its specs
      - [~] **S7.09c4a** [Cohort] `countSpecs(patients, { demo, specs })` in `spec-check.js` counts per spec how many patients are ready, partial, missing (refused counts all); `checkItems` is one patient from items (the Bundle path is unchanged); counts only, nothing about a patient kept; Cohort `6ec2a50`; `spec-count.test.js` 5/5 pass (+ spec-check 7, route, screen, slice, copy tests: 29 pass). Waits for tests
      - [x] **S7.09c4b** [Cohort] Cohort `161eefe`: `spec-cohort.js` `countPopulationSpecs(pool, populationKey, { demo, patientIds })` reads each patient's codes read-only (SELECT only, checked) from the observation, diagnosis, medication and procedure tables of a `batch:` or `group:` key, with the Bundle extractor, and feeds `countSpecs`; a patient with no rows counts as missing; `patientIds` keeps only a cohort's patients (c4c gets them from the cohort's criteria); counts only. `spec-cohort.test.js` 3/3 on real PostgreSQL 16: counts equal the Bundle path on the same 8 patients; skips without `TEST_DATABASE_URL`. Held in memory (prototype size)
      - [x] **S7.09c4c** [Cohort] Cohort `9341034`: `GET /api/cohorts/:id/specs` (`cohort-specs-routes.js`; read-only pool; the cohort's criteria re-checked and run per batch) and the card "Measures a cohort can feed" under Existing Cohorts (`cohort-specs-ui.js`); counts only, draft labelled, hidden-draft note; `cohort-specs-routes.test.js` 4/4 on real PostgreSQL, screen tests 2/2, `cohort-specs.check.py` 32/32 (demo and no-demo, 1200 and 375 px, keyboard, no sideways scroll, page error or non-font outside request). 54 related Cohort tests pass
  - [~] **S7.09d** [Market] 7.3 shared reader `scripts/analytics-spec-reader.js`: `readSpec` (validates, checks elements and app, gives a plan with each input's anchor codes), `checkAvailable` (ready, partial, missing from the codes an app holds; never fills a gap), `loadSpecs`; Market `972f20c`; 5 tests, full Market tests 206 pass, 0 fail. Waits for tests
  - [ ] **S7.09e** [Market] 7.4 external connector (CDS Hooks / FHIR API). **Owner decision**: VCF already serves CDS Hooks and `/suggest` (S5), and VCC T-081 is CDS Hooks (S8.11). Drop this row, or say what a Marketplace connector adds
- [ ] **S7.10** [Market] Encyclopedia 8.1 to 8.4 slice, end to end, clinical review, gaps. Sized 2026-12-11: four plan chunks, and 8.1 alone is about 10 new elements plus relations; split into a to d; tick when all are done. Done when: gap list
  - [ ] **S7.10a** [Market] 8.1 slice content: from 18 to about 30 draft elements (plan: 20 to 30 diabetes and hypertension elements with bindings, crosswalks and relations). Each element is draft, its LOINC or RxNorm code typed from general knowledge, marked unverified (S0.10, never verified here). Split into a1 to a5; tick when all are done
    - [~] **S7.10a1** [Market] Glucose: `dm.fasting-glucose` (LOINC 1558-6) and `dm.plasma-glucose` (LOINC 2345-7), draft; index, native and FHIR packages regenerated; tests that count elements updated (the migrated-11 test now finds later elements by their provenance); Market `98badde`; full Market tests 208 pass, 0 fail; mapping-coverage and relation checks clean. Waits for tests (`check-market --ccis` not run here)
    - [~] **S7.10a2** [Market] Kidney: `ckd.creatinine` (2160-0), `ckd.egfr` (62238-1), `ckd.urine-albumin-creatinine-ratio` (9318-7), draft, codes unverified (S0.10); index, native and FHIR packages regenerated; 3 count tests and the file map updated; Market `c17f8e2`; full Market tests 208 pass, 0 fail; `check-relations --strict` clean. Waits for tests (`check-market --ccis` not run here)
    - [~] **S7.10a3** [Market] Lipids and body size: `dm.ldl-cholesterol` (13457-7), `dm.total-cholesterol` (2093-3), `core.body-weight` (29463-7), `core.body-height` (8302-2), draft, unverified; packages regenerated; count tests and file map updated; Market `d2f026f`; full Market tests 208 pass, 0 fail; `check-relations --strict` clean. Waits for tests
    - [~] **S7.10a4** [Market] Medicines (RxNorm ingredient, draft, unverified): `dm.metformin` (6809), `htn.lisinopril` (29046), `htn.amlodipine` (17767); kind medication, anchor MedicationRequest, no value; packages regenerated (RxNorm now a code system reference); count tests and file map updated; Market `7777a64`; full Market tests 208 pass, 0 fail; `check-relations --strict` clean; mapping coverage rxnorm 3 mapped. Waits for tests
    - [~] **S7.10a5** [Market] Relation set `core.slice-relations` (14 draft relations: diabetes signals glucose, kidney and lipid elements; hypertension signals kidney and lipid elements; BMI requires weight and height); no relation to the medicine elements (a signal to a medicine would read as a prescribing prompt; gap for S7.10d); no new ICD-10 crosswalks (no new condition); element provenance texts updated; index, native, FHIR packages, install list regenerated; 5 expected values in 2 tests updated; Market `225b0dc`; full Market tests 208 pass, 0 fail; `check-relations --strict` clean. Waits for tests
  - [ ] **S7.10b** [Market] 8.2 end-to-end test: author, validate, publish, project, internal use and external suggestion, analytics, feedback, as one scripted run over the slice (`scripts/slice-e2e.js`). Sized 2026-12-11: eight steps in four modules, so split into b1 to b4; tick when all are done. Done when: the run passes and says which step is not real yet
    - [~] **S7.10b1** [Market] Runner and steps author and validate: every element and relation set valid and draft, relation check clean, mapping coverage, elements named by no relation listed as a gap (the 3 medicines); the other six steps print NOT BUILT; Market `8854346`; `test/slice-e2e.test.js` 3/3 with planted faults; full Market tests 211 pass, 0 fail. Waits for tests
    - [~] **S7.10b2** [Market] Steps publish and project in `slice-e2e.js`: the repo's own `--check` commands (index, install list, catalog; native and FHIR packages) run in the repo root; HL7 structure check prints NOT REAL without the validator jar, so project shows NOT REAL, not pass; planted stale index and stale native package in a copy of the repo fail their steps; Market `8803b1e`; full Market tests 212 pass, 0 fail. Waits for tests
    - [~] **S7.10b3** [Market] Steps internal use and external suggestion in `slice-e2e.js`: a made-up DM2 patient (HbA1c, creatinine) gets 8 suggested elements through `fromAvailable` (none if drafts are not asked for); a made-up EMR field list of 7 maps 4 by code, 3 unmapped, none guessed; the step shows NOT REAL because the EMR to VCF route is another repo; planted faults fail; Market `5f5ea0f`; full Market tests 213 pass, 0 fail. Waits for tests
    - [x] **S7.10b4** [Market] Steps analytics and feedback and the closing list in `slice-e2e.js`: the one analytics spec (`dm.hba1c-recency`) is read and gives ready, partial, missing, missing for four made-up code sets; feedback is NOT REAL (6.4, 6.5 not built); the run ends `RESULT: passed` and `Not real yet: project, external suggestion, feedback`; the run was done and passed; planted faults fail; Market `3750acc`; full Market tests 214 pass, 0 fail. Gap: 17 coded elements feed no analytics spec (S7.10d)
  - [!] **S7.10c** [Owner] 8.3 clinical review of the slice content. Prepared 2026-12-11: `docs/REVIEW_S7_10c.md` (12 new and 7 older coded elements with code, unit, range and crosswalks; the 14 slice relations; questions on LDL, eGFR and UACR variants and units). Blocked on your answers; nothing is marked reviewed on your behalf. Done when: reviewed status set by a named reviewer
  - [x] **S7.10d** [Market] 8.4 demo and gap list: Market `docs/GAPS.md` (what works, what is draft, 16 gaps each with its row; two gaps have no row and say so); `test/gaps.test.js` 2/2 (every gap names a row or says it has none; every NOT REAL step of the run is named); Market `283b6dd`; full Market tests 216 pass, 0 fail
- [ ] **S7.11** [Market] Fever pathway and 6 hourly fever chart as draft packages that declare their data needs; publish a slice beside each package. Sized 2026-12-11: no slice file format exists yet (`install-list.json` has no `slicePath`), and two packages need building, so split into a to d; tick when all are done. Done when: checksums verify
  - [~] **S7.11a** [Market] Slice format `vibe-connectome-slice/1`: `scripts/slice-schema.js` (nodes, edges as relation-set relations, requirements with `atLeast`, `everyHours`, `withinHours`; closed fields so no patient data; draft has no reviewer), `docs/SLICES.md`; selftest 10/10 and `test/slice-schema.test.js`; Market `98afca8`; full Market tests 218 pass, 0 fail. Waits for tests
  - [!] **S7.11b** [Market] The fever pathway as a draft package that declares its data needs (fever, temperature, the temperature form), built from `core.fever-trajectory`. **Owner decision that also blocks S5.12b**: may a trajectory definition be a `pathway` end (extend `check-relations.js`), or is the fever pathway published as an `index.json` pathway? Without an answer I would publish it as an `index.json` pathway. Done when: index and install list current, schema and relation checks clean **Blocked 2026-12-11 (no Market change):** the `index.json` default cannot be done by hand: entries carry CCIS compiler and validator results, Market `docs/PUBLISHING.md` forbids hand-written artefacts or entries, a released file is never removed, and `artefacts/` has no fever element. **Owner**, choose: (A) the trajectory is the `pathway` end (extend `check-relations.js`; VCF install, which pins pathways from `index.json`, needs a change too); (B) build fever element and pathway with the CCIS SDK, permanent release. S7.11c and d wait for this.
  - [ ] **S7.11c** [Market] The 6 hourly fever chart as a draft package that declares what it needs (body temperature, at least 4 readings in 24 hours, every 6 hours). Done when: as b
  - [ ] **S7.11d** [Market] One slice beside each package (b and c), listed in the install list as `slicePath`, built by script from the relations and requirements, with `--check` in CI. Done when: `check-market` and the install list check verify both slice checksums, and a planted altered slice fails
- [ ] **S7.12** [Market] Install list (owner 2026-12-10): a machine-readable list of what the Case and Cohort apps can install (id, kind, version, status, checksum, slice path, which app it fits, data needs), built from the manifest and checked in CI, so the apps do not parse folders. Sized 2026-12-10: split into a to d; tick when all are done. Done when: the install screens S3.10 and S3.11 can list from it alone, and CI fails on a missing slice or checksum
  - [~] **S7.12a** [Market] Format, schema, selftest (`scripts/install-list-schema.js`, `docs/INSTALL_LIST.md`), `6a16052`. Selftest and its test pass
  - [~] **S7.12b** [Market] `scripts/build-install-list.js` and `install-list.json` (9 entries: 3 pathways, 3 profiles, 3 modules), `d8b98d7`. Own tests pass. Case and Cohort analytics not listed (no file of their own); profiles have no status or version, so listed `draft` and `unversioned`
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
| 2026-12-11 | S7.11b | Blocked: `index.json` needs CCIS-built artefacts; owner to choose A or B; no Market change |
| 2026-12-11 | S7.11a | S7.11 split into a to d; Market `98afca8`: slice format and checker; 218 pass 0 fail |
| 2026-12-11 | S7.10d | Market `283b6dd`: `docs/GAPS.md`, 16 gaps with rows; 216 pass 0 fail |
| 2026-12-11 | S7.10c | Review sheet `docs/REVIEW_S7_10c.md` prepared; blocked on the owner; nothing marked reviewed |
