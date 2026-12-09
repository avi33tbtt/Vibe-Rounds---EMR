# Stage S3: Feed to the two analytics apps

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** Prove EMR data reaches analytics before building screens.

**Exit gate:** A synthetic EMR patient opens in the case app and counts in a cohort.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S3.01 | EMR | E3.0 seeded synthetic patients through the resource store | same seed, same records |
| S3.02 | EMR | E3.1 outbox and projector (nine tables) | rows equal `mapResource` output |
| S3.03 | EMR | E3.2 de-identifier allow-list | planted identifiers never reach the feed |
| S3.04 | EMR | E3.3 rebuild, grants, entered-in-error, BP component rows | real PostgreSQL test passes |
| S3.05 | Case | Integration EMR-1, EMR-2, EMR-3 (reserve `emr`, EMR-shaped rows, read-only role) | tests pass |
| S3.06 | Cohort | Integration EMR-1, EMR-2, EMR-3 | tests pass |
| S3.07 | EMR | E3.4 open scope `batch:emr` in the case app and run a cohort | seen in a browser |
| S3.08 | Case | Upload an EMR case file and suggest suitable analytics (nothing stored by the check) | browser check with a downloaded file |
| S3.09 | Cohort | The same for disease modules | browser check with downloaded files |
| S3.10 | Case | Install pathways, profiles and analytics from the Marketplace (verified, pinned, admin only) | browser check; tampered file refused |
| S3.11 | Cohort | Install disease modules and cohort analytics from the Marketplace | browser check; tampered file refused |
