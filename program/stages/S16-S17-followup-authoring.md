# Stages S16 (intelligent follow-up) and S17 (authoring)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Planned 2026-12-13 from the owner's description. Status is ticked in `../TRACKER.md`.

## Owner's examples
- Fever recorded -> suggest temperature -> if it shows fever, suggest 6 hourly monitoring -> remind, show a fever chart. Skipping is fine.
- Snake bite recorded -> suggest the snake bite pathway -> add it to the patient and record into it.
- Encounters add up to a clean longitudinal record, good enough for Case and Cohort analytics.
- A clear way to author content; the Marketplace manages it after that.

**Goal (owner 2026-12-13):** the demo experience is complete enough that productising is mainly wider content coverage. S16.10 is the test of this.

## What is missing (checked 2026-12-13)
| Need | Today |
|---|---|
| "if temperature is high" | `when` knows only recency and form-completed, no values |
| 6 hourly chart | `core.fever-chart` exists (due in 6 h, 4 readings in 24 h); no relation signals it |
| Snake bite pathway | `snake.documentation-path` exists; no relation signals it |
| Add a pathway to a patient, skip it | not planned |
| Reminders | not planned |
| Longitudinal view | S14.10 covers one encounter |
| Authoring | CONTRIBUTING names the Studio and CCIS `market-build`; what they can author of elements, relations and pathways was not checked |

## Rules
- A suggestion can be skipped; skipping records nothing clinical.
- A reminder is a due list inside the EMR. No background push or message is promised.
- Thresholds, intervals and pathway steps are clinical content: a named clinician sets them in the Marketplace, never the code.
- One element, one code, one unit: pathway steps capture elements, not free text.
