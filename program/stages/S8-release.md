# Stage S8: Visual Connectome explorer, interoperability, hardening, release

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** Browse the Connectome visually (details: VCC `PLAN.md` section 3, "Connectome explorer & update"), then finish and release.

**Exit gate:** Milestone M3: you can browse the Connectome visually in the UI, one command starts the stack and an end-to-end script passes.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S8.01 | VCC | T-075 explorer API (read-only) | status, nodes, neighbours and path routes pass their tests |
| S8.02 | VCC | T-076 searchable list browser with filters | concepts, packages, relationships searchable |
| S8.03 | VCC | T-076b Marketplace value view | every package listed with status, links and gaps |
| S8.04 | VCC | T-077 **visual graph canvas** (Cytoscape.js vendored, no CDN) | search a concept, see it drawn, expand neighbours; node cap with "N more hidden" |
| S8.05 | VCC | T-078 detail panel and version history | click a node or edge to see its codes, class, review state, evidence |
| S8.06 | VCC | T-079 four browsing modes: global, concept, pathway, analytics | each mode works in a browser |
| S8.07 | VCC | T-079b shortest path and subgraph export | path between two concepts is drawn; export validates |
| S8.08 | EMR | Open the visual explorer from a chart, problem or signal, at that concept (no patient data sent, only the code) | clicking a signal opens its concept in the graph |
| S8.09 | Owner | Browse the connectome yourself: DM2 and HTN, all four modes, `Reviewed only` and `Show all` | you accept it, or list fixes as new rows |
| S8.10 | VCC | T-072, T-073, T-074 signal viewer, review screen, accessibility; integration EMR-3 | checklist |
| S8.11 | VCC | T-080 to T-084 FHIR client, CDS Hooks, docs, consumption proof, CCIS map stub | tests pass |
| S8.12 | EMR | E7.1 FHIR export and staged import (a to d) | round trip |
| S8.13 | EMR | Stack script: PostgreSQL, EMR, VCF, VCC, both analytics apps; end-to-end test | one command, all ok |
| S8.14 | EMR | E7.3 HTTPS, backup, restore test; security review of every service | restore proven; findings listed |
| S8.15 | All | VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags | tagged |
