# S19 to S21: FHIR-native direction (owner 2026-12-14)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Decision E-11.

## The layers (bottom to top)
1. **Shared PostgreSQL, FHIR R4 resources.** One database for the EMR, Case and Cohort (S19).
2. **Basic EMR** on top: patient, encounter, problems, allergies, vitals, labs, medications, orders. The EMR is the only writer of clinical records (E-10).
3. **FHIR SDC** contextual elements, forms and pathways: Questionnaire, QuestionnaireResponse with extraction, PlanDefinition, ActivityDefinition, ValueSet (S20).
4. **VCF** recommends elements and pathways from the patient's FHIR context, returned in a standard shape (S20.05).
5. **Marketplace** is the repository of those installable definitions, including profile packs (S18, S20, S21).
6. **Connectome** is the easy way to browse the Marketplace (S8.04 to S8.09).

## Why this order
- Storage first (S19): forms, pathways and profiles all read and write it. A seam (S19.03) keeps the 506 tests as the behavior spec while the data layer changes one domain at a time.
- Definitions second (S20): installing and recommending need a known shape for an installable item.
- Profile packs last (S21): ABDM and US Core are validation and terminology on data the EMR already holds. They need what a profile requires to be captured (ABHA number, for example).

## Kept as they are
Marketplace repo and its checker, VCF and VCC as separate repos, the S18.01 install engine (S18.02 to S18.05 continue on today's format and are repointed by S20.06), the context engine (S14), S15 and S16 (resume after S20, on the new store).

## Parked
Rows that the direction makes unnecessary are in `tracker/PARKED.md` with the reason; nothing was deleted.
