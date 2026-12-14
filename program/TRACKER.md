# Tracker MAIN (index only)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08. Split into main and archive 2026-12-10; split by stage 2026-12-14.

**`do next` = the first unticked `W` row.** When it finishes: tick the `W` row here, tick its row in the stage file, add a log line (keep the last 5). Rows only get a `W` number when they can be built or decided; everything else is in `PARKED.md` or `LATER.md`.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

**Read order for `do next`:** this file (the work list below) -> the stage file of the first unticked `W` row (`tracker/Sxx.md`, find the row by its id) -> only the repo files the row names. Do **not** read other stage files, `LATER.md`, `PARKED.md` or `TRACKER_ARCHIVE.md` unless asked.

**Archive rule:** finished rows live in `TRACKER_ARCHIVE.md`. Move rows there in one batch after about 5 rows turn `[x]` (or at a stage end), taking them from the stage file. When a task finishes, tick it in its stage file, update the counts and **Next** here, and add one line to the log below (keep the last 5).

## Direction (owner 2026-12-14, E-12)
Connect any FHIR EMR. Each repo keeps its own storage (the EMR already stores FHIR R4 resources; earlier "openEHR-like" wording was wrong, see the assessment). VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source through standards (FHIR R4, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART). **One recommender: VCF.** Our EMR already stores FHIR R4 resources (versioned, in PostgreSQL) and is one FHIR source, a client of VCF, and the reference for other EMRs; its core stands on its own. A stock HAPI server is the proof. Automatic adaptation to an uploaded profile is out of scope; a validation report is in (S21.02). Note: `stages/S19-S21-fhir-native.md`. Audit: `AUDIT_2026-12-14.md`.

## Work list (in order; `who`: C = Claude builds, O = owner decides or acts)
### Phase 1. Know what exists, trust the base
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [x] W01 | S19.01 | Assess what each repo takes in and gives out against the FHIR connection list | C | DONE: `docs/FHIR_CONNECT_ASSESSMENT.md` |
| [x] W02 | S19.02 | Decide tiers, resource set, fate of the feed, login, HAPI as reference (D-19a to f) | O | DONE: D-19a to f in `DECISIONS.md` |
| [ ] W03 | S0.11 | Tick pass on the 45 `[~]` rows, then archive batch | C | no `[~]` without a reason; no `[x]` in stage files |
| [ ] W04 | S0.12 | Browser checks in CI (headless Chromium) | C | checks run on push; browser `[~]` rows ticked or fixed |
### Phase 2. Marketplace tab (today's format, no rework)
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [ ] W05 | S18.02 | Sync: verified Marketplace cache | C | test: first, updated, up to date, bad checksum |
| [ ] W06 | S18.03 | Routes and `market:admin` permission | C | database test |
| [ ] W07 | S18.04 | The tab: items, sync, install, uninstall | C | browser check 1280 and 390 |
| [ ] W08 | S18.05 | Which items come installed on first start | O | answer |
### Phase 3. Connect any FHIR EMR
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [ ] W09 | S19.03 | EMR FHIR read and search layer over the existing FHIR store, and CapabilityStatement | C | validator accepts samples; database test |
| [ ] W43 | S19.09 | SMART on FHIR login and app launch (D-19e; split first) | C | test app launches and reads within its scopes; backend client gets a token |
| [ ] W10 | S19.04 | Stock HAPI server loaded with synthetic patients | C | one command starts it, a read returns patients |
| [ ] W11 | S19.05 | Prove the existing Case and Cohort FHIR-server connectors against HAPI and our EMR | C | same counts from our EMR and HAPI |
| [ ] W12 | S19.06 | VCF honours CDS Hooks `fhirServer` when prefetch is missing | C | HAPI fever patient gets the same suggestion |
| [ ] W13 | S19.07 | Retire the `fhir_*` feed (if W02 says so) | C | suites pass on ingest; feed code gone |
| [ ] W14 | S19.08 | Tier test kit for vendors | C | our EMR passes tier 3, HAPI tier 1 |
### Phase 4. Standard shapes (SDC, CDS Hooks)
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [ ] W15 | S20.01 | Design note: items as Questionnaire, PlanDefinition, cards | O+C | open points answered |
| [ ] W16 | S20.04b | Rule can test a value against a limit with a unit (was S16.02) | C | parity cases pass, wrong unit refused |
| [ ] W17 | S20.02 | Forms made from element ids (was S5.18, a to d) | C | form matches hand-written drafts; browser check |
| [ ] W18 | S20.03 | Element components, e.g. blood pressure (was S7.13) | C | checker accepts BP, refuses a bad part |
| [ ] W19 | S20.04 | VCF serves SDC `$populate` and `$extract` | C | fever form populated from HAPI, extract written to HAPI |
| [ ] W20 | S20.05 | CDS Hooks and `$apply` contract; EMR becomes a client | C | our EMR and HAPI get the same cards |
| [ ] W21 | S20.07 | Remove the EMR's own engine | C | EMR suite passes; fever demo suggests through VCF |
### Phase 5. Profile packs
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [ ] W22 | S21.01 | Pack format; fields a profile needs that the EMR lacks | O+C | written and answered |
| [ ] W23 | S21.02 | Validation report against an installed pack (no auto-adapt) | C | bad sample refused with reason |
| [ ] W24 | S21.03 | ABDM pack | C | sample OP consult Bundle validates |
| [ ] W25 | S21.04 | US Core pack | C | sample encounter validates |
| [ ] W26 | S21.05 | Reviewed Bundle import | C | three outside files import; bad file refused |
### Phase 6. Reference EMR features (optional layer; core must work without them)
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [ ] W27 | S14.10 | Encounter record view with the reason for each item | C | fever encounter shows item and reason |
| [ ] W28 | S14.13 | Record one full encounter on the live EMR | O | done |
| [ ] W29 | S15.01 | OPD, IPD, emergency journeys design note | O+C | open points answered |
| [ ] W30 | S15.02 to S15.07 | Vitals set, SOAP template and Composition, OPD consult form, saves accept the encounter, OPD fever visit end to end | C | browser check; core works with content removed |
| [ ] W31 | S15.08 | Use the OPD visit, say what is missing | O | written feedback |
| [ ] W32 | S16.01 | Design note: value rules, accept or skip, due list | O+C | open points answered |
| [ ] W33 | S16.03 to S16.08 | Fever and snake bite relations, CarePlan add or skip, due list, fever chart, timeline, consistency | C | per row |
| [ ] W34 | S16.10 | Demo stories end to end | C | fever and snake bite stories run |
| [ ] W35 | S17.03 | One check for design consistency | C | planted fault of each kind fails |
### Phase 7. Content and review (owner-paced; any time after W03)
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [ ] W36 | S7.10c, S7.10 | Clinical review of the encyclopedia slice, then finish 8.1 to 8.4 | O then C | named reviewer sets status |
| [ ] W37 | S5.02 | Review the two draft relation sets (fever, HbA1c) and write HTN blood pressure | O then C | reviewer named or kept draft |
| [ ] W38 | S12.12, S12.11 | Fever pack (pick the generator carrier), HTN pack | O then C | pack checker passes |
| [ ] W39 | S7.07 | Publish released VCF forms under `fhir/` | C | catalog lists them |
### Phase 8. Connectome and owner checks
| W | Row | Task | Who | Done when |
|---|---|---|---|---|
| [ ] W40 | S8.04 to S8.07 | Visual graph canvas and modes: tick after browser checks (W04) | C | UI checks pass |
| [ ] W41 | S8.09 | Browse the connectome yourself | O | done |
| [ ] W42 | S0.02, S17.02 | OpenRouter key run for VCF AI; review the authoring guide | O | done |

**Parked (not on the list, with reasons):** terminology (S10, after 1 January 2027), user guide (S11), release tags (S8.15), snake bite pack (S12.13), the old S9: `tracker/PARKED.md`. Found issues: `tracker/LATER.md`.

## Stage files (row detail; work order is the list above)
| Stage | Done / total | Open rows | Design note |
|---|---|---|---|
| S0 Baseline: prove what exists, decide what is open | 8 / 12 (1 parked) | [tracker/S0.md](tracker/S0.md) | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S18 Marketplace tab: sync, install, uninstall | 1 / 5 | [tracker/S18.md](tracker/S18.md) | [stages/S18-marketplace-tab.md](stages/S18-marketplace-tab.md) |
| S19 Connect any FHIR EMR: read API, ingest, tiers, HAPI test (NEW) | 2 / 10 | [tracker/S19.md](tracker/S19.md) | [stages/S19-S21-fhir-native.md](stages/S19-S21-fhir-native.md) |
| S20 Forms, pathways, recommender in standard shapes (SDC, CDS Hooks); Marketplace tab (NEW) | 0 / 7 | [tracker/S20.md](tracker/S20.md) | [stages/S19-S21-fhir-native.md](stages/S19-S21-fhir-native.md) |
| S21 FHIR profile packs: ABDM first, US Core second (NEW, replaces S9) | 0 / 5 | [tracker/S21.md](tracker/S21.md) | [stages/S19-S21-fhir-native.md](stages/S19-S21-fhir-native.md) |
| S14 Context engine in the EMR: elements and pathways build the encounter | 8 / 13 (2 parked) | [tracker/S14.md](tracker/S14.md) | [stages/S14-context-engine.md](stages/S14-context-engine.md) |
| S15 EMR core as contextual elements and pathways | 0 / 8 | [tracker/S15.md](tracker/S15.md) | [stages/S15-contextual-emr-core.md](stages/S15-contextual-emr-core.md) |
| S16 Intelligent follow-up: values, chosen pathways, due list, timeline | 0 / 10 (1 parked, 1 moved to S20) | [tracker/S16.md](tracker/S16.md) | [stages/S16-S17-followup-authoring.md](stages/S16-S17-followup-authoring.md) |
| S17 Authoring process | 0 / 3 | [tracker/S17.md](tracker/S17.md) | [stages/S16-S17-followup-authoring.md](stages/S16-S17-followup-authoring.md) |
| S1 Shared contracts and scaffold | 7 / 7 | none (stage done) | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 6 / 6 | none (stage done) | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 11 / 11 | [tracker/S3.md](tracker/S3.md) | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 8 / 8 | [tracker/S4.md](tracker/S4.md) | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 15 / 17 (2 moved to S20) | [tracker/S5.md](tracker/S5.md) | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 23 / 23 | [tracker/S6.md](tracker/S6.md) | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 10 / 12 (1 moved to S20) | [tracker/S7.md](tracker/S7.md) | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 8 / 15 (2 parked) | [tracker/S8.md](tracker/S8.md) | [stages/S8-release.md](stages/S8-release.md) |
| S12 Disease packs, pathways in the EMR, demo switch, two connected apps | 2 / 19 (5 parked) | [tracker/S12.md](tracker/S12.md) | [stages/S12-disease-packs.md](stages/S12-disease-packs.md) |
| S13 CKD everywhere, installable diseases, generator with every disease | 10 / 13 | [tracker/S13.md](tracker/S13.md) | [stages/S13-ckd-installable-diseases.md](stages/S13-ckd-installable-diseases.md) |

## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-14 | S19.02, W02 | owner answered D-19a to f; full SMART on FHIR chosen, new row S19.09 (W43, after W09); no code changed |
| 2026-12-14 | S19.01, W01 | assessment written (`docs/FHIR_CONNECT_ASSESSMENT.md`): EMR already stores FHIR resources; Case and Cohort already connect to any FHIR server; VCF takes a pushed Bundle; W09, W11, W12, W19, W20 reworded; no code changed |
| 2026-12-14 | S19.00 | audit of all 101 open rows (`AUDIT_2026-12-14.md`); direction changed to E-12 (connect any FHIR EMR): S19 to S21 rewritten, S0.11 tick pass and S0.12 browser checks in CI added; no code changed |
| 2026-12-14 | S19.00 | tracker sorted: 11 rows and stages S9, S10, S11 parked (`tracker/PARKED.md`), S5.18 and S7.13 moved to S20, new stages S19 to S21 for the FHIR-native direction (E-11); no code changed |
| 2026-12-14 | S18.01 | new stage S18 (Marketplace tab, 5 rows); install and uninstall of one item built, 8 unit tests pass, smoke on the real Marketplace; VCC `31c2b5c`: self-tests read counts from the manifest |
| 2026-12-14 | S14.09d, S14.09 | "Fill pathway" in the workspace with a value field per step; unit test and browser check (1280, 390) passed; EMR `npm test` all five repos run; VCC `bfe89e5` updated Marketplace counts and coverage doc |
| 2026-12-14 | tracker | archive batch and split by stage (`tracker/Sxx.md`); finished rows moved; `npm test` 216 pass, 280 skipped (database), no `[~]` ticked |
| 2026-12-14 | S5.18, S7.13 | rows added: forms made from the element library; no code changed |
| 2026-12-14 | S14.09c | element values saved with a pathway step in one transaction (`values`); database test written, not run (no PostgreSQL here) |
| 2026-12-14 | run tests | EMR `npm test` with PostgreSQL 16 and all five repos: 496 pass, 1 fail (stack e2e, fixed the same day in VCC `fae69e8`: 497 of 497); S14.08a, S14.09b, S14.09c ticked; 3 test fixes, 1 route fix, contract status examples updated |
| 2026-12-14 | run tests (other repos) | VCF 40/40, VCC 38, Market 290 pass, Case 1682 pass 1 open (Cohort pin drift, your decision), Cohort passes after a market-copy sync; S13.06.3c, S13.08b to d, S12.05, S12.11b, S12.12b ticked; browser checks not run |
