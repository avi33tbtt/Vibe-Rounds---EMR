# FHIR stack: the whole plan on one page

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14. `TRACKER.md` is the work list; this page is the map.

**Goal:** make content once in the Studio, publish to the Marketplace, browse in the Connectome, and use it from any FHIR EMR: forms, pathways, rules and analytics. No CCIS.

| Part | Job |
|---|---|
| EMR | reference FHIR EMR; only writer of clinical records |
| VCF | Studio, forms, the one recommender |
| VCC | Connectome: browse and explore |
| Marketplace | publish, review, install |
| Case, Cohort | analytics for one patient and for many |

| Milestone | Work | You can then |
|---|---|---|
| M1 Trusted base and Marketplace tab | W04 to W08 | install and uninstall from the EMR |
| M2 Any FHIR EMR | W09 to W14, W43 | connect HAPI and our EMR the same way |
| M3 Standard shapes | W15 to W21 | SDC forms, CDS Hooks, one recommender |
| M4 Studio | W44 to W56 | make forms, pathways and rules on screen |
| M5 Studio analytics | W57 to W66 | make and publish analytics |
| M6 Profiles and EMR features | W22 to W35 | ABDM, US Core, journeys, follow-up |
| M7 Content, Connectome checks | W36 to W42 | reviewed content |
| M8 Release | W67 to W71 | others can run it |

**Order:** M1, M2, M3, M4, M5 is the main line to the dream. M6 and M7 can wait or run beside it; M8 is last. So after W21 go to W44, not W22.

**Done means:** S23.09 passes and S24.05 is signed off.
