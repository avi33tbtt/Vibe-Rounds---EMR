# Stage S1: Shared contracts and scaffold

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** Fix the seams before building on them.

**Exit gate:** Contracts are written and each has a test or a checked example.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S1.01 | EMR | E0.1 repo scaffold, CI, README, DECISIONS, NOTICE, `.gitignore` | CI green |
| S1.02 | EMR | E0.3 vendor case-app schema DDL, `mapResource`, UI tokens with provenance | checksum test passes |
| S1.03 | EMR | `contracts/coding-rules.json` from EMR PLAN section 3 | valid and wrong-system examples tested |
| S1.04 | EMR | `contracts/integration.md`: EMR to VCF (`/suggest`, `/prefill`, `/extract`), EMR to VCC (`/signals`), feed rows | request and response examples for each |
| S1.05 | EMR | Synthetic DM2 + HTN + fever Bundles shared by all repos (`contracts/fixtures/`) | pass the S1.03 rules |
| S1.06 | Market | Encyclopedia chunks 0.1, 0.2, 0.3 (audit, conventions, decisions D5 to D7) | audit note and conventions committed |
| S1.07 | Market | Integration EMR-2 and EMR-3: confirm D2 wording and ICD-as-crosswalk | recorded in ENCYCLOPEDIA_PLAN section 2 |
