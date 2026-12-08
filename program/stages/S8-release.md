# Stage S8: Explorer, interoperability, hardening, release

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** Finish what is useful but not on the critical path, then release.

**Exit gate:** Milestone M3: one command starts the stack and an end-to-end script passes.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S8.01 | VCC | T-075, T-076, T-076b explorer API, list browser, Marketplace view | checklist |
| S8.02 | VCC | T-077, T-078, T-079, T-079b graph canvas and modes | checklist |
| S8.03 | VCC | T-072, T-073, T-074 signal viewer, review screen, accessibility; integration EMR-3 | checklist |
| S8.04 | VCC | T-080 to T-084 FHIR client, CDS Hooks, docs, consumption proof, CCIS map stub | tests pass |
| S8.05 | EMR | E7.1 FHIR export and staged import | round trip |
| S8.06 | EMR | Stack script: PostgreSQL, EMR, VCF, VCC, both analytics apps; end-to-end test | one command, all ok |
| S8.07 | EMR | E7.3 HTTPS, backup, restore test; security review of every service | restore proven; findings listed |
| S8.08 | All | VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags | tagged |
