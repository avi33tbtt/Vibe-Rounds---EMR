# Stage S13: CKD everywhere, installable diseases, a generator with every disease

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Added 2026-12-12 at the owner's request. Nothing here marks anything `reviewed`.

**Owner's rules**
1. Every disease comes with its own synthetic data generator, so it can be tested on dummy data before real data is explored.
2. A new disease (heart failure, COPD) is not in the Case or Cohort app by default. The user installs it, then uses it.
3. CKD gets a generator like DM2+HTN, and a CKD section in the Marketplace (analytics, profile, pack).

**Decisions taken while planning (owner can change)**
- Owner 2026-12-12: DM2, HTN and CKD come installed, can be removed (uninstalled), and are installed again from the Marketplace. Heart failure and COPD are not installed until the user installs them.
- Generator settings are data: a `generator` block inside the disease's Cohort module / Case profile. The apps' generators read it, so installing a disease brings its generator and switching it off hides it.
- Heart failure before COPD (it reuses eGFR, potassium and several drug classes).
- Builds on S12: S13.06 is S12.05 (pack checker) with the generator made mandatory. It needs S12.04 open points A to G; the recommended answers are assumed unless the owner says otherwise. H (named reviewer) stays open.

**Found 2026-12-12**
- `npm test` in the Case app does not finish: `node --test` also starts the three `test/browser/*-server.js` servers. The 210 other test files pass (1467 tests, 54 skipped without a database).
- A Marketplace install today carries JSON only (Case: pathway, profile; Cohort: module). Case analytics such as `case-ckd.js` are code, so a new disease's Case analytics must be data driven (S13.08).

| Row | Repo | Task | Done when |
|---|---|---|---|
| S13.01 | Case | `npm test` runs test files only, not the browser helper servers | `npm test` ends by itself, 0 failures |
| S13.02 | Market | Import CKD into `fhir/` (Case profile and pathway, Case analytic record, Cohort module), byte copies through `import-fhir.js`; catalog CKD slot | import twice gives the same bytes; catalog check and tests pass; both apps list the CKD items |
| S13.03 | Cohort | CKD synthetic generator, as for DM2+HTN, driven by a `generator` block in `disease-modules/ckd.json` | same seed gives the same bundle; every `ckd_*` analytic is non-empty on it |
| S13.04 | Case | The same for the Case app: a CKD data profile | `ckd-staging` shows stage and albuminuria rows on generated patients |
| S13.05 | Cohort, Case | Generators read the `generator` block of installed modules and profiles | install: generator offered; off or removed: gone; test with a made-up disease |
| S13.06 | Market | Pack format and checker (S12.05) with a required generator part; CKD pack | checker passes on CKD and names a missing generator |
| S13.06b | Cohort | DM2, HTN and CKD come installed but can be removed, and installed again from the Marketplace (needs S13.02 and S13.05) | remove: its analytics and generator are gone, also after a restart; install again from the Marketplace: back |
| S13.06c | Case | The same in the Case app, including `ckd-staging` (code, so it is hidden while CKD is removed) | same check |
| S13.07 | Market, Cohort | Heart failure: Cohort module with generator, published in the Marketplace only | clean app shows no heart failure; after install, generated patients fill its analytics |
| S13.08 | Market, Case | Heart failure for the Case app: profile, pathway, data-driven analytics | same check in the Case app |
| S13.09 | Market, Cohort | COPD, Cohort (the app's library entry `copd_bronchitis` is a prevalence profile, not a disease module) | as S13.07 |
| S13.10 | Market, Case | COPD, Case | as S13.08 |
| S13.11 | all | End to end on a clean setup for each installable disease: install, generate, analyse, remove | one script, all steps pass |

Order matters: S13.05 and S13.06 come before any new disease. Rows bigger than size S are split when started.
