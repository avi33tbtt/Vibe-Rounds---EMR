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
| S8 Visual Connectome explorer, interoperability, hardening, release | 3 / 15 | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles (ON HOLD) | 0 / 2 | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem (ON HOLD) | 0 / 3 | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide (ON HOLD) | 0 / 1 | [stages/S11-user-guide.md](stages/S11-user-guide.md) |

**Next row: S8.12 [EMR]** (S8.08b, S8.10a, S8.11d and S8.11e wait for tests; S8.10b, S8.10c, S8.11a to c wait for your decision; S8.09 is yours; S5.12c and S5.12d wait for your decision on the relation format; S7.10c waits for your review answers; S7.09e and the 7.1 question wait for your decision). S0.02 waits for your OpenRouter key run.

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
  - [x] **S5.12b** [Market, VCF] Fever to the fever pathway (`core.fever-trajectory`, decision A). Done 2026-12-11 (b1 to b3)
    - [x] **S5.12b1** [VCF] `src/market/add-slice.js` `pinnedPathways` also pins an encyclopedia `trajectory-definition` (exact version when the relation names one; checksum verified; name from the definition; pin marked `kind: trajectory-definition`). VCF `ef7e83e`; selftest and full VCF suite 37/37 pass (audit 2026-12-11). Installing the listed pathway entry itself from VCF is not tried
    - [x] **S5.12b2** [Market] Draft `signals` relation `fever-signals-fever-trajectory` (`core.fever` to `core.fever-trajectory` 0.1.0, no `when`, so it applies whenever fever is recorded) in `core.fever-relations`; Market `d42a0c3`; 252 pass 0 fail with CCIS, `check-market` passes, all `--check` current; the slices of both fever packages gain this edge
    - [x] **S5.12b3** [VCF] `src/market/real-market-check.js` (in `npm test`; skipped when no Marketplace folder, `VCF_MARKET_DIR` sets it) installs the real `core.fever-relations`: slice holds the pathway node (own name) and the relation, installed but not activated, and once activated VCF reads it as a pathway recommendation marked demo; VCF `6cd31a6`; 38/38 pass
  - [ ] **S5.12c** [Market] Diabetes or hypertension signals a Case analytic. The format cannot say it: needs `signals` element to `analytics-spec` in `relation-schema.js`, `check-relations.js`, and VCF `to-slice.js` (it reports unknown kinds as left out). **Owner decision**: extend the format this way? Then size S per repo
  - [ ] **S5.12d** [Market] Diabetes or hypertension signals a Cohort module. The format has no kind for a disease module. **Owner decision**: add a kind `module` (ends = `index.json` `disease-module` entries)? Then size S per repo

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
- [x] **S7.11** [Market] Fever pathway and 6 hourly fever chart as draft packages that declare their data needs; publish a slice beside each package. Sized 2026-12-11: no slice file format exists yet (`install-list.json` has no `slicePath`), and two packages need building, so split into a to d; tick when all are done. Done when: checksums verify
  - [x] **S7.11c** [Market] Draft `core.fever-chart` (4 temperatures in 24 hours, every 6 hours; new optional `requirements` on trajectories), listed for VCF; Market `3b48462`; 249 pass 0 fail, CCIS check clean. The FHIR PlanDefinition does not carry `requirements`
  - [x] **S7.11d** [Market] `slices/<id>/<version>.json` for both packages (`build-slices.js`, in CI), listed with `slicePath` and new `sliceChecksum`; altered slice fails; Market `8a0c733`; 252 pass 0 fail. Their `measuredBy` edge names VCF form `body-temperature`, the packages name `core.vitals-form`

## S8. Visual Connectome explorer, interoperability, hardening, release
- [x] **S8.01** [VCC] T-075 explorer API (read-only), done 2026-12-11. Sized 2026-12-11: six routes and an opt-in write, so split into a to c; tick when all are done
  - [x] **S8.01a** [VCC] `GET /connectome/status`, `/graph/search`, `/graph/neighbours`, `/graph/path` with `reviewState`, `nodeType`, `edgeClass`, `edgeType`, `limit` (path honours reviewState and edgeClass only); VCC `6e608da`; 36 selftests pass; real build from the Market clone (123 nodes, 182 edges, "0 of 67 packages reviewed") answers every route in under 70 ms. The connectome holds only analytic packages and their concepts today, not the encyclopedia (a search for fever finds nothing)
  - [x] **S8.01b** [VCC] `GET /graph/packages` (list with concept counts; `?id=` one package and its concepts) and `GET /graph/changes` (from `working/last-diff.json`, own `type=` and `change=` filters; no diff file gives 200 `available: false`); VCC `bf627ba`; 36 selftests pass; real build: 3 disease modules (34, 49 and 18 concepts). A real non-empty diff is covered by the selftest only (the cache had one build)
  - [x] **S8.01c** [VCC] opt-in `POST /connectome/refresh` (runs T-056): only with `--allow-refresh`, localhost only, writes only under `cache/` (V-015); 404 `refresh-disabled` without the flag. VCC `bc28fc5`; 36 selftests pass; also run for real: server with the flag against the Market clone built 123 nodes and 182 edges into a temp cache and served them without a restart; second call 'nothing-new'; a foreign Host, Origin or content type is refused
- [x] **S8.02** [VCC] T-076 searchable list browser with filters. Sized 2026-12-11: no route lists relationships, `/graph/search` needs `q`, and the page is still a stub, so the UI alone is over size S. Split into a to c; tick when all are done. Done when: concepts, packages, relationships searchable
  - [x] **S8.02a** [VCC] `GET /graph/nodes` (q optional) and `GET /graph/edges` (type, class, review state, both ends; filters, hiddenCount). VCC `9825807`; explorer selftest and app HTTP test pass; real build (Market clone): 123 nodes, 182 edges, reviewed view shows 7 and hides 175, each answer under 10 ms. Selftests of `encyclopedia.js` and `export-slices.js` fail when a Marketplace clone sits beside VCC (see Later)
  - [x] **S8.02b** [VCC] List browser UI (`ui/index.html`: tabs, search, filters, remembered `Reviewed only | Show all` with hidden count). VCC `ba33e91`; `docs/UI-CHECK.md` 8 checks pass in Chromium (1280 and 390 wide) on the real build; also fixed `hiddenCount` of `/graph/nodes` to count only matching nodes; 34 of 36 selftests pass (the 2 known clone failures)
  - [x] **S8.02c** [VCC] Update button (opt-in `POST /connectome/refresh`) with last-updated time, progress and result banner. VCC `cc8750a`; `docs/UI-CHECK.md` 9 to 13 pass in Chromium on a copy of the Market clone moved between commits: first build, already up to date, upstream changed (banner, time and commit change), tampered file (error shown, data kept). A change that adds or removes packages was not at hand: its counts come from the already tested diff
- [x] **S8.03** [VCC] T-076b Marketplace value view: `ui/market.html`. VCC `02d1c3b`; `docs/UI-CHECK.md` 14 to 19 pass in Chromium on the real build: 67 packages (41 FHIR + 26 CCIS) equal to the status route; the 12 case-analytic gap flags equal the coverage doc's 12; all 26 CCIS flagged local codes only. The changed badge was checked with a planted last-diff (no real package change at hand)
- [ ] **S8.04** [VCC] T-077 **visual graph canvas** (Cytoscape.js vendored, no CDN). Sized 2026-12-11: vendoring with provenance, the canvas, and the cap with filters are three jobs, so split into a to c; tick when all are done. Done when: HbA1c-style search (LOINC 4548-4), expand, filters and review toggle change the picture; cap notice on a large expansion
  - [x] **S8.04a** [VCC] Cytoscape.js 3.35.0 (npm tarball, a month old; sha512 equals the registry's) vendored byte for byte with its MIT licence by `scripts/vendor-npm.js`; version, tarball integrity and sha256 in the new `npm` list of `vendor/PROVENANCE.json` (V-028); `vendor/verify.js` checks and catches edits; the server serves only listed files under `/vendor/` and refuses one that no longer matches. VCC `5f82f7c`; a real browser loaded it, built a 2-node graph, made no external request
  - [~] **S8.04b** [VCC] `ui/graph.html` graph canvas: search, click to expand neighbours, colour by node type, line style by edge class, draft items dashed and faded, zoom, pan, fit, links from the browser tables. VCC `9be9383`; selftest ok; UI-CHECK 20 to 26 pass at 1280 and 390 on the real build with Cytoscape in no-canvas mode, because Chromium here crashes on any canvas redraw (even a bare page). **Owner: look at the drawn picture once in a normal browser** (`/graph.html?q=4548-4`), then it can be `[x]`
  - [~] **S8.04c** [VCC] Cap (40, "N more hidden", Show 40 more), Reviewed only / Show all, edge class boxes and graph/list toggle on `graph.html`. VCC `34740a6`; selftest ok; UI-CHECK 27 to 33 pass on the real build in no-canvas mode (drawn picture not seen). Only structural edges exist in the build, so other edge classes were not exercised
- [~] **S8.05** [VCC] T-078 detail panel and version history. VCC `80fc73a`: `GET /graph/detail` and a panel for concepts, packages and edges; explorer selftest covers a concept, a package, a structural and a reviewed-clinical edge; UI-CHECK 34 to 39 pass in no-canvas mode (no reviewed-clinical edge in the real build: its panel was checked with a mocked response). History is the build plus what the last Update changed: only the last diff is stored
- [~] **S8.06** [VCC] T-079 four browsing modes: global, concept, pathway, analytics. Sized 2026-12-11: four modes on one page is over size S, so split into a to c; tick when all are done. Done when: each mode works in a browser
  - [~] **S8.06a** [VCC] Mode switcher on `graph.html`; Global overview (concepts, pathways, case analytics, cohort analytics, other CCIS content; review toggle); the existing search and expand view is the Concept explorer. VCC `18fc1ee`; app selftest ok; UI-CHECK 40 to 45 pass at 1280 and 390 in no-canvas mode (drawn picture not seen)
  - [~] **S8.06b** [VCC] Pathway explorer mode. VCC `b70edff`; UI-CHECK 46 to 51 pass on `dm2-comprehensive` and `htn-comprehensive` (no-canvas mode). The build holds no monitoring links, and only 2 of 11 DM2 and 2 of 10 HTN analytics link to any concept
  - [~] **S8.06c** [VCC] Analytics explorer mode. VCC `d443230`; UI-CHECK 52 to 57 pass on a case and a cohort analytic (no-canvas mode). `cohort-dm2-control` links to no pathway
- [~] **S8.07** [VCC] T-079b shortest path and subgraph export. Sized 2026-12-11: two jobs, split into a and b; tick when both are done
  - [~] **S8.07a** [VCC] Shortest path between two selected nodes, drawn and listed with edge classes. VCC `354e512`; explorer path selftest; UI-CHECK 58 to 60 pass (no-canvas mode, drawn path not seen)
  - [x] **S8.07b** [VCC] Export of the shown subgraph (draft JSON, CSV edges). VCC `9b584d3`; downloaded JSON passes `validateConnectome`; UI-CHECK 61 to 64
- [ ] **S8.08** [EMR] Open the visual explorer from a chart, problem or signal, at that concept (no patient data sent, only the code). Sized 2026-12-11: split into a and b; tick when both are done. The EMR has had no VCC signals since S6.21, so there is no signal to link from
  - [x] **S8.08a** [EMR] "Explore" link on each problem, shown only when `EMR_EXPLORER_URL` is set. EMR `e3c0ad6`; unit test 3/3; real EMR, PostgreSQL and VCC in Chromium at 1280 and 390: link opens `?q=44054006` at type 2 diabetes, no referrer, no opener; `complaints.check.py` 30/30
  - [~] **S8.08b** [EMR] The same link on lab result and vital rows (LOINC code). Done when: a row opens its concept, or the explorer says it is not found. Built 2026-12-11: `public/vitals.js`, `public/lab-results.js` (no new files). Checked in Chromium with the real page scripts and a stubbed API: links `graph.html?q=8310-5`, `85354-9`, `4548-4`, no patient data, `noopener noreferrer`. Not run against a live EMR, PostgreSQL and VCC (no database here); "not found" is the explorer's own search page
- [ ] **S8.09** [Owner] Browse the connectome yourself: DM2 and HTN, all four modes, `Reviewed only` and `Show all`
- [ ] **S8.10** [VCC] T-072, T-073, T-074 signal viewer, review screen, accessibility (EMR-3 integration dropped: only VCF suggests to the EMR). Sized 2026-12-11: three tasks, split into a to c; tick when all are done
  - [~] **S8.10a** [VCC] T-074 accessibility and banners. VCC `53242f7`: `<main>` landmark and skip link on all three pages, toggle buttons use `aria-pressed`, readable links in dark mode; `scripts/a11y-axe.js` (axe-core, WCAG 2.1 AA and best practice, light and dark, 1280 and 390) clean on 4 pages; `docs/A11Y-CHECKLIST.md`; VCC selftests 36/36. Not covered: keyboard use of the drawn graph canvas (the list view has the same facts), a screen reader run (**Owner or a tester**)
  - [!] **S8.10b** [VCC] T-072 signal viewer (paste a Bundle, see signals and "why / what's missing"). **Owner decision**: since S6.22a VCC has no signal route and takes no patient data over HTTP (only VCF suggests to the EMR). Drop this row, or say what it shows (for example fixture Bundles only, run in the browser, no server route)
  - [!] **S8.10c** [VCC] T-073 builder/review screen for proposed to reviewed edges. **Owner decision**: relations are written and reviewed in the Marketplace (S6.17 to S6.20) and VCC only displays. Drop this row, or say what VCC reviews
- [ ] **S8.11** [VCC] T-080 to T-084 FHIR client, CDS Hooks, docs, consumption proof, CCIS map stub. Sized 2026-12-11: five tasks, split into a to e; tick when all are done
  - [!] **S8.11a** [VCC] T-080 FHIR client (fetch a patient's data from a FHIR server, then resolver and signals). **Owner decision**: VCC takes no patient data over HTTP and offers nothing to the EMR (S6.22a); only VCF suggests. Drop this row, or say what it is for (for example a fixture server for tests only)
  - [!] **S8.11b** [VCC] T-081 CDS Hooks wrapper. **Owner decision**: VCF already serves CDS Hooks and `/suggest` (S5); same question as S7.09e. Drop this row
  - [!] **S8.11c** [VCC] T-082 `docs/EMR-INTEGRATION.md`. **Owner decision**: with a and b dropped, rescope to a short note "how the EMR relates to VCC: it does not (VCF suggests; VCC only displays)", or drop
  - [~] **S8.11d** [VCC] T-083 proof of consumption. VCC `7b73c9f`: `src/consumers/app-links.js` (loads the released connectome, returns Case and Cohort package links for a concept), selftest in `npm test` 38/38, run on the real build: DM2 gives 11 Cohort links (modules `dm2`, `dm2-htn`, 9 analytics), HTN 10; **Case gives 0 for both** because no Case analytic names a DM2 or HTN code (the known 12 gaps; closes with S5.12c). `docs/CONSUMPTION-PROOF.md`. No other repo changed, no patch needed (both apps already read the Marketplace)
  - [~] **S8.11e** [VCC] T-084 `mappings/ccis-vcc-map.json` (22 native CCIS field codes, all `unmapped`, target null; real codes wait for S10) with `src/marketplace/ccis-map.js` validator; VCC `5dc0ccc`; selftest in `npm test` 37/37, and checked against the real Marketplace clone (all 22 codes listed). CCIS repo not touched
- [ ] **S8.12** [EMR] E7.1 FHIR export and staged import
- [ ] **S8.13** [EMR] Stack script: PostgreSQL, EMR, VCF, VCC, both analytics apps; end-to-end test
- [ ] **S8.14** [EMR] E7.3 HTTPS, backup, restore test; security review of every service
- [ ] **S8.15** [All] VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags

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
| 2026-12-11 | S8.11d | VCC `7b73c9f`: proof of consumption adapter; DM2 11 and HTN 10 Cohort links, Case 0 (no codes yet); `[~]` |
| 2026-12-11 | S8.11 | VCC `5dc0ccc`: S8.11 split a to e; S8.11e (CCIS map stub) built `[~]`; a to c need owner decision |
| 2026-12-11 | S8.10 | VCC `53242f7`: S8.10 split a to c; S8.10a (accessibility) built `[~]`; b, c need owner decision |
| 2026-12-11 | S8.08b | EMR: Explore link on lab result and vital rows; browser check with stubbed API; `[~]` |
