# Tracker MAIN (index only)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08. Split into main and archive 2026-12-10; split by stage 2026-12-14.

Status: `[ ]` to do, `[~]` built but not tested, `[x]` done and checked, `[!]` blocked (say why).

**Read order for `do next`:** this file (small) -> the one stage file named under **Next** (`tracker/Sxx.md`) -> only the repo files the row names. Do **not** read other stage files, `LATER.md` or `TRACKER_ARCHIVE.md` unless asked. `ARCHITECTURE.md` only if the row needs it.

**Archive rule:** finished rows live in `TRACKER_ARCHIVE.md`. Move rows there in one batch after about 5 rows turn `[x]` (or at a stage end), taking them from the stage file. When a task finishes, tick it in its stage file, update the counts and **Next** here, and add one line to the log below (keep the last 5).

## Progress
| Stage | Done / total | Open rows | Design note |
|---|---|---|---|
| S0 Baseline: prove what exists, decide what is open | 8 / 10 | [tracker/S0.md](tracker/S0.md) | [stages/S0-baseline.md](stages/S0-baseline.md) |
| S1 Shared contracts and scaffold | 7 / 7 | none (stage done) | [stages/S1-contracts.md](stages/S1-contracts.md) |
| S2 EMR core and terminology | 6 / 6 | none (stage done) | [stages/S2-emr-core.md](stages/S2-emr-core.md) |
| S3 Feed to the two analytics apps | 11 / 11 | [tracker/S3.md](tracker/S3.md) | [stages/S3-feed-analytics.md](stages/S3-feed-analytics.md) |
| S4 EMR clinical screens | 8 / 8 | [tracker/S4.md](tracker/S4.md) | [stages/S4-emr-screens.md](stages/S4-emr-screens.md) |
| S5 Forms from VCF | 15 / 18 | [tracker/S5.md](tracker/S5.md) | [stages/S5-vcf.md](stages/S5-vcf.md) |
| S6 Signals from VCC-FHIR | 23 / 23 | [tracker/S6.md](tracker/S6.md) | [stages/S6-vcc.md](stages/S6-vcc.md) |
| S7 Marketplace: pathways, encyclopedia, analytics modules | 10 / 13 | [tracker/S7.md](tracker/S7.md) | [stages/S7-marketplace.md](stages/S7-marketplace.md) |
| S8 Visual Connectome explorer, interoperability, hardening, release | 8 / 15 | [tracker/S8.md](tracker/S8.md) | [stages/S8-release.md](stages/S8-release.md) |
| S9 EMR ease of use and FHIR profiles (ON HOLD) | 0 / 2 | [tracker/S9.md](tracker/S9.md) | [stages/S9-emr-ease-profiles.md](stages/S9-emr-ease-profiles.md) |
| S10 Real terminology across the whole ecosystem (ON HOLD) | 0 / 3 | [tracker/S10.md](tracker/S10.md) | [stages/S10-real-terminology.md](stages/S10-real-terminology.md) |
| S11 User guide (ON HOLD) | 0 / 1 | [tracker/S11.md](tracker/S11.md) | [stages/S11-user-guide.md](stages/S11-user-guide.md) |
| S12 Disease packs, pathways in the EMR, demo switch, two connected apps | 2 / 19 | [tracker/S12.md](tracker/S12.md) | [stages/S12-disease-packs.md](stages/S12-disease-packs.md) |
| S13 CKD everywhere, installable diseases, generator with every disease | 10 / 13 | [tracker/S13.md](tracker/S13.md) | [stages/S13-ckd-installable-diseases.md](stages/S13-ckd-installable-diseases.md) |
| S14 Context engine in the EMR: elements and pathways build the encounter | 8 / 13 | [tracker/S14.md](tracker/S14.md) | [stages/S14-context-engine.md](stages/S14-context-engine.md) |
| S15 EMR core as contextual elements and pathways | 0 / 8 | [tracker/S15.md](tracker/S15.md) | [stages/S15-contextual-emr-core.md](stages/S15-contextual-emr-core.md) |
| S16 Intelligent follow-up: values, chosen pathways, due list, timeline | 0 / 10 | [tracker/S16.md](tracker/S16.md) | [stages/S16-S17-followup-authoring.md](stages/S16-S17-followup-authoring.md) |
| S17 Authoring process | 0 / 3 | [tracker/S17.md](tracker/S17.md) | [stages/S16-S17-followup-authoring.md](stages/S16-S17-followup-authoring.md) |
| S18 Marketplace tab: sync, install, uninstall | 1 / 5 | [tracker/S18.md](tracker/S18.md) | [stages/S18-marketplace-tab.md](stages/S18-marketplace-tab.md) |

**Next: `do next`** = **S18.02** (file `tracker/S18.md`; owner asked for the Marketplace tab 2026-12-14). Then S5.18, S7.13, S16, S14.10 to S14.13, S17.03, S15.
- Waiting for a browser check (not run in Claude's sandbox) or an owner decision: S14.08b and c, S12.06c2 (so S12.06 and S12.06c), S13.06 with sub-rows, S13.06b, S13.06c, sub-rows of S13.07 to S13.10, S8.15a to g.
- Waiting for the owner: S17.02 (follow `docs/AUTHORING.md`), S0.02 (OpenRouter key run), S8.09, S7.10c, S12.06c (fault 3), S8.15h (final run on all repos and signing the Marketplace release).
- Nothing buildable is left in S12 without owner decisions (S12.09d, S12.14d, S12.11 HTN relation).
- Not scheduled items and found issues: `tracker/LATER.md`.

## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-14 | S18.01 | new stage S18 (Marketplace tab, 5 rows); install and uninstall of one item built, 8 unit tests pass, smoke on the real Marketplace; VCC `31c2b5c`: self-tests read counts from the manifest |
| 2026-12-14 | S14.09d, S14.09 | "Fill pathway" in the workspace with a value field per step; unit test and browser check (1280, 390) passed; EMR `npm test` all five repos run; VCC `bfe89e5` updated Marketplace counts and coverage doc |
| 2026-12-14 | tracker | archive batch and split by stage (`tracker/Sxx.md`); finished rows moved; `npm test` 216 pass, 280 skipped (database), no `[~]` ticked |
| 2026-12-14 | S5.18, S7.13 | rows added: forms made from the element library; no code changed |
| 2026-12-14 | S14.09c | element values saved with a pathway step in one transaction (`values`); database test written, not run (no PostgreSQL here) |
| 2026-12-14 | run tests | EMR `npm test` with PostgreSQL 16 and all five repos: 496 pass, 1 fail (stack e2e, fixed the same day in VCC `fae69e8`: 497 of 497); S14.08a, S14.09b, S14.09c ticked; 3 test fixes, 1 route fix, contract status examples updated |
| 2026-12-14 | run tests (other repos) | VCF 40/40, VCC 38, Market 290 pass, Case 1682 pass 1 open (Cohort pin drift, your decision), Cohort passes after a market-copy sync; S13.06.3c, S13.08b to d, S12.05, S12.11b, S12.12b ticked; browser checks not run |
