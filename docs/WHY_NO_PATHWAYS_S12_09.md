# Why pathways do not show in the chart (S12.09a)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-11. Nothing here marks anything reviewed.

## Short answer
The EMR side works: `public/pathways.js` draws whatever VCF puts in `pathways`, for doctor and nurse. VCF only puts a pathway there when **four** things are true, and on a fresh VCF none of them is:

| # | Condition | State on a fresh VCF |
|---|---|---|
| 1 | A relation set with a `signals` relation to a pathway is **installed** | Not shipped: `slices/installed.json` lists only `when.fever-dm2.slice`, which has no pathway relation. Needs `dm.pathway-relations` installed from the Marketplace |
| 2 | The relation is **activated** by an admin | Every relation starts off (`on: false`) |
| 3 | The relation is reviewed, **or demo mode is ON** | `dm.pathway-relations` is draft; demo is OFF by default since S12.03 |
| 4 | The patient has an **active** coded condition that is the relation's trigger | DM2 trigger SNOMED CT 44054006 (demo code). Fever and hypertension have no pathway relation at all |

## What was run (2026-12-11, locally, not on Render)
VCF `fb2614f` with a clone of the Marketplace `58510fb`, `--allow-admin`; install of `dm.pathway-relations` and `dm.hba1c-relations`; `POST /suggest?asOf=2026-12-11` with `fixtures/demo/demo-2-dm2-no-hba1c.json`:

| State | Forms | Pathways |
|---|---|---|
| installed, not activated, demo OFF | none | none |
| activated, demo OFF | none | none |
| activated, demo ON | `hba1c` | `dm` (draft, DEMO) |

So the chain works end to end once 1 to 3 are met.

## Other findings
- **Fever and hypertension never get a pathway.** No `signals` relation to a pathway exists for fever (needs S7.11) or hypertension (`htn-comprehensive` is a Case profile, not a pathway artefact).
- **What the chart shows is one sentence.** The suggestion carries a name, version, review state and a text; no steps and no reason beyond the matched code. The panel the row asks for needs VCF to send more (S12.09b) and the EMR to draw it (S12.09c). The EMR panel also says "The EMR does not open or run pathways yet".
- **The pathway name is its id** (`dm`): the Marketplace entry has no name.
- **Live site, not checked here.** This session cannot reach the Render URLs. Two things to check there, because the repo holds no Render config: (a) VCF installs go to a git-ignored `market-installed` folder and need `--market DIR`, a local Marketplace folder, so a restart or redeploy may lose them; (b) the admin routes exist only with `--allow-admin`, which VCF accepts only on a loopback host, so a VCF reachable from the EMR on Render may have no admin page and no demo switch. Both decide S12.08 and S12.14.
- The EMR needs a working VCF connection (S12.14) before any suggestion appears.

## Rows
S12.09 is split in `TRACKER.md`: a (this note), b (VCF sends pathway steps and reason), c (EMR panel), d (check on the live apps after S12.14).
