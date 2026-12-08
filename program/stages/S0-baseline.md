# Stage S0: Baseline: prove what exists, decide what is open

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** Start from a tested state. Much is built but never run.

**Exit gate:** Every repo's tests pass (or failures are written down) and all S0 decisions are recorded.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S0.01 | VCF | Run tests for the built-untested rows T-031, T-033, T-034, T-041, T-051, T-052a/b, T-074, T-091; fix failures | `npm test` passes; those rows ticked |
| S0.02 | VCF | Run tests and browser checks for T-100a/b, T-101, T-102 and T-072e (UI-CHECK) | selftests and UI-CHECK steps pass; T-052, T-072, T-100 ticked |
| S0.03 | VCC | Run `npm test` on the current main; record the baseline | pass count written in VCC `CHANGES.md` |
| S0.04 | Case | Run IMPROVE_PLAN SNAPSHOT test list (steps 1 to 4); then TASKS.md E5, F4 | `npm run smoke` and `npm test` pass on a throwaway database |
| S0.05 | Case | IMPROVE_PLAN T16 (screenshots, docs) and the pending deletions in its SNAPSHOT | T16 ticked |
| S0.06 | Cohort | Run tests for disease rows E4, F5; then F4, G1 (DISEASE_MODULE tracker) | `npm test`, `check:disease` pass |
| S0.07 | Cohort | `PLAN.md` checklist is all unticked: check the code and tick or keep each line | checklist matches the code |
| S0.08 | Market | Run `scripts/check-market.js` and CI | clean run |
| S0.09 | Owner | Confirm D-01 to D-07 in MASTER_PLAN section 4 (EMR E0.2) | each marked Confirmed or changed |
| S0.10 | Owner | Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts | enquiry sent, date noted. Demo subsets are used meanwhile |
