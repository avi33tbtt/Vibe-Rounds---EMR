# Stage S6: Signals from VCC-FHIR

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** Read-only, explainable signals in the chart.

**Exit gate:** Milestone M2: EMR shows forms and signals; a draft rule never shows outside demo mode.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S6.01 | VCC | T-020, T-022 LOINC subset and versioning | selftests |
| S6.02 | VCC | T-021 SNOMED CT loader and demo subset; integration EMR-1 (ICD as crosswalk only) | selftests, decision recorded |
| S6.03 | VCC | T-023 terminology edges | validate |
| S6.04 | VCC | T-030, T-031, T-032 FHIR extraction, fixtures (use S1.05), concept map | selftests |
| S6.05 | VCC | T-044, T-045 Marketplace sync and diff | selftests |
| S6.06 | VCC | T-050, T-051, T-053 builder, identity, graph queries | selftests |
| S6.07 | VCC | T-055, T-056 review state and update script | `npm run update` works |
| S6.08 | VCC | T-054 publisher (T-052 dropped: review is in the Marketplace) | immutable release |
| S6.09 | VCC | T-060, T-061 context resolver and signal engine | selftests |
| S6.10 | VCC | T-062, T-063, T-064 demo rules, wording, safety tests | tests pass |
| S6.11 | VCC | T-070 read-only API; integration EMR-2 signals contract | contract test with S1.05 |
| S6.12 | EMR | E6.1 signals panel | shows rule, version, matched, missing |
| S6.13 | VCC | Connectome slice contract (`../CONNECTOME_SLICES.md`) | selftests |
| S6.14 | VCC | Shared slice matcher | selftests |
| S6.15 | VCC | Export slices from a built connectome | same checksum twice |
| S6.16 | Market | Move VCF's relationships into the encyclopedia, review state unchanged | none became reviewed |
