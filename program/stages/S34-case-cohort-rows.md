# Stage S34: Case app and Cohort app open rows, tracked here

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Added 2026-12-14 on the owner's request: one tracker for all the work.

**What it is.** The open rows of the Case and Cohort apps were in their own trackers. They are now rows W159 to W172 in the milestone where they fit, with detail in `../tracker/S34.md`. Each keeps its original id (Case J1d2, Cohort Z0, ...) so the two trackers can be matched.

**Where each went.** Case J1d2 to J1d4 (run a package in Case) and J2 to J4 (Case Marketplace tab, compatibility, first run) are in M9 beside the companion rows (W81 is "Case installs a companion", which needs J1d). Cohort Z0 to Z3 (profile as package) are in M10 after package format v2 (W101). Z4 (Cohort Marketplace tab) is in M9, Z5 (Studio link) in M4, P5d (LOINC grouping) in M7 with the owner checks, P5e (cross-walk) in M11 with the mapping engine.

**Rules.**
- `../README.md` overrides the protocol in the Case and Cohort trackers for these rows (as it does for every programme row): size S, split first, no full test runs outside test stops, zip per repo.
- Work on a row happens in its own repo; the tick happens here. The Case and Cohort trackers are not edited by this stage.
- Cohort Z rows were locked in the Cohort tracker; the owner said "unlock Z" on 2026-12-14, so they are `[ ]` here and are built only when their turn comes. The Cohort tracker still shows them LOCKED until its own commit says otherwise. P5d and P5e (S34.13, S34.14) were `[!]`; the owner unblocked them on 2026-12-14, so they are `[ ]` and are built when their turn comes. Their conditions (licensed `Loinc.csv` never committed, labels unreviewed until a named clinician reviews them, verify `$translate` first) stay in their rows, see `../tracker/S34.md`.
- Nothing is dropped: if a row is finished in a repo's own tracker first, tick it here at the next batch.
