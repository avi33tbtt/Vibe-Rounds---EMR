# Tracker (small index; read this first)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

**NEXT: W05 (S18.02) in `plan/M1.md`, `[!]` blocked: owner choice needed (see `tracker/S18.md`).**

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
| M8 | Release | 0 / 5 | [plan/M8.md](plan/M8.md) |

Map of the whole plan: `FHIR_STACK_PLAN.md`. Stage counts and parked items: `plan/STAGES.md`. Found issues: `tracker/LATER.md`.

## Direction (owner 2026-12-14, E-12)
Connect any FHIR EMR. Each repo keeps its own storage (the EMR already stores FHIR R4 resources; earlier "openEHR-like" wording was wrong, see the assessment). VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source through standards (FHIR R4, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART). **One recommender: VCF.** Our EMR already stores FHIR R4 resources (versioned, in PostgreSQL) and is one FHIR source, a client of VCF, and the reference for other EMRs; its core stands on its own. A stock HAPI server is the proof. Automatic adaptation to an uploaded profile is out of scope; a validation report is in (S21.02). Note: `stages/S19-S21-fhir-native.md`. Audit: `AUDIT_2026-12-14.md`.

## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-14 | S18.02 | first check failed: a VCC snapshot of the Marketplace lacks `encyclopedia/index.json` and `install-list.json`; row `[!]`, no code changed |
| 2026-12-14 | S0.12a, W04 | existing browser checks run in CI, green; `CI` fixed (ubuntu-24.04); S0.12b (VCC graph, Import tab checks) open |
| 2026-12-14 | plan | work list split into `plan/M1.md` to `M8.md` (W01 to W71); W04 set to `[~]`; no code changed |
