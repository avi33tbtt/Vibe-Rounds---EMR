# VibeRounds EMR (FHIR edition)

> **PROTOTYPE. Synthetic data only. Not for clinical use. No real patient data, ever.**

A FHIR R4 (4.0.1) EMR that is the system of record for the VibeRounds FHIR stack. It is planned to record coded data (SNOMED CT, LOINC, RxNorm), take form suggestions from VCF and signals from VCC-FHIR, and feed the Case and Cohort analytics apps with a de-identified copy.

## Status
Scaffold only (row S1.01). There is no application code yet. Task order and status are in [`program/TRACKER.md`](program/TRACKER.md); the design is in [`PLAN.md`](PLAN.md).

## Run the checks
Needs Node 22. There are no dependencies to install.

```
npm test
```

## Files
| File | Purpose |
|---|---|
| `PLAN.md` | EMR design and task list |
| `program/` | Programme README, master plan, tracker and stage files |
| `vendor/` | Code copied from the Case app, each file with its source commit and checksum in `vendor/vendor-pin.json` |
| `contracts/` | Shared contracts: coding rules (`coding-rules.json`) and their examples |
| `DECISIONS.md` | Decisions and their status |
| `NOTICE.md` | Terminology licence notice and data rules |
| `.github/workflows/ci.yml` | CI: `npm test` on every push and pull request |

## Rules
- Never commit `.env` or anything under `terminology/licensed/` (both are in `.gitignore`).
- Only synthetic data is used.
