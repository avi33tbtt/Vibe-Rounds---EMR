# Work order (E-14)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14. This file is the order of the milestones. Milestone numbers are names, not positions. Within a file, rows run in the order shown.

| Pos | Milestone | What | Why here |
|---|---|---|---|
| 0 | M18 | Owner priority 2026-12-15: Case patterns, browser-only LLM in Case, Data Quality Engine in Case and Cohort (W174 to W194) | owner asked for these next; NEXT resumes at S20.05e4 after W194 |
| 1 | M0 | Reconcile: map, contracts, acceptance, owner session | cheap; stops rework |
| 2 | M1 | Trusted base and Marketplace tab (+ two CI fixes) | in flight; everything installs through it |
| 3 | M10 | Package format v2 and trust core (W73 to W77, S28.01 to S28.03) | must precede Studio, or content is migrated twice |
| 4 | M2 | Connect any FHIR EMR (+ interop design note, registry v0, adapters) | adapters and second source |
| 5 | M3 | Standard shapes: SDC, CDS Hooks, one recommender | same forms and cards on two systems |
| 6 | M11 | Interoperability v0 and **Demo 1** (ABDM and US Core packs, conformance, mapping) | the flagship demo, early and cheap |
| 7 | M12 | Signals and deterministic rules (**Scenario A**) | first governed package executing in an app |
| 8 | M4 | FHIR Studio | authoring screens on top of a settled format |
| 9 | M5 | Studio analytics | |
| 10 | M7 | Content review, Connectome, owner checks | reviews gate the standard library; owner rows can be done any time |
| 11 | M9 | Product: trust UI, companions, standard library (W78 to W88) | |
| 12 | M13 | EMR inbox and CIP minimum viable | contracts and mock first |
| 13 | M14 | PHR minimum viable | needs SMART (W43) |
| 14 | M15 | App-to-app flows, sleep example, **Scenario B** (manual route) | first real cross-app flows |
| 15 | M6 | Profile import and EMR features (OPD, follow-up, authoring check) | off the critical path; may fill gaps earlier |
| 16 | M16 | CIO, read only | needs stable APIs |
| 17 | M17 | Agentic and hybrid, Scenarios C and D, failure and security suites | hardest, most dependent |
| 18 | M8 | Release | last |

**Owner rows never block Claude rows.** If the next row is `[Owner]` or waits for an answer, NEXT moves to the next Claude row in the same or the next milestone and the owner row stays open. Rows that really need an answer first: W15, W72, S28.00 (gate M10), S30.00 (gates M14), S21.01 / W22 (gates M11).

**Rows moved (IDs unchanged):** W15 M3 to M0; W72 M9 to M0; W73 to W77 M9 to M10; W22 to W25 M6 to M11.

**Deviations from the draft in `ECOSYSTEM_PLAN.md` section 8** (made while applying it): conformance v0 sits in M11 because it needs W23 (S21.02); the rule package in M12 is hand written and checked, the Studio rule editor (M4) extends it; S25.06 (EMR trust policy) is in M10 with the rest of the trust core; M7 sits before M9 because reviews gate the standard library.
