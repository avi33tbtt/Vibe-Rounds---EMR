# Stage S7: Marketplace: pathways, encyclopedia, analytics modules

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** One verified place for shared knowledge.

**Exit gate:** Each consumer reads DM2 and HTN content from the Marketplace with checksums verified.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S7.01 | Market | Integration EMR-1: coding coverage report for `fhir/` | no package matches only by ICD or local code |
| S7.02 | Market | Encyclopedia 1.1 to 1.5 element schema, bindings, validator | elements validate |
| S7.03 | Market | Encyclopedia 2.1 to 2.5 terminology and crosswalks | coverage report |
| S7.04 | Market | Encyclopedia 3.1 to 3.4 relationships | validator and queries pass |
| S7.05 | Market | Encyclopedia 4.1 to 4.6 artifact types and packaging | packages validate |
| S7.06 | Market | Encyclopedia 5.1 to 5.3 projections | FHIR output validates |
| S7.07 | Market | Publish VCF and VCC releases under `fhir/`, not `ccis-market/1` (see VCF `docs/ARTEFACT-PROPOSAL.md`) | listed in manifest and catalog |
| S7.08 | Market | Encyclopedia 6.1 to 6.5 suggestion engine. First decide how it differs from VCF and VCC, so there are not three suggestion engines | decision recorded; then built or dropped |
| S7.09 | Market | Encyclopedia 7.1, 7.3, 7.4 consumers (7.2 and Studio belong to the CCIS side) | consumers read it |
| S7.10 | Market | Encyclopedia 8.1 to 8.4 slice, end to end, clinical review, gaps | gap list |
| S7.11 | Market | Fever pathway, fever chart and a slice per package | checksums verify |
| S7.12 | Market | Install list for the Case and Cohort apps, checked in CI | apps list from it alone |
