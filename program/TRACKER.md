# Tracker (the only place for task order and status)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

## Progress
| Stage | Done / total | File |
|---|---|---|
| S0 Baseline: prove what exists, decide what is open | 7 / 10 | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S1 Shared contracts and scaffold | 5 / 7 | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 4 / 6 | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 0 / 7 | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 0 / 7 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 0 / 7 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 0 / 12 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 0 / 10 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 0 / 15 | [stages/S8-release.md](stages/S8-release.md) |

**Next row: S2.05** (E2.3 coding-rule validator: refuse ICD and a wrong system, using `contracts/coding-rules.json` and `contracts/coding-rules.examples.json`; it is size S but needs the allergy substance class decision left open in S1.03, so check it first; S1.06c and S1.07 wait for your confirmation) (S0.04b2 and S0.04 wait for a run on a throwaway PostgreSQL, which can now be installed with `apt-get update && apt-get install -y postgresql`; S0.02 and S0.10 wait for the owner)

## S0. Baseline: prove what exists, decide what is open
- [x] **S0.01** [VCF] Run tests for the built-untested rows T-031, T-033, T-034, T-041, T-051, T-052a/b, T-074, T-091; fix failures
- [~] **S0.02** [VCF] Run tests and browser checks for T-100a/b, T-101, T-102 and T-072e (UI-CHECK). Done: T-102, T-072e, T-072. Waiting for [Owner] real OpenRouter key run: T-100a/b, T-101 (UI-CHECK AI settings 4, 12-28)
- [x] **S0.03** [VCC] Run `npm test` on the current main; record the baseline
- [~] **S0.04** [Case] Run IMPROVE_PLAN SNAPSHOT test list (steps 1 to 4); then TASKS.md E5, F4. Split below; tick when a, b and c are done
  - [x] **S0.04a** [Case] SNAPSHOT steps 1 to 3 (smoke, drill-real-db, the 13 drill and report test files). Done: 72 smoke ok, 2/2, 112/112 after one code fix and four test fixes
  - [x] **S0.04b1** [Case] First part of `npm test`: pending deletion of `test/first-run-cases.test.js` and `modules/`; fixed `case-changed`, `case-scope`; found the V4 range bug (new `ranges` view option). `CHANGES.txt` is kept because `test/lab-ranges-c12.test.js` reads it (decide in S0.05)
  - [~] **S0.04b2** [Case] Fix the 13 failing tests in 11 files (list in Case IMPROVE_PLAN LOG). Split below; tick when a to f are done. Done when `npm test` has no failure on a throwaway database
    - [x] **S0.04b2a** [Case] `output-ui`: svg role is `group` for a run result (D08 openable points); test expectation updated. Done: `node --test test/output-ui.test.js` 34/34
    - [x] **S0.04b2b** [Case] `refranges-ui` (the page also uses `/api/lab-ranges/import`; test list updated) and `case-compare-ui` (fake DOM had no `window`, which the page now uses for `vrFlagCell`). Done: both files pass, 10/10
    - [x] **S0.04b2c** [Case] `connect-login`: the only match was the "project site" chip link in `index.html` (a plain anchor, `rel=noopener`, loads nothing); the test now exempts it, as `ui-shell` already does. Done: file passes 7/7
    - [x] **S0.04b2d** [Case] `import-sources`: the stub's async `query` returned a rejected promise for the COPY request that nobody awaited; the stub now throws at once, so the route falls back to safe mode as the test intends. Done: file passes 3/3
    - [x] **S0.04b2e** [Case] `llm-settings-ui`: tests the server-side AI settings form that Case TASKS.md A6 removed (settings are now browser-side, `llm-browser.js`, covered by `llm-browser-ui.test.js`). Fix is deletion, see b2f. Confirmed: the file is gone from main and `npm test` no longer lists it
    - [x] **S0.04b2f** [Case] `llm-send`, `llm-settings-route`, `llm-stub`: the modules `llm-send.js` and `llm-stub.js` were deleted on purpose in A6 (TASKS.md A6 lists these four test files for deletion; B1 says "left over from A6"). Delete `test/llm-send.test.js`, `test/llm-settings-route.test.js`, `test/llm-stub.test.js`, `test/llm-settings-ui.test.js`. Confirmed by `run tests`: the four files are gone from main, nothing references them, `npm test` shows no failure from them
    - [x] **S0.04b2g** [Owner] decided: yes to both. `permissions`: the seven `/api/lab-ranges*` and `/api/lab-units` routes need `app:access` (checked with `requiredPermission`), so POLICY kind `app`; `vendor`: `security.js` change accepted in `vendor-pin.json` with a reason. Done: `permissions` 3/3, `vendor` 7 pass 0 fail (Case `dfbe133`)
  - [x] **S0.04c** [Case] TASKS.md E5 and F4 tests. Both done (c1, c2)
    - [x] **S0.04c1** [Case] E5: edge cases for insight-prompt in new `test/insight-prompt-edge.test.js` (7 tests). Done: with `insight-prompt.test.js` 14/14 pass; E5 ticked in TASKS.md
    - [x] **S0.04c2** [Case] F4: fake-DOM test of the Saved outputs card in new `test/saved-outputs-ui.test.js` (5 tests). Done: 5/5 pass; a mutation check (delete without confirm, text changed) made 3 fail; F4 ticked in TASKS.md
- [x] **S0.05** [Case] IMPROVE_PLAN T16 (screenshots, docs) and the pending deletions in its SNAPSHOT. Split below; tick when a, b and c are done
  - [x] **S0.05a** [Case] Pending deletions: `test/first-run-cases.test.js`, `modules/`, `CHANGES.txt` removed; `test/lab-ranges-c12.test.js` now checks `DECISIONS.md` (CD-12) instead of `CHANGES.txt`. Done: that test and `lab-ranges-d`, `scaffold` pass (14/14)
  - [x] **S0.05b** [Case] T16 docs: README gained Import, drill-down, Saved outputs and Architecture sections (claims checked against `import-core.js`, `saved-outputs.js`, `case-drill.js`, the plan). Done: the three tests that read the README pass (with `lab-ranges-d`, 18/18)
  - [x] **S0.05c** [Case] T16 screenshots: header and Import tab at 1280px and 390px, light and dark, plus the source panel. Done: 8 images under `docs/screenshots/`, linked from the README (Screenshots section); T16 ticked in IMPROVE_PLAN
- [x] **S0.06** [Cohort] Run tests for disease rows E4, F5; then F4, G1 (DISEASE_MODULE tracker). Split below; tick when a, b and c are done
  - [x] **S0.06a** [Cohort] Run tests for E4 and F5. Done: `npm test` exit 0, `check:disease` 87/87, new `check:disease:v1` 4/4 (F5), E4 strip checked on a fake result set
  - [x] **S0.06b** [Cohort] F4: `disease-modules/ckd.json` added (data only), 7 `ckd_*` analytics in the catalog with no builder change. Done: `npm test` exit 0, `check:disease` 87/87, new `check:disease:ckd` 5/5. Two self-test lines that pinned the three-profile list were relaxed
  - [x] **S0.06c** [Cohort] G1: `docs/CASE_COHORT_PARITY.md` written and linked from the README. Same codes (all 15 drug classes checked by script) and core numbers; seven differences listed; 18 unused cohort thresholds found
- [x] **S0.07** [Cohort] `PLAN.md` checklist checked against the code: 6 of 7 lines ticked with evidence; "Final zip delivered" kept unticked (not applicable, owner decides). Two notes for the owner: `diseases.js` and `drop-disease-tables.sql` are still in the repo (unloaded, kept by rule R3); the optional "import old browser sessions" button was not built. `npm test` exit 0
- [x] **S0.08** [Market] Run `scripts/check-market.js` and CI. Done: clean run, see log
- [x] **S0.09** [Owner] Confirm D-01 to D-07 in MASTER_PLAN section 4 (EMR E0.2). Done: owner confirmed all seven on 2026-12-08; marked in MASTER_PLAN section 4 and `DECISIONS.md`
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts

## S1. Shared contracts and scaffold
- [x] **S1.01** [EMR] E0.1 repo scaffold, CI, README, DECISIONS, NOTICE, `.gitignore`. Done: GitHub Actions green on `82592e7` and `fccbe5c`
- [x] **S1.02** [EMR] E0.3 vendor case-app schema DDL, `mapResource`, UI tokens with provenance. Split into a, b, c; all done
  - [x] **S1.02a** [EMR] Vendor the feed DDL (`FHIR_TABLES`, `batchDdl` and helpers, Case `server.js` lines 44 to 79 at `0e569a3`) to `vendor/case-schema.js` with `vendor/vendor-pin.json`. Done: `test/vendor-schema.test.js` 5/5; a changed column (checked with `value NUMERIC` to `TEXT`) makes it fail
  - [x] **S1.02b** [EMR] Vendor `mapResource` and its helpers and `DEFS` (Case `server.js` lines 225 to 287 at `0e569a3`) to `vendor/case-map.js`, pinned. Done: `test/vendor-map.test.js` 8/8 (checksum, each resource type, the mapping traps, `DEFS` columns equal the vendored DDL); a planted change to the encounter class made 2 tests fail
  - [x] **S1.02c** [EMR] Vendor the UI tokens (Case `index.html` lines 8 and 9, the light and dark `:root` blocks, at `dfbe133`) to `vendor/ui-tokens.css`, pinned. Done: `test/vendor-tokens.test.js` 5/5 (checksum, plan colours, dark mode, AA contrast, nothing loaded from outside); a changed accent made it fail
- [x] **S1.03** [EMR] `contracts/coding-rules.json` from EMR PLAN section 3. Done: `contracts/coding-rules.json` (16 rules, ICD forbidden) and `contracts/coding-rules.examples.json` (17 valid, 17 wrong-system); `test/coding-rules.test.js` 7/7; a planted wrong primary system made it fail
- [x] **S1.04** [EMR] `contracts/integration.md`: EMR to VCF (`/suggest`, `/prefill`, `/extract`), EMR to VCC (`/signals`), feed rows. Done: request and response examples for each (VCF ones captured from VCF `5e44157`; `/signals` is proposed, not built); `test/integration-contract.test.js` 4/4
- [x] **S1.05** [EMR] Synthetic DM2 + HTN + fever Bundles shared by all repos (`contracts/fixtures/`). Done: four `collection` Bundles (`pt-dm2-a`, `pt-htn-b`, `pt-dm2htn-c`, `pt-fever-d`) and `index.json`; `test/fixtures.test.js` 9/9 (S1.03 rules, `mapResource`, example in integration.md)
- [~] **S1.06** [Market] Encyclopedia chunks 0.1, 0.2, 0.3 (audit, conventions, decisions D5 to D7). Split below; tick when a, b and c are done
  - [x] **S1.06a** [Market] Chunk 0.1: audit note `docs/ENCYCLOPEDIA_AUDIT.md`. Done: committed (Market `f341ceb`); counts read from `index.json` and `fhir/manifest.json` by script; plan section 11 row 0.1 ticked
  - [x] **S1.06b** [Market] Chunk 0.2: conventions file (folder layout for new artifact types, ID format, semantic versioning rules, naming). Done: `docs/CONVENTIONS.md` committed (Market `e06532d`); In force rules tested 6/6
  - [!] **S1.06c** [Owner] Chunk 0.3: record final choices for D5, D6, D7 in ENCYCLOPEDIA_PLAN section 2. Blocked on your answer. Prepared: Market `docs/DECISIONS_D5_D7.md` (recommends confirming all three). Done when: recorded as Confirmed
- [ ] **S1.07** [Market] Integration EMR-2 and EMR-3: confirm D2 wording and ICD-as-crosswalk

## S2. EMR core and terminology
- [x] **S2.01** [EMR] E1.1 schema `emr`, append-only triggers. Done: UPDATE, DELETE and TRUNCATE refused on a real PostgreSQL 16 (9/9); see log
- [x] **S2.02** [EMR] E1.2 auth, roles, audit. Split into a, b, c; all done
  - [x] **S2.02a** [EMR] Permission matrix: `src/auth/permissions.js` (`can`, `canAdmin`, five roles, 16 resource types, deny by default). Done: `test/permissions.test.js` 7/7 compares every cell with a hand-written table; two planted grants made it fail
  - [x] **S2.02b** [EMR] `emr.users` and `emr.sessions` migration (`0002_users_sessions.sql`), password hashing (`src/auth/password.js`, scrypt), login, session check, logout (`src/auth/accounts.js`). Done: `test/auth-db.test.js` 6/6 on PostgreSQL 16; wrong password, unknown user, switched-off account, expired and revoked sessions refused; four planted faults each made a test fail
  - [x] **S2.02c** [EMR] `emr.audit_log` (`0003_audit_log.sql`, append only, same trigger function as S2.01) and `src/auth/guard.js` (`authorize`, `authorizeAdmin`, `readAudit`). Done: `test/audit-db.test.js` 8/8 on PostgreSQL 16; all 400 role, action and type combinations leave one row each and agree with the matrix; UPDATE, DELETE and TRUNCATE refused; five planted faults each made a test fail
- [x] **S2.03** [EMR] E1.3 resource store with versions and validation. Split into a and b; both done
  - [x] **S2.03a** [EMR] Versioned store `src/store/resources.js`: `create`, `amend`, `markEnteredInError`, `get`, `history`, each through `guard.authorize`. Done: `test/resource-store-db.test.js` 7/7 on PostgreSQL 16; history of four versions in order; all 27 fixture resources stored and read back equal; six planted faults each made a test fail
  - [x] **S2.03b** [EMR] Content validation before a write: `src/store/validate.js` (pure; required fields, allowed status values, dates, numbers, coded fields for the 16 types) wired into `create` and `amend`; `create` also needs an existing Patient that was not entered in error. Done: `test/validate.test.js` 9/9 and `test/resource-validation-db.test.js` 6/6; a Condition with no code, an Observation with a bad status and an unknown patient are each refused and store nothing; all 27 fixtures pass; eight planted faults each made a test fail. Coding-system rules stay in S2.05
- [x] **S2.04** [EMR] E2.1 terminology demo subset and search. Split into a and b (it spans data and a module); tick when both are done
  - [x] **S2.04a** [EMR] Demo data `terminology/demo-subset.json` (14 SNOMED CT, LOINC and RxNorm concepts: the VCF demo subset plus every other coding the S1.05 fixtures use; status unverified). Done: `test/terminology-demo-data.test.js` 6/6 (header, no duplicates, only the three systems and no ICD, every fixture coding present, code shapes, DM2/HTN/fever synonyms); removing one concept made it fail
  - [x] **S2.04b** [EMR] Search module `src/terminology/index.js`: `lookup(system, code)` (also `system|code`), ranked `search(text, {system, limit})`, `demo()`, errors for an unknown system (ICD named as refused, E-06); adapted from VCF `src/terminology/index.js`, no RF2 loader (that is S2.06). Done: `test/terminology.test.js` 8/8 (lookup by pair and id, synonyms, ranking, system filter, limit, copies, ICD refused with its own error code); two planted faults (no system check; exact match ranked low) each made a test fail
- [ ] **S2.05** [EMR] E2.3 coding-rule validator
- [ ] **S2.06** [EMR] E2.2 loaders for RF2, LOINC, RxNorm

## S3. Feed to the two analytics apps
- [ ] **S3.01** [EMR] E3.0 seeded synthetic patients through the resource store
- [ ] **S3.02** [EMR] E3.1 outbox and projector (nine tables)
- [ ] **S3.03** [EMR] E3.2 de-identifier allow-list
- [ ] **S3.04** [EMR] E3.3 rebuild, grants, entered-in-error, BP component rows
- [ ] **S3.05** [Case] Integration EMR-1, EMR-2, EMR-3 (reserve `emr`, EMR-shaped rows, read-only role)
- [ ] **S3.06** [Cohort] Integration EMR-1, EMR-2, EMR-3
- [ ] **S3.07** [EMR] E3.4 open scope `batch:emr` in the case app and run a cohort

## S4. EMR clinical screens
- [ ] **S4.01** [EMR] E4.1 app shell and Patients
- [ ] **S4.02** [EMR] E4.2 chart and problems
- [ ] **S4.03** [EMR] E4.3 allergies and medications
- [ ] **S4.04** [EMR] E4.4 encounters and vitals
- [ ] **S4.05** [EMR] E4.5 lab orders, results, acknowledgement
- [ ] **S4.06** [EMR] E4.6 procedures, immunizations, notes
- [ ] **S4.07** [EMR] E4.7 coding queue and formulary

## S5. Forms from VCF
- [ ] **S5.01** [VCF] T-110 full test run, KNOWN-LIMITS
- [ ] **S5.02** [Owner] Review the three demo relationships and forms (named reviewer, evidence)
- [ ] **S5.03** [VCF] T-111 tag and first released package; integration EMR-4
- [ ] **S5.04** [VCF] Integration EMR-2 contract test with the S1.05 Bundles
- [ ] **S5.05** [VCF] Integration EMR-1 shared UI
- [ ] **S5.06** [EMR] E5.1 suggest and prefill proxy
- [ ] **S5.07** [EMR] E5.2 fill, extract, review, save with Provenance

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

## Log
| Date | Row | Result |
|---|---|---|
| 2026-12-08 | plan | Programme written; no row started |
| 2026-12-08 | S0.01 | Passed: VCF `npm test` 34/34 after two fixes; builder and mapper UI-CHECK passed in headless Chromium |
| 2026-12-08 | S0.02 | Partly passed: three LLM selftests pass; Fill UI-CHECK 1-14 and AI settings (no key) pass in headless Chromium; real-key steps open for the owner |
| 2026-12-08 | S0.03 | Passed: VCC `npm test` 9 selftests, 0 failed (also with a real Marketplace clone, commit 7c98b05); baseline in VCC `CHANGES.md` |
| 2026-12-08 | S0.04a | Passed: smoke 72/0, drill-real-db 2/2, 13 test files 112/112 on PostgreSQL 16. Real bug found: V4 of chronic-control and what-changed read the source range without the text option (HTTP 500); fixed in `case-catalog.js`. Owner to confirm the fix. `npm test` still has 16 failures: S0.04b |
| 2026-12-08 | S0.04b1 | Partly: `npm test` 1415 tests, 13 fail in 11 files (was 16 in 14). Better fix for the V4 range bug: view option `ranges` (range and flag only, no free text) instead of `text`. Rest is S0.04b2 |
| 2026-12-08 | S0.04b2 | Split into a to g (13 failures: 6 need no decision, 2 need the owner). S0.04b2a done: `output-ui` 34/34; the code was right (D08 group role), the test was stale |
| 2026-12-08 | S0.04b2b | Passed: `refranges-ui` and `case-compare-ui` 10/10. Both were stale tests (new import route; `window` missing in the fake DOM); no code change |
| 2026-12-08 | S0.04b2c | Passed: `connect-login` 7/7. Stale test (project-site link added later); no code change |
| 2026-12-08 | S0.04b2d | Passed: `import-sources` 3/3. Test stub fixed (sync throw on COPY); no code change |
| 2026-12-08 | S0.04b2e/f | Found: the 4 LLM test files test server LLM code that A6 deleted on purpose; they are leftovers. Fix is deleting them (list delivered). Not run; `run tests` confirms |
| 2026-12-08 | S0.04c1 | Passed: E5 edge-case test added, 14/14 with the existing insight-prompt tests; no code bug found. F4 is S0.04c2 |
| 2026-12-08 | S0.04c2 | Passed: F4 UI test 5/5; fails when the page code is broken (checked). S0.04c done. S0.04 stays `[~]` until S0.04b2g (owner decisions) and a `run tests` confirm b2e/f |
| 2026-12-08 | S0.05a | Passed and pushed: stray files deleted in Case (commit on main); C12 test fixed; 14/14. S0.05 split into a, b, c |
| 2026-12-08 | S0.05b | Passed and pushed: README sections added. Also fixed my S0.05a push, which had left `lab-ranges-c12` reading the deleted `CHANGES.txt` on main (test and plan edits had not been committed) |
| 2026-12-08 | S0.05c | Passed and pushed: 8 screenshots (Import tab and source panel, 1280px and 390px, light and dark) taken from the running app on a throwaway PostgreSQL 16 with the demo pack; no page errors; README Screenshots section added; `about-ui`, `lab-ranges-d`, `lab-ranges-c12`, `scaffold` pass (18/18). T16 ticked, S0.05 done |
| 2026-12-08 | S0.06a | Passed and pushed: Cohort `npm test` exit 0; `check:disease` 87/87 on PGlite; new `disease-v1-check.js` 4/4 proves F5 (V1 text mode); E4 strip run on a fake result set (not in a browser). No code bug. S0.06 split into a, b, c |
| 2026-12-08 | S0.06b | Passed and pushed: `ckd.json` loads with no builder change; self-test count pins fixed (test change only); ckd checked on planted patients. Left open: HOW_TO step 6 (CKD playbook in `index.html`, so it shows under "Other analytics") and `check:disease:e2e` reporting 4 V1 problems because the script registers without the text helpers (older than this row). Neither is scheduled |
| 2026-12-08 | S0.06c | Passed and pushed: Cohort `docs/CASE_COHORT_PARITY.md`. Findings for later rows: 3 differences change a number for the same patient (HbA1c band edge at 9.0; per-patient vs fixed HbA1c target; BP stage by either reading vs systolic only); 18 profile thresholds are read by no cohort analytic. S0.06 done |
| 2026-12-08 | S0.07 | Passed and pushed: Cohort `PLAN.md` checklist ticked line by line with code evidence (sessions table is `saved_sessions`; drill-down, chat and disease examples all present and self-tested). Left for the owner: delete or keep `diseases.js`; drop or tick "Final zip delivered" |
| 2026-12-08 | S0.08 | Passed: Marketplace at 7c98b05 with CCIS pinned at 590dd54. `node --test test/*.test.js` 68 pass, 0 fail, 1 skip (the STUDIO_DIR byte-equal check, skipped by design when STUDIO_DIR is unset); `build-catalog.js --check` passed; `check-market.js --ccis` passed. GitHub Actions CI on main: both runs at 7c98b05 completed with success. No code change in Marketplace |
| 2026-12-08 | S1.01 | Built: `package.json` (`npm test` = `node --test`), `.gitignore`, README, `DECISIONS.md` (E-01 to E-10, statuses as in PLAN, nothing newly confirmed), `NOTICE.md`, `test/scaffold.test.js` 6/6 locally; workflow file `program/pending/ci.yml` (the push of `.github/workflows/ci.yml` was refused: token lacks `workflow` scope). Not yet `[x]`: needs the file moved and a green CI run |
| 2026-12-08 | run tests | Case main `9e8ba18`: `npm test` 1421 tests, 1372 pass, 2 fail, 47 skipped (no PostgreSQL in this session, so database tests skipped; not proven here). The 2 failures are exactly S0.04b2g: `permissions` (POLICY lacks the lab-ranges and lab-units routes) and `vendor` (vendor-pin.json). S0.04b2e and S0.04b2f confirmed `[x]`. S1.01 still `[~]`: `.github/workflows/` is not in the repo and Actions has no runs; `npm test` passes 6/6 locally. S0.02 still waits for the owner's real-key run |
| 2026-12-08 | S1.01 | Passed: workflow moved to `.github/workflows/ci.yml` (token now has `workflow` scope); Actions runs on `82592e7` and `fccbe5c` both success; `test/scaffold.test.js` 6/6. `program/pending/` is now empty |
| 2026-12-08 | S0.04b2g | Passed and pushed: owner said yes to both. Case `dfbe133`: 7 lab-range and lab-unit routes added to POLICY as `app`; `security.js` accepted in `vendor-pin.json`. `permissions` 3/3; `vendor` 0 fail; full Case `npm test` 1421 tests, 1374 pass, 0 fail, 47 skipped. This session has no PostgreSQL (install failed), so the skipped database tests are not proven. S0.04b2 stays `[~]` until a run on a throwaway PostgreSQL |
| 2026-12-08 | S1.02a | Passed: S1.02 split into a, b, c (three tasks). a: Case feed DDL vendored verbatim (lines 44 to 79 at `0e569a3`, unchanged at Case main `dfbe133`) with sha256 pin; `test/vendor-schema.test.js` 5/5 locally (nine `fhir_*_emr` tables, exact columns, unique `fhir_resource_id`, indexes); a planted column change made it fail. Ran only this test, not the whole suite |
| 2026-12-08 | S0.09 | Done: owner said "Confirm"; D-01 to D-07 marked Confirmed in MASTER_PLAN section 4; `DECISIONS.md` E-01, E-04, E-05, E-06, E-07, E-08 now Confirmed (E-02 and E-10 were not part of this row and stay Assumed). Repo tests 11/11 |
| 2026-12-08 | S1.02b | Passed: `mapResource` vendored verbatim with a sha256 pin; 8/8 locally, repo tests 19/19. Findings the projector (E3.2) must handle, confirmed by test: a component-only blood pressure has no value (derived component rows needed); `medicationReference` gives no code; an allergy with no display and no text loses its code; patient `patient_id` is the resource id. S1.02c (UI tokens) is next |
| 2026-12-08 | S1.02c | Passed: UI tokens vendored verbatim (Case `index.html` lines 8 and 9 at `dfbe133`) with sha256 pin; 5/5 locally, repo tests 24/24. Light and dark pass WCAG AA for text, muted, button and accent on panel. The Case app has no manual light/dark switch (dark follows the system setting only). S1.02 done |
| 2026-12-08 | S1.03 | Passed: coding rules from PLAN section 3 written as data with examples; 7/7 locally, repo tests 31/31. The test uses a small reference reader of the rules; the real validator is S2.05 and must agree with the examples file. Open for the owner: the local code system is a placeholder prefix `urn:vibe-rounds:local:` (PLAN says only "local"); allergy substance accepts RxNorm or SNOMED CT first but the drug-versus-other split (E-05) needs a substance class, left to S2.05; the example codes are illustrative and only the system is checked |
| 2026-12-08 | S1.04 | Passed: integration contracts written; repo tests 35/35. Open: the `/signals` envelope and `ingestion_batch_id` = `emr` are proposals made in this row; VCC T-070 (S6.11) must follow or change the envelope. The EMR must always send `asOf`, because VCF defaults to the UTC date |
| 2026-12-08 | S1.05 | Passed: four synthetic Bundles in `contracts/fixtures/` (DM2, HTN, DM2+HTN with a penicillin allergy, fever), 29 KB in all, fixed dates, every resource tagged `synthetic`. `test/fixtures.test.js` 9/9, repo tests 44/44. All 37 coded elements pass `coding-rules.json`; a planted ICD or wrong system is refused; each resource maps with `mapResource` to its own patient; `pt-dm2-a` equals the `/suggest` example in integration.md. Kept on purpose for the projector (S3.02): the blood pressure panels have components only (no value). Codes are real codes but only the system is checked (same note as S1.03); no clinician has reviewed them. VCF (S5.04), VCC (S6.04), Case and Cohort should read these files, not make their own |
| 2026-12-08 | S1.06a | Passed and pushed: S1.06 split into a, b, c (three chunks). a: audit note in Market `docs/ENCYCLOPEDIA_AUDIT.md` (commit `f341ceb`). Facts: 28 entries, all `draft`, all validation passed; 5 pathways, 12 elements, 10 analytics packages, 1 element group; no `index.sig.json`; `fhir/` is 9 byte-copied files with a manifest and is not in `index.json`; no terminology package (M-002). Market tests 41 pass, 0 fail, 28 skipped (no CCIS checkout here), `build-catalog --check` passed. Not opened: the Studio, EMR Enhancer and CCIS repos, so how they consume is taken from Market's own docs. Small README mismatch noted for 0.2 (Status counts 22 ecosystem entries, then says 28) |
| 2026-12-08 | S1.06b | Passed and pushed: Market `docs/CONVENTIONS.md` and `test/conventions.test.js` (commit `e06532d`). Each rule is marked In force (true of all 28 entries, tested: id pattern, families listed in `catalog-config.json`, MAJOR.MINOR.PATCH, path layout, exact-version dependencies, checksum form; 6/6) or Proposed (new `encyclopedia/` folder with its own index so `ccis-market/1` is untouched; version bump table; no terminology code inside an id). Market suite 47 pass, 0 fail, 28 skipped (no CCIS checkout), catalog check passed. Four open questions are listed in section 6, the first (does the new element extend `contextual-element` or live apart) must be answered with D5 to D7 in S1.06c. README Status wording mismatch still not fixed |
| 2026-12-08 | S1.06c | Prepared, waiting for the owner: Market `docs/DECISIONS_D5_D7.md` (options, recommendation and paste-ready wording for D5, D6, D7, plus the extend-or-own-type choice from CONVENTIONS section 6). Evidence from a script run: 12 element sets with 45 fields; the 24 coded ones use only `local` (19) and `ccis-demo` (5), no SNOMED CT, LOINC or RxNorm yet. Recommendation: confirm all three, new elements as their own type. Nothing marked Confirmed. Also corrected my S1.06b note: index `standard` is 0.1.0 for all entries, but 22 files say 0.2.0 (added as open item 5). Market suite 47 pass, 0 fail, 28 skipped (no CCIS checkout) |
| 2026-12-08 | S2.01 | Passed on a real PostgreSQL 16.16 (installed in this session with `apt-get update` then `apt-get install postgresql`; earlier sessions' install failed because the package list was not updated). `migrations/0001_emr_core.sql` (schema `emr`, `emr.resource`, `emr.current`, version and append-only triggers), `src/db/migrate.js` (ordered, one transaction per file, sha256 recorded, a changed applied file refused), `test/emr-core-db.test.js` 9/9: UPDATE, DELETE and TRUNCATE CASCADE refused (SQLSTATE 23001; plain TRUNCATE is refused by the foreign key), versions with no gap or repeat, two writers race (one wins), entered-in-error as a new version, record checks, all 25 fixture resources stored. Two mutation checks: removing the append-only triggers fails test 4, removing the version trigger fails test 5. Full suite 53/53 with the database, 44 pass and 9 skipped without it. `pg` added (lock file committed); the test needs `EMR_TEST_ADMIN_URL`. CI changed to run `npm ci` and a `postgres:16` service; not yet seen green. Choices to review: record `status` is only `active` or `entered-in-error`; a Practitioner or Organization has no `patient_id`; `emr.current` holds the latest version's header fields, no search columns beyond patient, type and status (E1.3 and E2 may add by new migration). Not built here, by design: `users`, `sessions`, `audit_log` (S2.02), `outbox` (S3.02), `patient_identity` (S3.03), `form_capture` (S5.07). The table owner can still drop a trigger; roles and grants are S2.02, review S8.14 |
| 2026-12-08 | S2.02a | Passed: S2.02 split into a, b, c. a: permission matrix as data plus `can(role, action, type)`; deny by default (unknown role, action or type, and `__proto__`); the matrix is frozen. Choices to review (proposals, no clinician has reviewed them): the admin reads no clinical record and only the admin keeps Practitioner and Organization; a nurse records care, vitals and allergies but does not diagnose, order or prescribe; lab staff read Patient, Observation, DiagnosticReport and ServiceRequest and write results only; only a doctor acknowledges a result; Provenance can be added but never changed; there is no delete action. Limit: a type-level matrix cannot tell a vital sign from a lab result (both are Observation); a category rule would be a later row. `test/permissions.test.js` 7/7; repo tests 51 pass, 0 fail, 9 skipped (no PostgreSQL in this session, so S2.01 tests not re-run) |
| 2026-12-08 | S2.02b | Passed on a real PostgreSQL 16 (installed again with `apt-get update` then `apt-get install postgresql`, started with `pg_ctlcluster 16 main start`). `migrations/0002_users_sessions.sql`: `emr.users` (role limited to the five roles, user name lower case, unique) and `emr.sessions` (only the SHA-256 of the token is stored; expiry and revoke columns). Passwords: scrypt N=16384, r=8, p=1, 16-byte salt, minimum 10 characters, stored as `scrypt$N$r$p$salt$hash` so the cost can change later. Unknown user and wrong password give one identical error, and an unknown user still costs one hash check. Session ends when it expires, is revoked, or the account is switched off. `test/auth-db.test.js` 6/6; two numbers in the S2.01 test (migration count 2, table list) updated because the new migration is now applied. Full suite 66/66 with the database; 52 pass and 14 skipped without it. Mutation checks: ignoring expiry, ignoring revoke, skipping the password check and ignoring `active` each failed a test. Not done, left for S8.14: lockout after repeated failures, rate limiting, password change, HTTP cookie handling (no HTTP layer yet), session extension. The role list is written twice (SQL check and `permissions.js`); a test keeps the two equal only through `createUser`, so a new role needs a new migration |
| 2026-12-08 | S2.02c | Passed on a real PostgreSQL 16 (installed with `apt-get update` then `apt-get install postgresql`, started with `pg_ctlcluster 16 main start`). `migrations/0003_audit_log.sql`: `emr.audit_log` with user, role, action, resource type and id, patient id, outcome (allowed or refused) and reason; ids and codes only, no clinical content; no foreign key to users, so the log outlives account changes. `src/auth/guard.js`: `authorize` (matrix) and `authorizeAdmin` write the row first and then answer; if the row cannot be written the call fails (fail closed, tested without a database). `readAudit` needs `audit.read` and is itself audited. A bug found by the tests and fixed: `pg` returns a bigint id as a string, so the first version wrote a null user id for every signed-in user. `test/audit-db.test.js` 8/8; three numbers in the S2.01 and S2.02b tests updated for the new migration. Full suite 74/74 with the database; 53 pass and 21 skipped without it. Limits: a refusal's row is lost if the caller wraps the check in a transaction that rolls back (comment in `guard.js`; call it before BEGIN or on its own connection); the table owner can still drop a trigger (S8.14); sign-in and sign-out are not audited yet (S2.02b functions do not call the log); nothing calls `authorize` yet because the API arrives with S2.03 and S4 |
| 2026-12-08 | S2.03a | Passed on a real PostgreSQL 16 (`apt-get update`, `apt-get install postgresql`, `pg_ctlcluster 16 main start`). S2.03 split into a and b. a: `src/store/resources.js` with `create`, `amend` (optional `expectedVersion` against lost updates), `markEnteredInError` (new version, same content, record status entered-in-error), `get`, `history`. Each call asks `guard.authorize` first, so each leaves an audit row with the patient id; each write is its own transaction. Rules: a record cannot be amended after entered-in-error, cannot move to another patient, cannot be created twice; `meta.versionId` is stamped, other `meta` kept; the input object is never changed; a refused read is reported before "not found", so a role cannot learn whether a record exists. Two writers of one record: one wins, the other gets `ConflictError` (tested on two connections). The patient is taken from `subject`, `patient`, or the first target of a Provenance. `test/resource-store-db.test.js` 7/7; full suite 81/81 with the database, 53 pass and 28 skipped without it. Correction: the fixtures hold 27 resources, not 25 (the S2.01 test only asserted at least 25); the new test checks 27 against the data. Not done: content checks and that the patient exists (S2.03b); search by patient and type, paging (S4 needs it); nothing yet turns these errors into HTTP codes |
| 2026-12-08 | S2.03b | Passed on a real PostgreSQL 16. `src/store/validate.js` returns a list of plain-words problems (all at once, each starting with the type) and never throws. Rules for all 16 types of the permission matrix: required fields, allowed status and intent values (FHIR R4 lists), `Encounter.class` as a Coding, a code needs a coding with a system and a code, `valueQuantity.value` must be a finite number, each blood pressure component needs its own code and value, dates must exist on the calendar (`2026-02-30` refused; time zone optional because the fixtures have none), an Encounter period cannot end before it starts. `ValidationError.problems` carries the list. The store now refuses a record whose Patient does not exist or was entered in error (create only; an amendment cannot change the patient). Marking entered-in-error does not re-validate, so an old record can always be retired (tested with a legacy row). Tests: `validate.test.js` 9/9 (no database), `resource-validation-db.test.js` 6/6; the generic test removes every key of the smallest resource of each type and checks against a hand-written list which removals must be refused. Full suite 97/97 with the database, 63 pass and 34 skipped without it. Limits: this is a small EMR rule set, not full FHIR R4 validation (no cardinality, no value-set binding, no unknown-field check); an allowed audit row is already written when validation then refuses the content (the row means permission was granted, not that the write happened); the patient check and the insert are not one transaction, so a Patient marked in error in between is not caught (S8.14); whether a coding system is the right one for its field is S2.05 |
| 2026-12-08 | S2.04a | Passed: S2.04 split into a and b (data, then module). a: `terminology/demo-subset.json`, 14 concepts, written from the VCF demo subset (10 concepts, VCF shallow clone of 2026-12-08) plus four the fixtures need (skin rash, heart rate, penicillin G, acetaminophen). `test/terminology-demo-data.test.js` 6/6; a planted removal of the penicillin concept made the fixture-coverage test fail. Limits: all codes and displays are from memory of the public systems and unverified (status unverified in the module, S2.04b); fixture displays differ slightly from the subset displays (for example \"metformin\" and \"Metformin\"), only system and code are compared. Ran only this test file, not the whole suite |
| 2026-12-08 | housekeeping | All commits in EMR now authored by avi33tbtt (history rewritten, force-pushed; old hashes changed). Case (`dfbe133`, was `e6549d2`) and Enhancer histories rewritten the same way for five commits made as `avinash` or `claude`. Hashes quoted in this tracker, `PLAN.md` and `vendor/vendor-pin.json` updated to the new ones; vendored file contents unchanged. Other repos may still quote old Case hashes |
| 2026-12-08 | S2.04b | Passed: `src/terminology/index.js` (`lookup`, `search`, `demo`, `makeCatalog`, `TerminologyError`), adapted from VCF without the RF2 loader (S2.06). Systems come from `contracts/coding-rules.json`; ICD gives error code `forbidden-system` (E-06), any other unknown system `unknown-system`. Ranking: exact term 100, prefix 80, all words as prefixes 60, substring 40, then display and code order. All 14 concepts are status `unverified`. `test/terminology.test.js` 8/8; with `terminology-demo-data` 14/14. S2.04 done. Limit: search is a linear scan, fine for a demo subset, not for a full SNOMED CT release (S2.06 must decide on an index or database table) |
