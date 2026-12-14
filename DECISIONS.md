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
| E-07 | One database: private schema `emr` plus the analytics `fhir_*` tables as a derived feed | Confirmed; to be replaced by E-11 when S19.10 is done |
| E-08 | The feed is de-identified | Confirmed; becomes a view or role rule in D-19c (S19.02) |
| E-09 | UI follows the case and cohort apps | Owner |
| E-10 | The EMR is the only writer of clinical records; VCF and VCC return suggestions and files | Assumed |
| E-11 | Direction: one PostgreSQL with FHIR R4 resources shared by the EMR, Case and Cohort; basic EMR on top; FHIR SDC contextual elements, forms and pathways on top; VCF recommends; Marketplace is the repository; Connectome browses it. Details (table shape, schemas, roles) are open until D-19a to f | Owner 2026-12-14 (direction); details Assumed |

D-05 (the EMR uses VCF SDC forms although Encyclopedia D2 says external EMRs get none) and D-06 (VCC signals S6 before the visual explorer S8, reversing VCC V-017) are programme decisions, also Confirmed; they have no E- number.

Owner 2026-12-10: only VCF suggests to the EMR. This replaces the VCC signals parts above and in PLAN.md (rows S6.21, S6.22).

Owner 2026-12-13: the EMR also works out what to ask (D-14a to D-14f, `program/stages/S14-context-engine.md`; answers in `docs/CONTEXT_ENGINE.md` section 6). This changes "only VCF suggests to the EMR"; the setting `engine=vcf` is the way back. The EMR is still the only writer (E-10).
