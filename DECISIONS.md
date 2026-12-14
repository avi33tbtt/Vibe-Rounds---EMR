# Decisions

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

Source: `PLAN.md` section 2. Status words: **Owner** (set by the owner), **Assumed** (working assumption, not yet confirmed), **Confirmed**. Confirmation is row S0.09 (task E0.2). The owner confirmed D-01 to D-07 of `program/MASTER_PLAN.md` on 2026-12-08, which confirms E-01, E-04, E-05, E-06, E-07 and E-08 below.

| ID | Decision | Status |
|---|---|---|
| E-01 | New repo, separate from the EMR Enhancer | Confirmed |
| E-02 | Node 22, Express, `pg`, PostgreSQL 16, plain JavaScript, no build step | Assumed |
| E-03 | SNOMED CT for everything except LOINC for labs and RxNorm for drugs | Owner |
| E-04 | Vital signs: LOINC first, SNOMED CT as a second coding | Confirmed |
| E-05 | Drug allergies use RxNorm ingredient; food and environmental allergies use SNOMED CT | Confirmed |
| E-06 | ICD is never entered or stored by the EMR | Confirmed (D-07) |
| E-07 | One database: private schema `emr` plus the analytics `fhir_*` tables as a derived feed | Confirmed; stays until D-19c (S19.02) decides the feed's fate |
| E-08 | The feed is de-identified | Confirmed |
| E-09 | UI follows the case and cohort apps | Owner |
| E-10 | The EMR is the only writer of clinical records; VCF and VCC return suggestions and files | Assumed |
| E-11 | Shared PostgreSQL with FHIR resources for EMR, Case and Cohort | Withdrawn 2026-12-14, replaced by E-12 |
| E-12 | Connect any FHIR EMR: the EMR keeps its own storage (it already stores FHIR R4 resources, versioned, in PostgreSQL); VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source (FHIR, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART); our EMR is one source and the reference; proof is a stock HAPI server (S19.04). Details: D-19a to f below | Owner |
| E-13 | Productization: the Marketplace is open (anyone publishes: person, lab, hospital, government); each EMR admin chooses what to trust; AI fills the Marketplace with drafts, clinicians review, the reviewed set becomes the Vibe Rounds standard library; items can be linked (pathway to its Case and Cohort analytics); the Connectome shows one, several or all publishers. Plan: `program/plan/M9.md`, proposed D-25a to h in `program/stages/S25-product-library.md` | Owner |
| D-19a | Capability tiers: 1 read-only (recommendations, analytics); 2 adds SDC forms; 3 adds write-back | Owner 2026-12-14 |
| D-19b | FHIR R4; every connected EMR serves at least Patient, Encounter, Condition, Observation, MedicationRequest, AllergyIntolerance | Owner 2026-12-14 |
| D-19c | The `fhir_*` feed stays until S19.05 passes against our EMR and HAPI; then decide (S19.07) | Owner 2026-12-14 |
| D-19d | Case and Cohort keep their own databases and ingest | Owner 2026-12-14 |
| D-19e | Login: full SMART on FHIR now, including app launch, plus SMART Backend Services for server-to-server (S19.09) | Owner 2026-12-14 |
| D-19f | Stock HAPI R4, run in CI, is the reference test server | Owner 2026-12-14 |

D-05 (the EMR uses VCF SDC forms although Encyclopedia D2 says external EMRs get none) and D-06 (VCC signals S6 before the visual explorer S8, reversing VCC V-017) are programme decisions, also Confirmed; they have no E- number.

Owner 2026-12-10: only VCF suggests to the EMR. This replaces the VCC signals parts above and in PLAN.md (rows S6.21, S6.22).

Owner 2026-12-13: the EMR also works out what to ask (D-14a to D-14f, `program/stages/S14-context-engine.md`; answers in `docs/CONTEXT_ENGINE.md` section 6). This changes "only VCF suggests to the EMR"; the setting `engine=vcf` is the way back. The EMR is still the only writer (E-10).

Owner 2026-12-14 (E-12): one recommender, VCF; the EMR is a client of it through the standard contract (CDS Hooks, `$apply`). This replaces D-14a and D-14e: the EMR's own engine is removed after parity (S20.07). The core EMR stands on its own; Marketplace content (S15) is an optional layer.
