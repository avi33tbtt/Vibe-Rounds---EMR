# Tracker (small index; read this first)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

**NEXT: W173 / S34.15b [Cohort], owner 2026-12-14: do first (S34.15 split a to e; a built: Cohort `3960f5c`, `synthetic-abdm.js` with OPConsultation). Synthetic data generator gets an option to make ABDM (Ayushman Bharat Digital Mission) FHIR R4 bundles, after `Nirmitee-tech/abdm-fhir-bundle-examples`. See `plan/M2.md`, first row.** Then: S20.04b (VCF `$populate` reads the patient from a listed FHIR server; S20.04 split a to d, a done: VCF `a5f314a`, `$populate` and `$extract` as FHIR Parameters; it unblocks W14 / S19.08c). W16 / S20.04b done (b1 Marketplace `8f2bc91`, b2 VCC `38cc396`, b3 VCF `87bc8c2`, b4 EMR `vendor/vcf/` pinned to `87bc8c2`). M2 is otherwise waiting: W14 / S19.08c waits for S20.04, S19.08d for a FHIR write in our EMR; W13 / S19.07 waits for the owner's condition (D-19h); T02 test stop runs on `run tests`. W158 / S27.03d built, waits for the first CI run of job `hapi`. W12 and W14 a, b done (CI green). W13 / S19.07: owner chose to keep the `fhir_*` feed for now (D-19h), waits for Case and Cohort suites on FHIR ingest only. W12 / S19.06b built, not run in CI (job `hapi`; VCF gives a HAPI fever patient the same card as with prefetch). S19.06a done (VCF). W11 / S19.05 done (both connectors, our EMR and HAPI, in CI). W10 / S19.04 done. Also open: S27.03d, W13, W14. W158 / S27.03a to c done. W157 / S27.02 done (`registry/`; `verified: false` until checked against running servers). W43 / S19.09 done. W09 / S19.03 a to c done, d built but not run (needs the validator on a machine that can reach packages.fhir.org, G8). T11 done. Install is in regular mode unless `EMR_MARKET_MODE=demo`. Real signing waits for the owner's key (G5). Open points and the governance plan (G1, 0 = unclear): `LAST_OPEN_TASKS.md`.**

**Last open tasks (governance plan G1, default 0 = unclear, and other open points): `LAST_OPEN_TASKS.md`.**

## Repo links
| Repo | Link | State |
|---|---|---|
| EMR (this tracker) | [Vibe-Rounds---EMR](https://github.com/avi33tbtt/Vibe-Rounds---EMR) | Active: system of record, programme hub |
| Marketplace | [Vibe-Rounds---Marketplace](https://github.com/avi33tbtt/Vibe-Rounds---Marketplace) | Active: shared content |
| VCF | [VibeRounds-Context-Forms---VCF](https://github.com/avi33tbtt/VibeRounds-Context-Forms---VCF) | Active: context forms, recommender |
| VCC (Connectome) | [VibeRounds-Clinical-Connectome-VCC-FHIR](https://github.com/avi33tbtt/VibeRounds-Clinical-Connectome-VCC-FHIR) | Active: knowledge and signals |
| Case | [VibeRounds-Case-Based-Clinical-Analytics-App](https://github.com/avi33tbtt/VibeRounds-Case-Based-Clinical-Analytics-App) | Active: case analytics |
| Cohort | [VibeRounds-Clinical-Analytics-App](https://github.com/avi33tbtt/VibeRounds-Clinical-Analytics-App) | Active: cohort analytics |
| CIP | [Vibe-Rounds-Contextual-Interaction-Platform](https://github.com/avi33tbtt/Vibe-Rounds-Contextual-Interaction-Platform) | Scaffold (S29) |
| PHR | [Vibe-Rounds---PHR](https://github.com/avi33tbtt/Vibe-Rounds---PHR) | Not built yet (S30) |
| CCIS | [Vibe-Rounds---CCIS](https://github.com/avi33tbtt/Vibe-Rounds---CCIS) | Legacy, read only (CI still uses it) |
| Studio (old) | [Vibe-Rounds---Clinical-Intelligence-Studio](https://github.com/avi33tbtt/Vibe-Rounds---Clinical-Intelligence-Studio) | Legacy, read only |
| EMR Enhancer (old) | [Vibe-Rounds---EMR-Enhancer-App](https://github.com/avi33tbtt/Vibe-Rounds---EMR-Enhancer-App) | Legacy, read only |

CIO has no repo yet (created when its wave starts, D-N5).

## How to read (keeps context small)
1. This file.
2. Only the one `plan/Mx.md` named under NEXT.
3. Only the file in that row's "Open only" column, and in it only that row.
4. Only the repo files the row needs.

`do next` = the first `[ ]` row of that plan file. When it finishes: mark it there and in its stage file, update **NEXT** and the counts here, add one log line (keep 3). If the plan file has no `[ ]` row left, NEXT moves to the next milestone.

**Tests:** only at the `T` rows (test stops) in the plan files.

Status: `[ ]` to do, `[~]` built but not checked, `[x]` done and checked, `[!]` blocked (say why).

## Milestones (work order is `ORDER.md`; this table is in that order)
| M | What | Done | File |
|---|---|---|---|
| M0 | Reconcile: repo map, contracts, order | 6 / 10 | [plan/M0.md](plan/M0.md) |
| M1 | Trusted base and Marketplace tab | 9 / 11 | [plan/M1.md](plan/M1.md) |
| M10 | Package format v2 and trust core | 9 / 13 | [plan/M10.md](plan/M10.md) |
| M2 | Connect any FHIR EMR | 6 / 12 | [plan/M2.md](plan/M2.md) |
| M3 | Standard shapes: SDC, CDS Hooks, one recommender | 0 / 8 | [plan/M3.md](plan/M3.md) |
| M11 | Interoperability v0 and Demo 1 (one package, two FHIR systems) | 0 / 16 | [plan/M11.md](plan/M11.md) |
| M12 | Signals and deterministic rules (Scenario A) | 0 / 6 | [plan/M12.md](plan/M12.md) |
| M4 | FHIR Studio: elements, forms, pathways, rules | 0 / 16 | [plan/M4.md](plan/M4.md) |
| M5 | Studio analytics | 0 / 11 | [plan/M5.md](plan/M5.md) |
| M7 | Content review, Connectome and owner checks | 1 / 8 | [plan/M7.md](plan/M7.md) |
| M9 | Product: trust UI, companions, standard library | 0 / 19 | [plan/M9.md](plan/M9.md) |
| M13 | EMR inbox and CIP minimum viable | 0 / 10 | [plan/M13.md](plan/M13.md) |
| M14 | PHR minimum viable | 0 / 6 | [plan/M14.md](plan/M14.md) |
| M15 | App-to-app flows (Scenario B, sleep example) | 0 / 13 | [plan/M15.md](plan/M15.md) |
| M6 | Profile import and EMR features | 0 / 12 | [plan/M6.md](plan/M6.md) |
| M16 | CIO, read only | 0 / 7 | [plan/M16.md](plan/M16.md) |
| M17 | Agentic and hybrid, cross-app validation | 0 / 8 | [plan/M17.md](plan/M17.md) |
| M8 | Release | 0 / 5 | [plan/M8.md](plan/M8.md) |

One tracker for all work (owner 2026-12-14): the open rows of the Case and Cohort apps are rows W159 to W173 in M2, M4, M7, M9, M10 and M11 (stage S34, `tracker/S34.md`), each with its original Case or Cohort id.

Map of the whole plan: `FHIR_STACK_PLAN.md`. Stage counts and parked items: `plan/STAGES.md`. Found issues: `tracker/LATER.md`.

## Direction (owner 2026-12-14, E-12)
Connect any FHIR EMR. Each repo keeps its own storage (the EMR already stores FHIR R4 resources; earlier "openEHR-like" wording was wrong, see the assessment). VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source through standards (FHIR R4, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART). **One recommender: VCF.** Our EMR already stores FHIR R4 resources (versioned, in PostgreSQL) and is one FHIR source, a client of VCF, and the reference for other EMRs; its core stands on its own. A stock HAPI server is the proof. Automatic adaptation to an uploaded profile is out of scope; a validation report is in (S21.02). Note: `stages/S19-S21-fhir-native.md`. Audit: `AUDIT_2026-12-14.md`.

## Product direction (owner 2026-12-14, E-13)
The work is now productization, not only integration. The Marketplace is open: anyone (person, lab, hospital, government) publishes; each EMR admin chooses what to trust. AI fills the Marketplace with drafts, clinicians review, and the reviewed set becomes the Vibe Rounds standard library, with other publishers beside it. Items can be linked (pathway, its Case analytics, its Cohort analytics) so using a pathway offers its analytics. The Connectome shows content from one, several or all publishers. Plan: `plan/M9.md`, note `stages/S25-product-library.md`.

## Ecosystem direction (owner go-ahead 2026-12-14, E-14)
Eight repos plus a CIO, three flows kept apart (intelligence, execution, app to app), one package contract (Marketplace format v2) for rules, agentic and hybrid packages, an interoperability layer (registry, adapters, conformance engine, mapping engine), and PHR and CIP built to a minimum viable foundation before any "integrated" claim. Milestones M0 and M10 to M17, stages S26 to S33. Order: `ORDER.md`. Reasoning and audit: `ECOSYSTEM_PLAN.md`. Contracts: `CONTRACTS.md`. Decisions D-26a to m: `stages/S26-S33-ecosystem.md`. Open: D-26h (PHR stack), D-26k (clinical reviewer names).

## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-14 | W173 | S34.15 split a to e (M row); a `[~]`: Cohort `3960f5c`, `synthetic-abdm.js` (OPConsultation, `check()`, selftest ok), MIT notice; NEXT S34.15b |
| 2026-12-14 | W16 | S20.04b4 `[x]`, so S20.04b `[x]`: EMR `vendor/vcf/` `matcher.js` and `when.js` copied from VCF `87bc8c2`, `pin.json` updated; `npm test` with PostgreSQL 16 and the real VCF: 638 tests, 618 pass, 0 fail, 20 skipped |
| 2026-12-14 | W16 | S20.04b3 `[x]`: VCF `87bc8c2`, `when.js` and `matcher.js` vendored from VCC `38cc396`; slice suggestions pass value and unit; value cases on the slice path (above, at the limit, wrong unit gives a gap); `npm test` 42 of 42 |
| 2026-12-14 | W16 | S20.04b split b1 to b4; b1 `[x]`: Marketplace `8f2bc91`, value-with-unit condition and unit check, 324 pass, 31 skipped |
| 2026-12-14 | W158 | S27.03d `[~]`: `scripts/compare-canonical.js` (adapter output from HAPI and our EMR, each patient, records compared), step in job `hapi`; 2 tests pass. CI `f8978a7` and `3513f29` green: W12 (S19.06b) and S19.08a, b ticked `[x]` |
