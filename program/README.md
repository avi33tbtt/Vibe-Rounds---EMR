# Programme: VibeRounds FHIR stack
> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

Read in this order: `MASTER_PLAN.md` once, then `TRACKER.md` every time.

## "do next"
Start a new chat and say: *"Read program/README.md and program/TRACKER.md in https://github.com/avi33tbtt/Vibe-Rounds---EMR and do next."*

Claude must:
1. Clone this repo and only the repo named in the row. If a clone fails, stop.
2. Take the first `[ ]` or `[~]` row (or the row you name). One row per chat.
3. Read that stage file, then the repo's own plan for detail (T- ids are in that repo's `PLAN.md`; E ids in this repo's `PLAN.md`).
4. If the row is too big for one session, split it (S6.06a, S6.06b) and do the first part.
5. Run the "Done when" check. Never tick what was not run.
6. Give a zip per repo of changed files only, with the updated `TRACKER.md`, and say which repo each goes to. Pull the latest main before zipping, so newer work is not overwritten.

Rows marked [Owner] are yours; Claude prepares the material and waits.
