# Outside sample files for the import (S12.19)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Each file is run through the same steps as `POST /api/import/stage`: `convertBundle` (S12.17), `splitLeftOut` (S12.18), then `checkBundle`. The expected result of each is asserted in `test/import-outside.test.js`.

| File | Where it came from | Expected result today |
|---|---|---|
| `synthea-transaction-armand155-mcglynn426.json` | A real Synthea-generated patient (Armand155 McGlynn426, US Core profiles), a `transaction` Bundle of 600 entries, 2.2 MB. Attached by the owner on 2026-12-12; byte for byte, not edited. Synthetic patient, no real person. | **Refused with reasons.** Converts (urn:uuid references fixed); 145 items left out (56 Claim, 56 ExplanationOfBenefit, 15 SupplyDelivery, 4 CareTeam, 4 CarePlan, 4 Device, 2 ImagingStudy, 2 Medication, 2 MedicationAdministration); 455 kept; 296 coding problems under the current rules (see below). |
| `bad-hand-edited.json` | Written by hand for this test, in Synthea transaction style. Not from any outside source. | **Refused with reasons.** Practitioner and an ICD-coded Condition are left out; the checker names 4 problems and lists 1 text-only place. |
| HAPI-style example | **Not added yet** (S12.19b): waits for a real HAPI file from the owner. | Staged with a report (expected). |

## Why the real Synthea file is refused (finding, 2026-12-12)
The refusals come from `contracts/coding-rules.json`, not from a fault in the import. Counts are problems in the checker's answer:
- 254 `Observation.code` (44 on the Observation, 210 on its `component` codes): Synthea codes survey and social-history Observations with LOINC; the rule for an Observation that is not a laboratory or vital-signs one wants SNOMED CT as the primary code.
- 29 `DiagnosticReport.code`: two LOINC codings; only SNOMED CT is allowed as an additional coding.
- 13 `Immunization.vaccineCode`: CVX is the primary coding; the rule wants SNOMED CT first and allows CVX only as an additional coding on import.

Changing any of these is an owner decision on the coding rules (tracked as S12.20), not something the import does by itself. Nothing is guessed or recoded.
