# Stage S10: Real terminology across the whole ecosystem

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Added 2026-12-10 at the owner's request.

**Starts after:** S9 complete.

**Exit gate:** With real terminology files loaded, every app uses them and none works on demo or draft codes.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S10.01 | All | Inventory every place each repo uses demo or draft codes, and how each could load real SNOMED CT, LOINC and RxNorm files (the Cohort app already can add SNOMED files). Propose one shared way | the list and proposal are agreed by the owner |
| S10.02 | All | Load real terminology files from the owner's own licensed copies in every app (EMR, VCF, VCC, Case, Cohort, Market), easily, with the release and version shown. Licensed files are never committed. Split before building | each app loads a release and shows its version |
| S10.03 | All | Real terminology takes over: once loaded, demo and draft codes are not used; a missing code is reported, never filled from the demo set. Split before building | end-to-end test: with a release loaded no app reads a demo code |
