# Stage S2: EMR core and terminology

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** A coded, versioned, audited FHIR record store.

**Exit gate:** A synthetic patient can be written, versioned and marked entered-in-error through the API.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S2.01 | EMR | E1.1 schema `emr`, append-only triggers | UPDATE and DELETE refused |
| S2.02 | EMR | E1.2 auth, roles, audit | permission matrix passes |
| S2.03 | EMR | E1.3 resource store with versions and validation | history test passes |
| S2.04 | EMR | E2.1 terminology demo subset and search | selftest passes |
| S2.05 | EMR | E2.3 coding-rule validator | ICD or wrong system refused |
| S2.06 | EMR | E2.2 loaders for RF2, LOINC, RxNorm | synthetic release files load |
