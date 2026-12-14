# Stage S15: EMR core as contextual elements and pathways

> **Owner 2026-12-14 (E-12): the core EMR stands on its own.** Vitals, problems, allergies, medications, labs and the encounter screens work with no Marketplace content installed. S15 is an optional content layer on top (vitals element set, SOAP template, OPD fever consult form); removing it leaves a working EMR. The wording "EMR core as contextual elements" below means this layer, not a replacement of the core.

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Planned 2026-12-13 from the owner's idea. Status is ticked in `../TRACKER.md`. Starts after S14.

**Owner's idea:** OPD, IPD, vitals, SOAP notes and consult forms also become contextual elements and pathways, all on FHIR and standard terminologies, delivered by the Marketplace, designed from clinical need.

## Proposed shape (not yet confirmed by the owner)
| Need | FHIR | Content comes from |
|---|---|---|
| OPD, IPD, emergency visit | `Encounter.class` AMB, IMP, EMER (already in the EMR) | pathway chosen by class and complaint |
| Vitals | `Observation` (LOINC, UCUM) | element set |
| SOAP note | `Composition` with four sections, free text kept | note template |
| Consult form | `Questionnaire` / `QuestionnaireResponse` | Marketplace form |
| Admission to discharge | `PlanDefinition` steps | Marketplace pathway |

## Rules
- One complete slice first (OPD fever visit), used by the owner, before adding more content.
- "Exhaustive" grows by need: each new form or element names the clinical task it serves.
- All new content is draft until a named clinician reviews it.
- Codes: SNOMED CT, LOINC, RxNorm, UCUM. No ICD (D-07). Real terminology and its licences are S10 (on hold).
- The D-14 rules hold: EMR is the only writer, a suggestion is never an order or diagnosis.

## Rows (size each before building; split if over S)
| Row | Repo | Task | Done when |
|---|---|---|---|
| S15.01 | EMR | Design note: the OPD, IPD and emergency journeys, what each step records, gaps in the element format | owner has answered its open points |
| S15.02 | Market | Vitals element set | installs; each element has code and unit |
| S15.03 | Market | SOAP note template format and one OPD template | checker refuses a bad template |
| S15.04 | EMR | SOAP note saved as Composition in the encounter | database test passes |
| S15.05 | Market | Consult form content as Questionnaire, one OPD fever consult | checker passes |
| S15.06 | EMR | Every existing save (problems, allergies, medications, labs) accepts the encounter | database test per save |
| S15.07 | EMR | OPD fever visit end to end on the engine | browser check at 1280 and 390 |
| S15.08 | Owner | Use the OPD visit; say what is missing before IPD is planned | written feedback |
