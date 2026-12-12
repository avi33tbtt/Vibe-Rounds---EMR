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
| S12 Disease packs, pathways in the EMR, demo switch, two connected apps | 1 / 19 | [stages/S12-disease-packs.md](stages/S12-disease-packs.md) |
| S13 CKD everywhere, installable diseases, generator with every disease | 5 / 13 | [stages/S13-ckd-installable-diseases.md](stages/S13-ckd-installable-diseases.md) |

**Next row: S13.06** (owner 2026-12-12: do S13 one by one).

Earlier note: S8.15h (blocked: needs a final `run tests` on all repos and the owner signing the Marketplace release; the `[~]` rows S8.15a to g wait for that run) (S8.12 is done except S8.12b, which waits for its browser check; S8.04c, S8.05, S8.06 and S8.07a wait for tests, apart from the one drawn-picture look done today; S8.09 is yours; S5.12c and S5.12d wait for your decision on the relation format; S7.10c waits for your review answers; S7.09e waits for your decision, see S8.11b). S0.02 waits for your OpenRouter key run.

## S0. Baseline: prove what exists, decide what is open
- [~] **S0.02** [VCF] T-100a/b, T-101 wait for [Owner] real OpenRouter key run (UI-CHECK AI settings 4, 12-28)
- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts. Owner 2026-12-11: **after 1 January 2027**; not blocking anything before then

## S3. Feed to the two analytics apps

## S4. EMR clinical screens

## S5. Forms from VCF
- [!] **S5.02** [Owner] Review the three demo relationships and forms (named reviewer, evidence). Prepared 2026-12-09: `docs/REVIEW_S5_02.md`. Blocked on your answers. Found: only two relationship drafts exist (fever, DM2); HTN to Blood pressure has none Since S5.09 (2026-12-10) VCF serves these links from slices, so review them in the Marketplace relation sets (`core.fever-relations`, `dm.hba1c-relations`), not in VCF's old files
- [!] **S5.03** [VCF] T-111 tag and first released package; integration EMR-4. Blocked on S5.02: `releasePackage` refuses proposed or draft relationships and a form needs a named reviewer, and nothing here may be marked reviewed on the owner's behalf. D-11 (2026-12-10): VCF no longer releases relationships; rescope this row to forms only in S5.09d4b5 Rescoped 2026-12-10 (S5.09d4b5): forms only, since VCF packages and exports hold no relationships.
Owner 2026-12-10: VCF recommends (1) contextual elements (fever -> temperature), (2) pathways (fever -> 6 hourly fever charting), (3) case app analytics and (4) cohort app analytics (diabetes or hypertension -> that module). Only what an admin has activated in VCF is recommended. The connectome shows the whole encyclopedia; VCF shows only what is implemented.
- [ ] **S5.12** [Market] Draft relations for pathways, case modules and cohort modules (fever, diabetes, hypertension), as far as the relation format allows; needs S7.11 for the fever pathway. Split first
  - Sized 2026-12-11 (Market `scripts/relation-schema.js`): a `signals` relation goes from element or group to **pathway or element only**; `analytics-spec` is allowed only as the start of `requires`; there is no kind for a Cohort disease module; and `check-relations.js` resolves a `pathway` end only to `index.json` entries of type `pathway`, not to encyclopedia trajectories (so `core.fever-trajectory` cannot be an end yet). Split into a to d; tick when all are done
  - [ ] **S5.12c** [Market] Diabetes or hypertension signals a Case analytic. The format cannot say it: needs `signals` element to `analytics-spec` in `relation-schema.js`, `check-relations.js`, and VCF `to-slice.js` (it reports unknown kinds as left out). **Decision taken 2026-12-11 (recommended, owner: "take your recommended decision")**: yes, extend the format this way. Then size S per repo
    - (finished sub-rows S5.12c1, S5.12c2a, S5.12c2b, S5.12c2c are in TRACKER_ARCHIVE.md, batch 2026-12-12)
    - (finished rows S5.12c2d, S5.12d are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - (finished sub-rows S5.12b are in TRACKER_ARCHIVE.md, batch 2026-12-11)

## S6. Signals from VCC-FHIR
Owner 2026-12-10: only VCF suggests to the EMR. The connectome only shows content to analysts and builders.

## S7. Marketplace: pathways, encyclopedia, analytics modules
- [ ] **S7.07** [Market] Publish released VCF forms under `fhir/` (owner 2026-12-10: released only; nothing from VCC). Tick when b and c are done
  - [!] **S7.07b** [Market] Released VCF forms only into `fhir/vcf/`: import script separate from `import-fhir.js`, byte-for-byte, manifest with source commit and sha256, `--check`. Blocked on S5.02, then S5.03. Done when: a package imports, checksums verify
  - [!] **S7.07c** [Market] Catalog and `check-market.js` read the new `fhir/vcf/` section (no unlisted or changed file). Blocked on S7.07b. Done when: tests with planted faults pass
- [ ] **S7.09** [Market] Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side). Sized 2026-12-11: more than one repo and module, so split into a to e; tick when all are done. 7.1 (Studio shows Channel A suggestions) is the CCIS side, so it has no row here; **Owner**: confirm 7.1 is out of this programme
  - [ ] **S7.09e** [Market] 7.4 external connector (CDS Hooks / FHIR API). **Decision taken 2026-12-11 (recommended): drop this row**, nothing to build. VCF already serves CDS Hooks and `/suggest` (S5), and VCC T-081 is CDS Hooks (S8.11). Drop this row, or say what a Marketplace connector adds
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
  - (finished sub-rows S8.12a, S8.12c, S8.12d and rows S8.13, S8.14 are in TRACKER_ARCHIVE.md, batch 2026-12-11 b)
  - [~] **S8.12b** [EMR] "Download chart (FHIR)" button on an opened chart, doctor only. `public/chart-export.js`, `public/index.html`; browser check `test/browser/chart-export.check.py` written, **not run** (no PostgreSQL or Playwright here). Done when: the downloaded file equals the route's Bundle; a nurse does not see the button
- [ ] **S8.15** [All] VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags. Sized 2026-12-11: six repos plus an owner decision, so split into a to h; tick when all are done
  - [~] **S8.15a** [VCC] T-090: full test run 38/38 with and without a Marketplace clone; fixed the two selftests that failed on `analytics-spec` (encyclopedia reader now skips the other Marketplace types); README rewritten; `docs/KNOWN-LIMITS.md`. VCC `0248061`
  - [~] **S8.15b** [EMR] README tidy and `docs/KNOWN-LIMITS.md` (open EMR findings 3, 4, 5, 8, 9, 10; TZ note; browser checks not run). Docs only, no test needed
  - [~] **S8.15c** [VCF] README tidy and `docs/KNOWN-LIMITS.md` refreshed (security finding 6, current status). VCF `1c8da9c`; `npm test` 38/38 on 2026-12-11
  - (finished rows S8.15d, S8.15e are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [~] **S8.15f** [Market] README status and new `docs/KNOWN-LIMITS.md`. Market `51749e7`; tests 254: 252 pass, 0 fail, 2 skipped with the pinned CCIS clone; catalog, index, relation and dependency checks pass. **Found: no `index.sig.json`, and CI requires a signature on a `v*` tag, so S8.15h needs the owner to sign the Marketplace release first**
  - [~] **S8.15g** [Owner] Owner 2026-12-11: "fix as needed". Taken as the suggestions in `docs/DECISION_S8_15g.md`: **fix** 3, 7, 8, 10, 11, 12, 13, 15, 16, 17, 18; **accept and document** 4, 5, 6, 9, 14; **19** stays as is (shared accounts, documented). Change any of it by telling me. Fixes are rows g1 to g6. Still yours: signing the Marketplace release, S8.09, tag name check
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
  - (finished sub-rows S8.15g1, S8.15g2, S8.15g6b are in TRACKER_ARCHIVE.md, batch 2026-12-11 b)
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

## S12. Disease packs, pathways in the EMR, demo switch, two connected apps
> Added 2026-12-11 (owner). Do in order. Live: VCF https://viberounds-context-forms-vcf-s2u5.onrender.com/ui/fill.html , EMR https://vibe-rounds-emr.onrender.com/ . Nothing here marks anything reviewed.
- (finished row S12.01 is in TRACKER_ARCHIVE.md, batch 2026-12-12)
- [~] **S12.02** [EMR] Import tab, doctor only (`a85d1a8`); owner imported the demo cases on Render; browser check still to do
- [~] **S12.03** [VCF] Demo mode as an on/off switch on the admin page (default OFF, banner when ON, only draft relations affected, reviewed ones work either way). Done when: ON gives the 4 demo forms, OFF none, a reviewed relation works in both, test added Built: VCF `fb2614f`; `GET/PUT /admin/demo` and the switch with a banner on the admin page; server selftest 3b (OFF reviewed only, ON adds the draft labelled DEMO, OFF again, bad body 422, other origin 403, `--demo` start value); `npm test` 38/38. Not seen in a browser (UI-CHECK S12.03 steps 1 to 3 added); the DEMO banner is on the admin page only; held in memory (a restart returns to the start value)
- [~] **S12.04** [Market] `docs/DISEASE_PACK.md` written (pack folder, manifest `vibe-disease-pack/1`, derived review state, checker plan, synthetic cases, install route; open points A to H with recommended answers). Market `58510fb`. Done when: owner has read it and answered A to H; S12.05 waits for that
- [ ] **S12.05** [Market] Pack checker (one command, names every fault). First part built as S13.06.2 (manifest, parts and checksums, dependsOn, review rule, generator); the rest is S13.06.3
- [ ] **S12.06** [Market] DM2 rebuilt as the first pack. Needs S5.12c, S5.12d
- (finished rows S12.07 are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
- [ ] **S12.08** [VCF] Install, activate, deactivate a pack on the admin page, showing review state
- [ ] **S12.09** [EMR] Find why pathways do not show; show the VCF pathway suggestion in the chart. Sized 2026-12-11: finding plus two builds across VCF and EMR, so split into a to d; tick when all are done
  - (finished sub-rows S12.09a, S12.09b are in TRACKER_ARCHIVE.md, batch 2026-12-12)
  - [~] **S12.09c** [EMR] Chart panel shows name, why suggested, steps (text only). Done when: a DM2 patient shows the panel; test added. Built 2026-12-12: `public/pathways.js` (`pathwayView`: name line, text, "Why suggested", numbered steps with hours; null or missing steps said in words), `public/index.html` note, `test/pathway-view.test.js` 3/3, `test/vcf-client.test.js` 11/11; `test/browser/pathways.check.py` has a new check (steps in the DM2 chart), **not run** (no PostgreSQL or Playwright here). Needs the real VCF with `dm.pathway-relations` activated and demo ON to show
  - [ ] **S12.09d** [Owner, EMR, VCF] Check the live apps (after S12.14): installs kept, admin page and demo switch reachable, panel shows
- [ ] **S12.10** [EMR] Decision then build: pathway as SDC Questionnaire with terminology (owner chooses Questionnaire only, or PlanDefinition plus Questionnaire)
- [ ] **S12.11** [Market] Hypertension pack. Needs S5.12d
- [ ] **S12.12** [Market] Fever pack with the fever pathway. Needs S7.11
- [ ] **S12.13** [Market] Snake bite pack (20 min clotting time, pathway): proof that the route repeats
- [ ] **S12.14** [EMR, VCF] Connect the two Render apps and add a live smoke-test script
  - Sized 2026-12-12: VCF is "no auth, no TLS, loopback" and the EMR refuses any non-loopback VCF address, so two public Render apps need a remote https address, a sign-in between them and a smoke script, across two repos. Split into a to d; tick S12.14 when all are done. Decisions made (tell me to change): sign-in is one shared bearer token (`EMR_VCF_TOKEN` on the EMR, `VCF_API_TOKEN` on VCF); remote VCF address only over https and only for a host in `EMR_VCF_ALLOWED_HOSTS`
  - [~] **S12.14a** [EMR] `src/vcf/client.js`: https VCF address allowed only for a host named in `EMR_VCF_ALLOWED_HOSTS` (none by default; loopback http unchanged); `EMR_VCF_TOKEN` sent as `Authorization: Bearer` on every call, checked for shape, never in an error or answer. `test/vcf-client-remote.test.js` 4/4; all other VCF client tests pass. Not tried against the live VCF (VCF does not check the token until S12.14b)
  - [~] **S12.14b** [VCF] Optional `VCF_API_TOKEN`: when set, `/suggest`, `/prefill`, `/extract`, `/forms/*/questionnaire` and CDS Hooks need the bearer token (constant-time compare, 401 without); `/health` stays open; host allow-list `VCF_ALLOWED_HOSTS` (plus `RENDER_EXTERNAL_HOSTNAME`, 421 otherwise). Done when: selftest covers token right, wrong, missing, and an unlisted host. Admin and `/ui` pages are a separate question: they are public on Render today. Checked 2026-12-12: already built in VCF `31cc54a` (`src/server/app.js` `apiToken`, `allowedHosts`; `docs/API.md`; selftest block S12.14b covers right, wrong, missing token and an unlisted Host, /health exempt); `node src/server/app.js --selftest` ok; not tried against the live Render VCF
  - (finished rows S12.14c are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [ ] **S12.14d** [Owner] Set the Render environment variables (EMR: `EMR_VCF_URL`, `EMR_VCF_ALLOWED_HOSTS`, `EMR_VCF_TOKEN`; VCF: `VCF_API_TOKEN`, `VCF_ALLOWED_HOSTS`), then run the smoke script Checklist prepared 2026-12-12: `docs/S12_14d_CHECKLIST.md` (token, variables, VCF steps, smoke command, failure table). Waiting for you
- [ ] **S12.15** [VCF] Explore and install screen over the pack list. Last
- [~] **S12.16** [EMR] Import size: raise the 1 MB limit for the import route only (suggest 10 MB), same message on screen and server. Found 2026-12-11: a downloaded FHIR case file was refused as larger than 1 MB. **Do this first among S12.16 to S12.19**. Built 2026-12-12: new `src/import/limits.js` (10 MB, shared words); `/api/import/stage` has its own 10 MB JSON parser, every other route keeps 1 MB; 413 `PAYLOAD_TOO_LARGE` names the limit; `public/import.js` uses the same number and message; `test/import-limit.test.js` 2/2 (2 MB read, over 10 MB refused, other route 413 at 2 MB, screen equals server). A real 1 to 10 MB file staging on PostgreSQL not run here
- [ ] **S12.17** [EMR] Outside-file converter: transaction, searchset or batch Bundle to `collection`; `urn:uuid` references to `Type/id`; several Patients: choose one; nothing guessed silently. Sized 2026-12-12: converter, route and screen are over size S. Split into a to c; tick when all are done. Decisions made while sizing (tell me to change): one new file `src/import/convert-bundle.js`; a Bundle that names several Patients is never guessed: the answer is the list to choose from; an id that is not usable gets a stable new one (`imp-` and 16 hex), or the `urn:uuid` of its fullUrl
  - [~] **S12.17a** [EMR] Pure converter `src/import/convert-bundle.js`: transaction, batch, searchset or collection to `collection`; `urn:uuid`, absolute URL and `Type/id` references to `Type/id`; unusable ids replaced; entries without a resource dropped; several Patients: `choose` list, or keep one chosen Patient; every change listed. EMR 2026-12-12; selftest ok, `test/import-convert.test.js` 1/1; checker unchanged
  - (finished rows S12.17b are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [~] **S12.17c** [EMR] Import screen: show the changes, and a choose-Patient list that sends the pick. Done when: the screen stages a two-Patient file after a pick (browser check). Built 2026-12-12: new `public/import-view.js` (wording, pure), `public/import.js` (`stageChosenFile`: changes list, choose-Patient buttons that send `?patient=`, changes also on a refusal), `public/index.html`; `test/import-view.test.js` 3/3. **Not seen in a browser** (no PostgreSQL or Playwright here; no import browser check script exists yet): to look at: stage a two-Patient transaction file, pick one, see the batch and the change list; check at 1280 and 390 wide
- [~] **S12.18** [EMR] Show what the import left out (types not taken, ICD-coded places, text-only codes) with a reason each. Built 2026-12-12: new pure `src/import/left-out.js` (`splitLeftOut`: types that are not chart types, such as Practitioner, Organization, Claim, and any resource with an ICD coding anywhere, are left out whole with a reason; a Patient is never left out, the checker refuses the file; no code is changed); `POST /api/import/stage` runs it after the converter, answers `leftOut { total, byType, items }` (items at most 200) on 201, 400 INVALID and the new 400 `NOTHING_TO_IMPORT` (every item left out, nothing staged); Import screen lists left-out items and text-only places (`public/import-view.js`, `import.js`, `index.html`). `test/import-left-out.test.js` 4/4, route test added in `import-stage-convert.test.js`; 17 import tests pass. Decisions made (tell me to change): an ICD-coded resource is left out whole rather than stripped of its code; text-only codes stay staged and are listed. **Not seen in a browser**; DB staging not run here
- [ ] **S12.19** [EMR] 3 outside sample files as test fixtures (big Synthea patient, HAPI-style example, a bad file) with their source in a README. Split 2026-12-12 into a and b (the HAPI file was not attached yet); tick when both are done
  - [~] **S12.19a** [EMR] Real Synthea transaction Bundle (owner's attachment, 600 entries, 2.2 MB, unedited) and a hand-edited bad file in `test/fixtures/import-outside/` with `README.md` (source of each, expected result); `test/import-outside.test.js` 2/2, all 19 import tests pass. **Finding: the real Synthea file is refused** (296 coding problems: survey Observations coded in LOINC, DiagnosticReports with two LOINC codings, CVX as primary vaccine code; 145 items left out first); so no "staged" file yet, see S12.20
  - [~] **S12.19b** [EMR] HAPI-style example: the owner has no real HAPI file (2026-12-12), so `hapi-style-searchset.json` is a **hand-written look-alike**, labelled so in the README (replace it if a real file turns up). Staged with a report: 2 references rewritten, 2 left out, 4 staged, 1 text-only place. `test/import-outside.test.js` 3/3
- [ ] **S12.20** [Owner] Decide whether a real Synthea patient should stage. Today `contracts/coding-rules.json` refuses it: (1) Observation that is not laboratory or vital-signs: LOINC primary refused, rule wants SNOMED CT (254 places in the sample); (2) DiagnosticReport with a second LOINC coding (29); (3) Immunization with CVX as primary coding (13; rule: SNOMED CT first, CVX only additional). Options: keep the rules (the file stays refused, with reasons), or allow the three on import only. Nothing is changed until you decide

## S13. CKD everywhere, installable diseases, a generator with every disease
> Added 2026-12-12 (owner). Do in order. Rules and decisions: `stages/S13-ckd-installable-diseases.md`.
- [x] **S13.01** [Case] `npm test` ends by itself; 1524 tests, 1470 pass, 0 fail, 54 skipped (no database), 36 s (2026-12-12)
- [x] **S13.02** [Market] CKD in `fhir/`: 3 files, `ckd-staging`, catalog and install list; both apps' own install code accepts them (2026-12-12)
- [x] **S13.03** [Cohort] CKD synthetic data from a `generator` block in `ckd.json`; new checkbox; all 7 `ckd_*` analytics non-empty and matching the bundle in V2 and V4; output without the option unchanged (2026-12-12; checkbox not seen in a browser)
- [x] **S13.04** [Case] `ckd` data profile from the `generator` block of `profiles/ckd.json`; `ckd-staging` on PostgreSQL, 40 patients: stages G2 to G5, A1 to A3, metformin checks (2026-12-12)
- [x] **S13.05** [Cohort, Case] Generators offer the diseases of the loaded modules and profiles that have a `generator` block (installed and on; not off or removed); tested with a made-up disease in both apps (Cohort `node synthetic-disease.js --selftest`, 21 checks; Case `test/synthetic-profiles.test.js`, full `npm test` 1472 pass, 0 fail). Cohort: new `GET /api/synthetic/diseases`, checkboxes built from it, unknown disease key refused (400). Case: `PROFILE_NAMES` worked out each time. Not seen in a browser; the install route and restart were not run end to end; the only Case generator kind is still the kidney shape (S13.08 makes it data driven) (2026-12-12)
- [ ] **S13.06** [Market] Pack checker (S12.05) with a required generator; CKD pack. Split 2026-12-12 into S13.06.1 to .4 (ids .1 to .4 because S13.06b and S13.06c are taken); tick this row when all four are done
  - [~] **S13.06.1** [Market] Pack manifest schema `scripts/pack-schema.js` (`vibe-disease-pack/1`, closed fields, exact versions and checksums, derived review rule); a pack must list a `cohortModules` or `caseProfiles` part to carry the generator; `caseProfiles` list added to the format. Done when: good manifest passes, every fault listed, no-generator pack refused with a message. Built: selftest 14 checks, `test/pack-schema.test.js` 4, Marketplace `node --test test/*.test.js` 241 pass, 0 fail, 30 skipped (no CCIS checkout); `docs/DISEASE_PACK.md` updated (2026-12-12)
  - [~] **S13.06.2** [Market] (first part of S12.05) `scripts/check-pack.js <pack-dir>` (and `--all`): manifest via the schema, every part exists with the exact version and checksum (`fhir/manifest.json`, `install-list.json`, encyclopedia index), dependsOn exists and has no cycle, **opens the generator carrier and names the part when it has no `generator` block**. Done when: passes on a good pack; names every fault of a broken one, including a missing generator. Built 2026-12-12: `test/check-pack.test.js` 10/10 (good pack; missing generator in a module and in a profile; unreleased, wrong version or checksum; changed file; all faults at once; review rule; dependsOn missing, wrong version, cycle; the real released CKD files pass, also from the command line); schema now accepts version `unversioned` for parts; Marketplace suite 251 pass, 0 fail, 30 skipped; catalog, install-list and relations checks pass
  - [ ] **S13.06.3** [Market] The other checks of `docs/DISEASE_PACK.md` section 4 (element codes, forms, relations resolve, signals end in a form or pathway, synthetic cases). Needs S12.04 open points A to G (recommended answers assumed; H open). Done when: each has a failing example in a test
  - [ ] **S13.06.4** [Market] CKD pack: `packs/ckd/pack.json`, `cases/rules.json`, generated cases; CI step `check-pack.js --all`. Done when: checker passes on the CKD pack and names a missing generator if the block is removed
- [ ] **S13.06b** [Cohort] DM2, HTN, CKD: installed by default, removable, reinstall from the Marketplace
- [ ] **S13.06c** [Case] The same in the Case app
- [ ] **S13.07** [Market, Cohort] Heart failure, Cohort, install first then use
- [ ] **S13.08** [Market, Case] Heart failure, Case
- [ ] **S13.09** [Market, Cohort] COPD, Cohort
- [ ] **S13.10** [Market, Case] COPD, Case
- [ ] **S13.11** [All] End to end: install, generate, analyse, remove

## Later, not scheduled
- Found 2026-12-12 (S13.02): Marketplace CI fails in `test/slice-e2e.test.js` (263 pass, 1 fail), the same on the commit before S13.02. The test needs the CCIS checkout, so it is skipped in a local run; because CI stops there, the later CI steps (including `check-market.js`) do not run.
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
| 2026-12-12 | run tests (database) | PostgreSQL 16 here: EMR 92 test files pass (one stale import test fixed), Case 207 and Cohort 21 files pass, `stack:e2e` passes, live-smoke passes 9 steps; S12.14c, S12.17b, S8.15d, S8.15e `[x]`; finished rows moved to the archive |
| 2026-12-12 | run tests | VCF 38/38, VCC 38/38, Market 232 pass 0 fail 30 skipped; real `dm2` module install check ok; S5.12c2d, S5.12d1 to d4, S5.12d, S12.07 now `[x]` |
| 2026-12-12 | S12.07 | Market: synthetic case generator `scripts/pack-cases.js` (four outcomes, dates relative to today, `--check`); `pack-cases.test.js` 6/6; Market `c1f1045` |
| 2026-12-12 | S5.12d4 | VCF: install pins `module` ends (install-list `disease-module`, checksum, version, record `modules`); admin lists them as `module`; `npm test` 38/38; VCF `5e7d040` |
