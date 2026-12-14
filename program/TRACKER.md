# Tracker (small index; read this first)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

**NEXT: W06 (S18.03) in `plan/M1.md`.**

## How to read (keeps context small)
1. This file.
2. Only the one `plan/Mx.md` named under NEXT.
3. Only the file in that row's "Open only" column, and in it only that row.
4. Only the repo files the row needs.

`do next` = the first `[ ]` row of that plan file. When it finishes: mark it there and in its stage file, update **NEXT** and the counts here, add one log line (keep 3). If the plan file has no `[ ]` row left, NEXT moves to the next milestone.

**Tests:** only at the `T` rows (test stops) in the plan files.

Status: `[ ]` to do, `[~]` built but not checked, `[x]` done and checked, `[!]` blocked (say why).

## Milestones (in this order)
| M | What | Done | File |
|---|---|---|---|
| M1 | Trusted base and Marketplace tab | 3 / 9 | [plan/M1.md](plan/M1.md) |
| M2 | Connect any FHIR EMR | 0 / 8 | [plan/M2.md](plan/M2.md) |
| M3 | Standard shapes: SDC, CDS Hooks, one recommender | 0 / 9 | [plan/M3.md](plan/M3.md) |
| M4 | FHIR Studio: elements, forms, pathways, rules | 0 / 15 | [plan/M4.md](plan/M4.md) |
| M5 | Studio analytics | 0 / 11 | [plan/M5.md](plan/M5.md) |
| M6 | Profile packs and EMR features | 0 / 16 | [plan/M6.md](plan/M6.md) |
| M7 | Content review, Connectome and owner checks | 1 / 7 | [plan/M7.md](plan/M7.md) |
| M9 | Product: publishers, trust, standard library (before M8) | 0 / 18 | [plan/M9.md](plan/M9.md) |
| M8 | Release | 0 / 5 | [plan/M8.md](plan/M8.md) |

Map of the whole plan: `FHIR_STACK_PLAN.md`. Stage counts and parked items: `plan/STAGES.md`. Found issues: `tracker/LATER.md`.

## Direction (owner 2026-12-14, E-12)
Connect any FHIR EMR. Each repo keeps its own storage (the EMR already stores FHIR R4 resources; earlier "openEHR-like" wording was wrong, see the assessment). VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source through standards (FHIR R4, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART). **One recommender: VCF.** Our EMR already stores FHIR R4 resources (versioned, in PostgreSQL) and is one FHIR source, a client of VCF, and the reference for other EMRs; its core stands on its own. A stock HAPI server is the proof. Automatic adaptation to an uploaded profile is out of scope; a validation report is in (S21.02). Note: `stages/S19-S21-fhir-native.md`. Audit: `AUDIT_2026-12-14.md`.

## Product direction (owner 2026-12-14, E-13)
The work is now productization, not only integration. The Marketplace is open: anyone (person, lab, hospital, government) publishes; each EMR admin chooses what to trust. AI fills the Marketplace with drafts, clinicians review, and the reviewed set becomes the Vibe Rounds standard library, with other publishers beside it. Items can be linked (pathway, its Case analytics, its Cohort analytics) so using a pathway offers its analytics. The Connectome shows content from one, several or all publishers. Plan: `plan/M9.md`, note `stages/S25-product-library.md`.

## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-14 | S25, M9 | productization plan added: publishers, trust levels, linked analytics, Connectome by publisher, standard library (W72 to W88); plan only, no code changed |
| 2026-12-14 | S18.02, W05 | `[~]` `market-sync.js` + vendored VCC `reader.js`/`sync.js`; the two list files are read from the local clone and verified; 3 tests pass |
| 2026-12-14 | S0.12a, W04 | existing browser checks run in CI, green; `CI` fixed (ubuntu-24.04); S0.12b (VCC graph, Import tab checks) open |
