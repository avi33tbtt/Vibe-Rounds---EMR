# Tracker (small index; read this first)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

**NEXT: W97 (S0.13) in `plan/M1.md`.** (W07 is built; its browser check at 1280 and 390 is still open and comes with T01.) (M0 has only owner-answer rows left: W15, W72, W95, W96.)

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
| M1 | Trusted base and Marketplace tab | 4 / 11 | [plan/M1.md](plan/M1.md) |
| M10 | Package format v2 and trust core | 0 / 13 | [plan/M10.md](plan/M10.md) |
| M2 | Connect any FHIR EMR | 0 / 11 | [plan/M2.md](plan/M2.md) |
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

One tracker for all work (owner 2026-12-14): the open rows of the Case and Cohort apps are rows W159 to W172 in M4, M7, M9, M10 and M11 (stage S34, `tracker/S34.md`), each with its original Case or Cohort id.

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
| 2026-12-14 | S18.04, W07 | `[~]` Marketplace tab (admin only): items by type with Installed, Draft and Newer-version marks, Sync, Install, Uninstall with in-page confirmation, refusals in words; `test/market-view.test.js` 4 pass; browser check at 1280 and 390 not done (no browser here) |
| 2026-12-14 | S18.03, W06 | `[x]` Marketplace routes (items, sync, install, uninstall), permission `market:admin` admin only, audited, refusals in words; `test/server-market-db.test.js` 6 pass on PostgreSQL 16, related suites 32 pass; full suite not run (next test stop T01) |
| 2026-12-14 | S26.06, W94 | `[x]` docs fixes: Marketplace README (publisher VCF, CCIS legacy) `4726e76`; CIP README, architecture, roadmap, changelog (current repo names, hub links) `dab94c7`; docs only; NEXT moved to W06 as M0 waits for owner answers |
