# Tracker MAIN (task list: only work still to do)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08. Split into main and archive 2026-12-10.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

**Read order for a session:** `ARCHITECTURE.md` (small) -> this file -> only the repo files the row names. Do **not** read `TRACKER_ARCHIVE.md` unless asked.

**Archive rule:** finished rows live in `TRACKER_ARCHIVE.md`. Move rows there in one batch after about 5 rows turn `[x]` (or at a stage end), not every task. Until then, keep a finished row here, one line.

## Progress
| Stage | Done / total | File |
|---|---|---|
| S0 Baseline: prove what exists, decide what is open | 8 / 10 | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S1 Shared contracts and scaffold | 7 / 7 | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 6 / 6 | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 11 / 11 | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 8 / 8 | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 14 / 17 | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 23 / 23 | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 9 / 12 | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 8 / 15 | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles (ON HOLD) | 0 / 2 | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem (ON HOLD) | 0 / 3 | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide (ON HOLD) | 0 / 1 | [stages/S11-user-guide.md](stages/S11-user-guide.md) |

**Next row: S8.15h** (blocked: needs a final `run tests` on all repos and the owner signing the Marketplace release; the `[~]` rows S8.15a to g wait for that run) (S8.12 is done except S8.12b, which waits for its browser check; S8.04c, S8.05, S8.06 and S8.07a wait for tests, apart from the one drawn-picture look done today; S8.09 is yours; S5.12c and S5.12d wait for your decision on the relation format; S7.10c waits for your review answers; S7.09e waits for your decision, see S8.11b). S0.02 waits for your OpenRouter key run.

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] T-100a/b, T-101 wait for [Owner] real OpenRouter key run (UI-CHECK AI settings 4, 12-28)
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts

## S3. Feed to the two analytics apps

## S4. EMR clinical screens

## S5. Forms from VCF
- [!] **S5.02** [Owner] Review the three demo relationships and forms (named reviewer, evidence). Prepared 2026-12-09: `docs/REVIEW_S5_02.md`. Blocked on your answers. Found: only two relationship drafts exist (fever, DM2); HTN to Blood pressure has none Since S5.09 (2026-12-10) VCF serves these links from slices, so review them in the Marketplace relation sets (`core.fever-relations`, `dm.hba1c-relations`), not in VCF's old files
- [!] **S5.03** [VCF] T-111 tag and first released package; integration EMR-4. Blocked on S5.02: `releasePackage` refuses proposed or draft relationships and a form needs a named reviewer, and nothing here may be marked reviewed on the owner's behalf. D-11 (2026-12-10): VCF no longer releases relationships; rescope this row to forms only in S5.09d4b5 Rescoped 2026-12-10 (S5.09d4b5): forms only, since VCF packages and exports hold no relationships.
Owner 2026-12-10: VCF recommends (1) contextual elements (fever -> temperature), (2) pathways (fever -> 6 hourly fever charting), (3) case app analytics and (4) cohort app analytics (diabetes or hypertension -> that module). Only what an admin has activated in VCF is recommended. The connectome shows the whole encyclopedia; VCF shows only what is implemented.
- [ ] **S5.12** [Market] Draft relations for pathways, case modules and cohort modules (fever, diabetes, hypertension), as far as the relation format allows; needs S7.11 for the fever pathway. Split first
  - Sized 2026-12-11 (Market `scripts/relation-schema.js`): a `signals` relation goes from element or group to **pathway or element only**; `analytics-spec` is allowed only as the start of `requires`; there is no kind for a Cohort disease module; and `check-relations.js` resolves a `pathway` end only to `index.json` entries of type `pathway`, not to encyclopedia trajectories (so `core.fever-trajectory` cannot be an end yet). Split into a to d; tick when all are done
  - [ ] **S5.12c** [Market] Diabetes or hypertension signals a Case analytic. The format cannot say it: needs `signals` element to `analytics-spec` in `relation-schema.js`, `check-relations.js`, and VCF `to-slice.js` (it reports unknown kinds as left out). **Owner decision**: extend the format this way? Then size S per repo
  - [ ] **S5.12d** [Market] Diabetes or hypertension signals a Cohort module. The format has no kind for a disease module. **Owner decision**: add a kind `module` (ends = `index.json` `disease-module` entries)? Then size S per repo
  - (finished sub-rows S5.12b are in TRACKER_ARCHIVE.md, batch 2026-12-11)

## S6. Signals from VCC-FHIR
Owner 2026-12-10: only VCF suggests to the EMR. The connectome only shows content to analysts and builders.

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [ ] **S7.07** [Market] Publish released VCF forms under `fhir/` (owner 2026-12-10: released only; nothing from VCC). Tick when b and c are done
  - [!] **S7.07b** [Market] Released VCF forms only into `fhir/vcf/`: import script separate from `import-fhir.js`, byte-for-byte, manifest with source commit and sha256, `--check`. Blocked on S5.02, then S5.03. Done when: a package imports, checksums verify
  - [!] **S7.07c** [Market] Catalog and `check-market.js` read the new `fhir/vcf/` section (no unlisted or changed file). Blocked on S7.07b. Done when: tests with planted faults pass
- [ ] **S7.09** [Market] Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side). Sized 2026-12-11: more than one repo and module, so split into a to e; tick when all are done. 7.1 (Studio shows Channel A suggestions) is the CCIS side, so it has no row here; **Owner**: confirm 7.1 is out of this programme
  - [ ] **S7.09e** [Market] 7.4 external connector (CDS Hooks / FHIR API). **Owner decision**: VCF already serves CDS Hooks and `/suggest` (S5), and VCC T-081 is CDS Hooks (S8.11). Drop this row, or say what a Marketplace connector adds
- [ ] **S7.10** [Market] Encyclopedia 8.1 to 8.4 slice, end to end, clinical review, gaps. Sized 2026-12-11: four plan chunks, and 8.1 alone is about 10 new elements plus relations; split into a to d; tick when all are done. Done when: gap list
  - [!] **S7.10c** [Owner] 8.3 clinical review of the slice content. Prepared 2026-12-11: `docs/REVIEW_S7_10c.md` (12 new and 7 older coded elements with code, unit, range and crosswalks; the 14 slice relations; questions on LDL, eGFR and UACR variants and units). Blocked on your answers; nothing is marked reviewed on your behalf. Done when: reviewed status set by a named reviewer

## S8. Visual Connectome explorer, interoperability, hardening, release
- [ ] **S8.04** [VCC] T-077 **visual graph canvas** (Cytoscape.js vendored, no CDN). Sized 2026-12-11: vendoring with provenance, the canvas, and the cap with filters are three jobs, so split into a to c; tick when all are done. Done when: HbA1c-style search (LOINC 4548-4), expand, filters and review toggle change the picture; cap notice on a large expansion
  - [~] **S8.04c** [VCC] Cap (40, "N more hidden", Show 40 more), Reviewed only / Show all, edge class boxes and graph/list toggle on `graph.html`. VCC `34740a6`; selftest ok; UI-CHECK 27 to 33 pass on the real build in no-canvas mode (drawn picture not seen). Only structural edges exist in the build, so other edge classes were not exercised
  - (finished sub-rows S8.04a, S8.04b are in TRACKER_ARCHIVE.md, batch 2026-12-11)
- [~] **S8.05** [VCC] T-078 detail panel and version history. VCC `80fc73a`: `GET /graph/detail` and a panel for concepts, packages and edges; explorer selftest covers a concept, a package, a structural and a reviewed-clinical edge; UI-CHECK 34 to 39 pass in no-canvas mode (no reviewed-clinical edge in the real build: its panel was checked with a mocked response). History is the build plus what the last Update changed: only the last diff is stored
- [~] **S8.06** [VCC] T-079 four browsing modes: global, concept, pathway, analytics. Sized 2026-12-11: four modes on one page is over size S, so split into a to c; tick when all are done. Done when: each mode works in a browser
  - [~] **S8.06a** [VCC] Mode switcher on `graph.html`; Global overview (concepts, pathways, case analytics, cohort analytics, other CCIS content; review toggle); the existing search and expand view is the Concept explorer. VCC `18fc1ee`; app selftest ok; UI-CHECK 40 to 45 pass at 1280 and 390 in no-canvas mode (drawn picture not seen)
  - [~] **S8.06b** [VCC] Pathway explorer mode. VCC `b70edff`; UI-CHECK 46 to 51 pass on `dm2-comprehensive` and `htn-comprehensive` (no-canvas mode). The build holds no monitoring links, and only 2 of 11 DM2 and 2 of 10 HTN analytics link to any concept
  - [~] **S8.06c** [VCC] Analytics explorer mode. VCC `d443230`; UI-CHECK 52 to 57 pass on a case and a cohort analytic (no-canvas mode). `cohort-dm2-control` links to no pathway
- [~] **S8.07** [VCC] T-079b shortest path and subgraph export. Sized 2026-12-11: two jobs, split into a and b; tick when both are done
  - [~] **S8.07a** [VCC] Shortest path between two selected nodes, drawn and listed with edge classes. VCC `354e512`; explorer path selftest; UI-CHECK 58 to 60 pass (no-canvas mode, drawn path not seen)
  - (finished sub-rows S8.07b are in TRACKER_ARCHIVE.md, batch 2026-12-11)
- [ ] **S8.09** [Owner] Browse the connectome yourself: DM2 and HTN, all four modes, `Reviewed only` and `Show all`
- [ ] **S8.12** [EMR] E7.1 FHIR export and staged import (plan: identified, permission-gated, audited export; import only through a review staging step). Sized 2026-12-11: four jobs, split into a to d; tick when all are done. Done when: round trip
  - [x] **S8.12a** [EMR] `GET /api/patients/:id/fhir-export`: the whole chart (all 14 clinical types, latest version, entered-in-error left out) as a downloaded `collection` Bundle; doctor only (`chart.export`, one audit row, refusals too; the nurse may take the 4-type case file but not this). EMR `src/server/fhir-export.js`; tested 2026-12-11 on PostgreSQL: `test/fhir-export-db.test.js` 4/4 (types beyond the four, entered-in-error left out, other patient's records absent, 403 and 401, audit rows, 404, 400), permission and auth tests 23/23. No screen yet (b)
  - [~] **S8.12b** [EMR] "Download chart (FHIR)" button on an opened chart, doctor only. `public/chart-export.js`, `public/index.html`; browser check `test/browser/chart-export.check.py` written, **not run** (no PostgreSQL or Playwright here). Done when: the downloaded file equals the route's Bundle; a nurse does not see the button
  - [x] **S8.12c** [EMR] Staged import, part 1: a staging table (migration) and `POST /api/import/stage` that takes a FHIR Bundle, checks every resource with the coding rules and the store's validation, and holds it as staged, not as records. Nothing reaches the chart. Done when: a good Bundle is staged, a bad one is refused with the reasons, no record is created
    - Sized 2026-12-11: migration, permission and audit, checker, route and DB tests are over size S. Split into c1 to c3; tick c when all are done
    - [x] **S8.12c1** [EMR] Bundle checker, pure: `src/import/check-bundle.js` (collection Bundle, chart types only, one Patient, each resource through `validate` and the coding rules with `onImport`, every fault listed with its entry, a text-only code is listed as unmapped and refused where validate requires a coding). `test/import-check-bundle.test.js` 5/5 run 2026-12-11, no database
    - [x] **S8.12c2** [EMR] Staging table: migration `0009_import_staging.sql` (`emr.import_batch`, `emr.import_item`; a staged resource never changes, an item is decided once with who and when, no delete) and `src/store/import-staging.js` (`stage`, `items`). `test/import-staging-db.test.js` 4/4 on PostgreSQL 2026-12-11: items held, nothing in `emr.resource`, `emr.current` or the outbox, bad Bundle stores nothing, rollback, protection. Older tests that count migrations and tables updated (emr-core-db, auth-db, outbox-db), 43/43
    - [x] **S8.12c3** [EMR] `POST /api/import/stage` (`src/server/import-stage.js`, wired in `scripts/serve.js`; `chart.import`, doctor only, one audit row per call, refusals too, role checked before the file). A good Bundle: 201 and staged; a bad one: 400 with every reason and nothing stored. `test/import-stage-db.test.js` 3/3 on PostgreSQL 2026-12-11 (no record, outbox or feed row created; nurse, viewer, lab, admin 403; nobody 401); permissions test 9/9
  - [x] **S8.12d** [EMR] Staged import, part 2: list staged items, a doctor accepts or rejects each; accepting writes the records under new EMR ids with one Provenance; plus the round trip (export, stage into a second patient, accept, compare). Done when: the round trip passes. Split again if over size S
    - Sized 2026-12-11: store accept and reject, the routes with their roles, and the round trip are three jobs. Split into d1 to d3; tick d when all are done. Decisions made while sizing (change them if you disagree): accepting the Patient item creates a NEW EMR patient (nothing is merged into an existing patient); new ids are made from the batch and the item so a retry cannot write twice; an item that refers to another item is refused until that one is accepted; each accepted item gets one Provenance
    - [x] **S8.12d1** [EMR] Store: `accept` and `reject` in `src/store/import-staging.js` (new ids, references rewritten, Provenance, tags kept, record and decision written together, retry-safe). `test/import-staging-db.test.js` 7/7 on PostgreSQL 2026-12-11 (order rule, whole fixture chart accepted with no old reference left, reject, accept once, half-finished Patient accept finished by a retry). Note: the store's own permission is `create` per type, so a nurse could accept through the store; the route must be doctor only
    - [x] **S8.12d2** [EMR] Routes in `src/server/import-stage.js`: `GET /api/import/batches`, `GET /api/import/batches/:id/items`, `POST .../items/:entry/accept` and `/reject`; doctor only (`chart.import`, audited, refusals too, role checked first); decided or blocked item 409, unknown 404, bad ids 400. Store `batches` added. `test/import-stage-db.test.js` 5/5 on PostgreSQL 2026-12-11 (doctor lists, accepts, rejects; records only after accept; nurse, viewer, lab, admin 403 and nobody 401 on all four, 16 refused audit rows, nothing written). No screen yet (a doctor uses the API; a screen is not in S8.12)
    - [x] **S8.12d3** [EMR] Round trip. `test/import-roundtrip-db.test.js` 2/2 on PostgreSQL 2026-12-11 (`pt-dm2htn-c`, `pt-fever-d`): export, stage, accept every item into a new patient, export again; every record equals the original apart from ids, references and the version stamp; one import Provenance each (new patient first, the doctor, the batch and entry); no reference to the source patient; the source chart unchanged
- [x] **S8.13** [EMR] `npm run stack` starts all five apps; `npm run stack:e2e` passes (connectome built, fever gives the body temperature form from VCF's demo relations in a throw-away copy, feed rebuilt, de-identified patient listed in Case and Cohort). Run 2026-12-11. **Owner check**: Case and Cohort share the database, accounts and audit log
- [x] **S8.14** [EMR] Backup and restore proven (`scripts/backup.js`), HTTPS for the four browser apps, security review `docs/SECURITY_REVIEW_S8_14.md` (19 findings; 1 and 2, the high ones, fixed). Done 2026-12-11. **Owner decision**: which findings to fix before the `v0.1.0-demo` tags (S8.15)
- [ ] **S8.15** [All] VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags. Sized 2026-12-11: six repos plus an owner decision, so split into a to h; tick when all are done
  - [~] **S8.15a** [VCC] T-090: full test run 38/38 with and without a Marketplace clone; fixed the two selftests that failed on `analytics-spec` (encyclopedia reader now skips the other Marketplace types); README rewritten; `docs/KNOWN-LIMITS.md`. VCC `0248061`
  - [~] **S8.15b** [EMR] README tidy and `docs/KNOWN-LIMITS.md` (open EMR findings 3, 4, 5, 8, 9, 10; TZ note; browser checks not run). Docs only, no test needed
  - [~] **S8.15c** [VCF] README tidy and `docs/KNOWN-LIMITS.md` refreshed (security finding 6, current status). VCF `1c8da9c`; `npm test` 38/38 on 2026-12-11
  - [~] **S8.15d** [Case] README status tidy and new `docs/KNOWN-LIMITS.md` (findings 12 to 16, 18, 19). Case `76e361b`; all 204 test files pass one by one (database tests skipped); single `npm test` exceeded 4 minutes here
  - [~] **S8.15e** [Cohort] README banner and new `docs/KNOWN-LIMITS.md` (findings 11 to 13, 15 to 19 checked in code). Cohort `2929d5f`; `npm test` ok and 18 root test files pass one by one; database and browser checks not run
  - [~] **S8.15f** [Market] README status and new `docs/KNOWN-LIMITS.md`. Market `51749e7`; tests 254: 252 pass, 0 fail, 2 skipped with the pinned CCIS clone; catalog, index, relation and dependency checks pass. **Found: no `index.sig.json`, and CI requires a signature on a `v*` tag, so S8.15h needs the owner to sign the Marketplace release first**
  - [~] **S8.15g** [Owner] Owner 2026-12-11: "fix as needed". Taken as the suggestions in `docs/DECISION_S8_15g.md`: **fix** 3, 7, 8, 10, 11, 12, 13, 15, 16, 17, 18; **accept and document** 4, 5, 6, 9, 14; **19** stays as is (shared accounts, documented). Change any of it by telling me. Fixes are rows g1 to g6. Still yours: signing the Marketplace release, S8.09, tag name check
    - [x] **S8.15g1** [EMR] Finding 3 fixed: migration `0010_audit_sign_in.sql`, `auditAuth` in `src/auth/guard.js`, wired into login and logout in `src/server/app.js`; `test/auth-audit-db.test.js` 1/1 on PostgreSQL 16 2026-12-11 (login, bad login, unknown user, throttled, logout; no password stored); all 82 EMR test files pass one by one with a database
    - [x] **S8.15g2** [EMR] Findings 8 and 10 (EMR part) fixed: Host check in `createApp` (`allowedHosts`, 421 `BAD_HOST`; `allowedHostList` in `src/server/host.js`, env `EMR_ALLOWED_HOSTS`) and HSTS when the request came over HTTPS; `test/host-check.test.js` 3/3 2026-12-11; all 83 EMR test files pass with a database. Not run: `npm run stack:e2e` (needs the other repos); it uses 127.0.0.1
    - [~] **S8.15g3** [VCC] Findings 7, 8, 10: listens on 127.0.0.1 by default (HOST wins; 0.0.0.0 on Render), Host check (421, `VCC_ALLOWED_HOSTS`), CSP and Referrer-Policy, HSTS over HTTPS. VCC `059c2c7`; app selftest extended, 38/38 with and without the Marketplace clone. **Not seen in a real browser**: the page policy allows inline script and style, so a UI check of all three pages (graph, list, market) is still due
    - [~] **S8.15g4** [Case] Findings 12, 13, 15, 16, 18. Sized 2026-12-11: five findings over size S, split into a to c; tick when all are done
      - [~] **S8.15g4a** [Case] Findings 12, 13, 15: JSON limit 6 MB (`JSON_MAX_BYTES`), import route only `IMPORT_MAX_BYTES`; listens on 127.0.0.1 (`HOST`; 0.0.0.0 on Render); DB certificate checked (`DB_SSL_CA`, `DB_SSL_INSECURE`). Case `8f1ed8f`; `test/server-hardening.test.js` 4/4, server and case-file tests pass; not tried against a real remote database or `npm run stack:e2e`
      - [~] **S8.15g4b** [Case] Finding 16: new `http-headers.js` first in `createApp`: CSP (inline allowed, `connect-src` http and https for the browser's LLM calls), frame protection, nosniff, Referrer-Policy, HSTS over HTTPS, no `X-Powered-By`, Host check 421 (`CASE_ALLOWED_HOSTS`). Case `bb45f00`; `test/http-headers.test.js` 3/3; all 206 Case test files pass one by one (database tests skipped). **Not seen in a real browser**: UI check of `index.html` and `login.html` still due (no PostgreSQL or Playwright here)
      - [~] **S8.15g4c** [Case] Finding 18: `knowledge.js` (vendored from Cohort; pin recorded with `--accept-local`, reason cites your "fix as needed"): a name that resolves to a private, link-local, shared or reserved address is refused before every FHIR or token request; redirects followed by hand (3 at most), each checked, no credentials to another origin; `EHR_ALLOWED_HOSTS` hosts and a typed loopback name stay allowed. Case `b799418`; `test/ehr-private-address.test.js` 4/4; all 207 Case test files pass one by one (database tests skipped); selftest ok. Not tried against a real FHIR server. **The Cohort copy of `knowledge.js` needs the same change in S8.15g5**
    - [~] **S8.15g5** [Cohort] Findings 12, 13, 17, 18. Sized 2026-12-11: `server.js` is one script and finding 18 is a change to the shared `knowledge.js`, so split into a and b; tick when both are done
      - [~] **S8.15g5a** [Cohort] Findings 12, 13, 17: new `http-limits.js` (6 MB default; `IMPORT_MAX_BYTES` 512 MB only for `/api/import-fhir` and `/api/snomed/hierarchy/load`; saved sessions keep 100 MB; listens on 127.0.0.1, `HOST`, 0.0.0.0 on Render); CORS headers removed. Cohort `c32e997`; `http-limits.test.js` 4/4 (includes the real `server.js` started without a database); all 18 root test files and `npm test` pass; database and browser checks not run
      - [~] **S8.15g5b** [Cohort] Finding 18: the same patch as Case's S8.15g4c applied to Cohort's `knowledge.js` (private-address check, redirects by hand). Cohort `eb24e56`; `ehr-private-address.test.js` 4/4; `knowledge.js` selftest, all 19 root test files and `npm test` pass. Case `376181f`: the vendor pin note for `knowledge.js` had lost its older B4d4 and D05 text when I recorded S8.15g4c; restored and extended; `vendor.test.js` 7/7. Case is still pinned to the old Cohort commit (a full re-sync would overwrite other local edits; left for you to decide). Not tried against a real FHIR server
    - [~] **S8.15g6** [Cohort] Findings 11, 15, 16. Sized 2026-12-11: three findings, split into a and b; tick when both are done
      - [~] **S8.15g6a** [Cohort] Findings 15, 16: new `db-ssl.js` (certificate checked; `DB_SSL_CA`, `DB_SSL_INSECURE`) and `http-headers.js` (CSP with Google Fonts, frame protection, nosniff, Referrer-Policy, HSTS over HTTPS, Host check 421, `COHORT_ALLOWED_HOSTS`). Cohort `8d55699`; `http-headers.test.js` 3/3, all root test files and `npm test` pass; headless browser: `index.html`, `about.html`, `login.html` load with no policy violation (static, no database or sign-in). Not tried against a remote database or `npm run stack:e2e`
      - [x] **S8.15g6b** [Cohort] Finding 11 fixed: `data:import` (the four import-gated routes) and `data:delete` (batches, batch groups) in `security.js`, which `reviewer` does not hold. Cohort `1fb22bb`; security selftest checks reviewer 403 and admin 200 on all of them; `npm test` passes; KNOWN-LIMITS updated. Cohort-record (cohort) deletes left as they were
  - [ ] **S8.15h** [All] T-091: `CHANGES.md` entry, tag `v0.1.0-demo` in each repo, first connectome release (DM2 + HTN). Blocked on a to g and a final `run tests` on all repos

## S9. EMR ease of use and FHIR profiles
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S9.01** (on hold, owner plan needed) [Owner] Describe the EMR ease-of-use changes and the FHIR profiles wanted (after S0 to S8 are complete). Claude then splits the work into rows here. Done when: the owner's description is written down as rows
- [!] **S9.02** (on hold, owner plan needed) [EMR] Modify the EMR for ease of use and FHIR profiles, as described in S9.01. Split before building. Done when: set per sub-row when S9.01 is answered

## S10. Real terminology across the whole ecosystem
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S10.01** (on hold, owner plan needed) [All] Inventory every place each repo uses demo or draft codes, and how each could load real SNOMED CT, LOINC and RxNorm files (the Cohort app already can add SNOMED files). Propose one shared way. Also check the Cohort `htn` module, which has only one SNOMED code beside six ICD-10 codes (S7.01 report). Done when: the list and proposal are agreed by the owner
- [!] **S10.02** (on hold, owner plan needed) [All] Load real terminology files from the owner's own licensed copies in every app (EMR, VCF, VCC, Case, Cohort, Market), easily, with the release and version shown. Licensed files are never committed. Split before building. Done when: each app loads a release and shows its version
- [!] **S10.03** (on hold, owner plan needed) [All] Real terminology takes over: once loaded, demo and draft codes are not used; a missing code is reported, never filled from the demo set. Split before building. Done when: end-to-end test: with a release loaded no app reads a demo code

## S11. User guide
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S11.01** (on hold, owner plan needed) [All] User guide: first, everything critically important (prototype, synthetic data only, not for clinical use, draft and unreviewed content, licences, security, known limits); then how to set up the whole stack, load real terminology, and use each app. Split before building. Done when: the owner follows it on a clean machine and it works

**Order:** S9, S10 and S11 are ON HOLD until the owner gives the plan for each. `do next` and `do next small` skip them, and nothing in them is touched until then.

## Later, not scheduled
- Found 2026-12-11 (S8.14c): finding 1 in `docs/SECURITY_REVIEW_S8_14.md` (analytics apps held the EMR owner login) is fixed (owner asked; stack tests 4/4). Finding 2 (no sign-in lockout) is fixed too (`test/login-throttle.test.js` 2/2). Findings 3 to 19 are open.
- Found 2026-12-11 (S8.02a): with the Marketplace clone beside VCC, `npm test` in VCC fails two selftests, `src/marketplace/encyclopedia.js` and `src/connectome/export-slices.js`: `encyclopedia/analytics-spec/dm.hba1c-recency/0.1.0.json: unknown type`. Market has a new `analytics-spec` type that VCC's encyclopedia reader does not know (all 36 pass without a clone). Needs a small VCC row; fits with S5.12c if the owner extends the format.
- Found 2026-12-11: VCF `scripts/ui-check-shared.py` failed because it ignored slices (nothing activated) and tested the retired `mapper.html`; fixed in the VCF audit 2026-12-11, now passes (fill, builder, llm, preview; 1280 and 390; light and dark); `ui-check-admin.py` also passes. VCF refuses to install a `pathway` list entry (`not-installable`), part of S5.12b. Case DB tests collide if run in parallel on one database (25 files); they pass one at a time.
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
| 2026-12-11 | S8.15g6b | Cohort: imports and batch deletes need own permissions; reviewer 403 (finding 11), tested |
| 2026-12-11 | S8.15g6a | Cohort: DB certificate check, headers, Host check (findings 15, 16), tested |
| 2026-12-11 | S8.15g5b | Cohort: FHIR fetch refuses private-network addresses (finding 18), tested |
| 2026-12-11 | S8.15g5a | Cohort: body limits, loopback default, no CORS (findings 12, 13, 17), tested |
