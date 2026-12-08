# Integration contracts

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Row S1.04, written 2026-12-08.

Source of the rules: `PLAN.md` sections 4, 5 and 7. `test/integration-contract.test.js` parses every example here and checks the feed rows against the vendored `mapResource`.

| Contract | Status | Examples from |
|---|---|---|
| EMR to VCF | Built in VCF | Captured from VCF `5e44157`, run with `--demo` |
| EMR to VCC | **Proposed.** The API is not built (VCC T-070, row S6.11) | The signal object is VCC `docs/examples/signal.json` (`b522cfc`); the envelope is new |
| Feed rows | Mapping vendored; projector built (S3.02c) but writes records as they are, with no de-identification until S3.03 | Computed with `vendor/case-map.js` |

## 1. Rules for every call
- Server side only, over loopback. Neither service has authentication or TLS. The browser never calls them.
- `Content-Type: application/json`. One patient per request, with that patient's **complete** resources.
- VCF refuses a body over 1,000,000 bytes. The EMR then says so; it does not truncate.
- Always send `asOf` (the EMR's local date, `YYYY-MM-DD`). If it is left out VCF uses the UTC date, which in Nepal is the previous day until 05:45.
- If a call fails, the EMR still records. Show "unavailable", never an empty result that looks normal.
- Nothing returned is written to the record until a person has reviewed it.

## 2. EMR to VCF
Send `Patient`, `Condition`, `Observation` and `QuestionnaireResponse` resources. These are identified inside the EMR (not the feed pseudonym).

### 2.1 `POST /suggest?asOf=2026-12-08&patientId=pt-dm2-a`
Request body:

<!-- example: suggest-request -->
```json
{
 "resourceType": "Bundle",
 "type": "collection",
 "entry": [
  {
   "resource": { "resourceType": "Patient", "id": "pt-dm2-a", "gender": "male", "birthDate": "1968-03-21" } },
  {
   "resource": {
    "resourceType": "Condition",
    "id": "cond-dm2-a",
    "clinicalStatus": {
     "coding": [
      { "system": "http://terminology.hl7.org/CodeSystem/condition-clinical", "code": "active" } ] },
    "verificationStatus": {
     "coding": [
      { "system": "http://terminology.hl7.org/CodeSystem/condition-ver-status", "code": "confirmed" } ] },
    "code": {
     "coding": [
      { "system": "http://snomed.info/sct", "code": "44054006", "display": "Diabetes mellitus type 2" } ] },
    "subject": { "reference": "Patient/pt-dm2-a" }, "onsetDateTime": "2019-03-12" } },
  {
   "resource": {
    "resourceType": "Observation",
    "id": "obs-a1c-latest",
    "status": "final",
    "category": [
     {
      "coding": [
       { "system": "http://terminology.hl7.org/CodeSystem/observation-category", "code": "laboratory" } ] } ],
    "code": {
     "coding": [
      { "system": "http://loinc.org", "code": "4548-4", "display": "Hemoglobin A1c/Hemoglobin.total in Blood" } ] },
    "subject": { "reference": "Patient/pt-dm2-a" },
    "effectiveDateTime": "2026-08-20",
    "valueQuantity": { "value": 8.2, "unit": "%", "system": "http://unitsofmeasure.org", "code": "%" } } } ]
}
```

Response `200`:

<!-- example: suggest-response -->
```json
{
 "status": "ok",
 "asOf": "2026-12-08",
 "demo": true,
 "suggestions": [
  {
   "format": "vcf/suggestion/1",
   "formId": "hba1c",
   "formVersion": 1,
   "relationshipId": "dm2-hba1c",
   "relationshipVersion": 1,
   "matched": [ "http://loinc.org|4548-4", "http://snomed.info/sct|44054006" ],
   "missing": [],
   "evidence": [], "reviewState": "proposed", "demo": true, "text": "DEMO (relationship not reviewed): Recorded: Hemoglobin A1c/Hemoglobin.total in Blood, Diabetes mellitus type 2. Consider the form \"hba1c\" (available)." } ],
 "suppressed": [],
 "gaps": [],
 "skipped": []
}
```

- `status: "insufficient-context"` (still `200`) means VCF could not judge. It is not "nothing to suggest".
- Without `--demo`, only released forms and reviewed relationships are used. VCF ships none yet (row S5.03).
- Show `demo` and `reviewState` to the user.

The form itself: `GET /forms/:id/questionnaire?version=N` returns the SDC `Questionnaire`.

### 2.2 `POST /prefill?formId=hba1c&version=1&asOf=2026-12-08&patientId=pt-dm2-a`
Request body: the same Bundle as 2.1. Response `200`:

<!-- example: prefill-response -->
```json
{
 "demo": true,
 "form": { "id": "hba1c", "version": 1, "status": "draft (demo)" },
 "asOf": "2026-12-08",
 "patientId": "pt-dm2-a",
 "status": "ok",
 "questionnaire": "urn:vcf:questionnaire:hba1c|1",
 "prefilled": [
  {
   "linkId": "hba1c",
   "text": "Hemoglobin A1c",
   "concept": "http://loinc.org|4548-4",
   "value": 8.2,
   "unit": "%",
   "source": { "observationId": "obs-a1c-latest", "date": "2026-08-20", "ageDays": 110, "viaPanel": null } } ],
 "leftEmpty": [],
 "raw": { "hba1c": "8.2" },
 "response": {
  "resourceType": "QuestionnaireResponse",
  "questionnaire": "urn:vcf:questionnaire:hba1c|1",
  "status": "in-progress",
  "subject": { "reference": "Patient/pt-dm2-a" },
  "authored": "2026-12-08T06:40:26.807Z",
  "item": [
   {
    "linkId": "hba1c",
    "text": "Hemoglobin A1c",
    "answer": [
     { "valueDecimal": 8.2 } ] } ] }
}
```

- Show each prefilled value with `source.date` and `source.ageDays`. `response` is `in-progress`; the person confirms or changes every value.

### 2.3 `POST /extract?formId=hba1c&version=1&subject=Patient/pt-dm2-a`
Request body: a **completed** `QuestionnaireResponse`.

<!-- example: extract-request -->
```json
{
 "resourceType": "QuestionnaireResponse",
 "questionnaire": "urn:vcf:questionnaire:hba1c|1",
 "status": "completed",
 "subject": { "reference": "Patient/pt-dm2-a" },
 "authored": "2026-12-08T09:30:00+05:45",
 "item": [
  {
   "linkId": "hba1c",
   "answer": [
    { "valueDecimal": 7.6 } ] } ]
}
```

Response `200`:

<!-- example: extract-response -->
```json
{
 "demo": true,
 "form": { "id": "hba1c", "version": 1, "status": "draft (demo)" },
 "status": "ok",
 "questionnaire": "urn:vcf:questionnaire:hba1c|1",
 "observations": [
  { "linkId": "hba1c", "id": "vcf-90a54e6bf570-1", "concept": "http://loinc.org|4548-4", "value": 7.6, "unit": "%" } ],
 "skipped": [],
 "bundle": {
  "resourceType": "Bundle",
  "type": "collection",
  "meta": {
   "tag": [
    { "system": "urn:vcf:tag", "code": "synthetic", "display": "Synthetic test data, not a real patient" } ] },
  "entry": [
   {
    "fullUrl": "http://example.org/fhir/Observation/vcf-90a54e6bf570-1",
    "resource": {
     "resourceType": "Observation",
     "id": "vcf-90a54e6bf570-1",
     "status": "final",
     "category": [
      {
       "coding": [
        { "system": "http://terminology.hl7.org/CodeSystem/observation-category", "code": "laboratory" } ] } ],
     "code": {
      "coding": [
       { "system": "http://loinc.org", "code": "4548-4", "display": "Hemoglobin A1c/Hemoglobin.total in Blood" } ] },
     "subject": { "reference": "Patient/pt-dm2-a" },
     "effectiveDateTime": "2026-12-08T09:30:00+05:45",
     "valueQuantity": { "value": 7.6, "unit": "%", "system": "http://unitsofmeasure.org", "code": "%" } } } ] }
}
```

- `status: "nothing-to-extract"` has no `bundle`.
- The bundle is a `collection`, not a transaction. After review the EMR assigns ids, validates against `coding-rules.json`, writes with `Provenance`, and stores the `QuestionnaireResponse` with form id, version and checksum (`emr.form_capture`).

A refusal, here for a response that is still `in-progress`, is `422`:

<!-- example: extract-refused -->
```json
{
 "error": {
  "code": "not-final",
  "message": "a response with status \"in-progress\" is never extracted (only completed or amended)",
  "demo": true,
  "form": { "id": "hba1c", "version": 1, "status": "draft (demo)" } }
}
```

Other errors use the same `{ "error": { "code", "message" } }` shape: `400` bad JSON or option, `404` unknown form or version, `413` too large, `415` wrong content type.

## 3. EMR to VCC (proposed)
### `POST /signals?asOf=2026-12-08&patientId=pt-dm2-a`
Request body: as for VCF. Here the patient has diabetes and no HbA1c:

<!-- example: signals-request -->
```json
{
 "resourceType": "Bundle",
 "type": "collection",
 "entry": [
  {
   "resource": { "resourceType": "Patient", "id": "pt-dm2-a", "gender": "male", "birthDate": "1968-03-21" } },
  {
   "resource": {
    "resourceType": "Condition",
    "id": "cond-dm2-a",
    "clinicalStatus": {
     "coding": [
      { "system": "http://terminology.hl7.org/CodeSystem/condition-clinical", "code": "active" } ] },
    "verificationStatus": {
     "coding": [
      { "system": "http://terminology.hl7.org/CodeSystem/condition-ver-status", "code": "confirmed" } ] },
    "code": {
     "coding": [
      { "system": "http://snomed.info/sct", "code": "44054006", "display": "Diabetes mellitus type 2" } ] },
    "subject": { "reference": "Patient/pt-dm2-a" }, "onsetDateTime": "2019-03-12" } } ]
}
```

Response `200`:

<!-- example: signals-response -->
```json
{
 "status": "ok",
 "asOf": "2026-12-08",
 "demo": true,
 "signals": [
  {
   "format": "vcc-fhir/signal/1",
   "ruleId": "dm2-hba1c-missing",
   "ruleVersion": 1,
   "ruleStatus": "draft",
   "category": "missing-data",
   "severity": "info",
   "title": "HbA1c result not found",
   "message": "No HbA1c result was found in the record. A diabetes monitoring pathway is available for review.",
   "matched": [
    { "concept": "http://snomed.info/sct|44054006", "date": "2026-01-15" } ],
   "missing": [ "http://loinc.org|4548-4" ],
   "links": [ "package|disease-module|dm2" ],
   "evidence": [], "asOf": "2026-12-08", "readOnly": true, "notice": "Prototype. Synthetic data. Not for clinical use. Read-only information, not an order." } ]
}
```

- Each signal is `vcc-fhir/signal/1` (VCC `docs/CONTRACTS.md` section 6).
- `status` is `ok` or `insufficient-context` (with `reason` and no signals). Errors and size limit as for VCF.
- Display only: no order, diagnosis or record is created. Outside demo mode only `reviewed` rules fire.
- The panel stays hidden until the API exists.

## 4. Feed rows
Tables `public.fhir_{patient,encounter,observation,diagnosis,procedure,immunization,medication,allergy,organization}_emr`. Columns: `vendor/case-schema.js`.

- Upsert on `fhir_resource_id`. `entered-in-error` deletes the row, including derived component rows.
- De-identify **before** mapping (`PLAN.md` section 5): pseudonym for the patient id, birth year only (stored as 1 January), no name, MRN, address, practitioner, narrative, notes or free-text answers. `json_content` is built from an allow-list.
- `ingestion_batch_id` is `emr` (proposed here).
- Blood pressure: keep the panel row (its `value` is empty) and add one row per component with id `<id>-<LOINC code>`.

Each example is the de-identified resource and its row. `json_content` holds that resource and is left out of `row`; `id` and `imported_at` are set by the database. The pseudonym is illustrative.

<!-- example: feed-rows -->
```json
[
 {
  "resource": { "resourceType": "Patient", "id": "p-7f3a9c21d4e8", "gender": "male", "birthDate": "1968-01-01" },
  "row": { "table": "public.fhir_patient_emr", "fhir_resource_id": "p-7f3a9c21d4e8", "fhir_resource_type": "Patient", "patient_id": "p-7f3a9c21d4e8", "gender": "male", "birth_date": "1968-01-01", "address": null, "ingestion_batch_id": "emr" } },
 {
  "resource": {
   "resourceType": "Condition",
   "id": "cond-dm2-a",
   "code": {
    "coding": [
     { "system": "http://snomed.info/sct", "code": "44054006", "display": "Diabetes mellitus type 2" } ] },
   "subject": { "reference": "Patient/p-7f3a9c21d4e8" }, "onsetDateTime": "2019-03-12" },
  "row": { "table": "public.fhir_diagnosis_emr", "fhir_resource_id": "cond-dm2-a", "fhir_resource_type": "Condition", "patient_id": "p-7f3a9c21d4e8", "code": "44054006", "code_system": "http://snomed.info/sct", "onset_date": "2019-03-12", "ingestion_batch_id": "emr" } },
 {
  "resource": {
   "resourceType": "Observation",
   "id": "obs-bp-1",
   "status": "final",
   "code": {
    "coding": [
     { "system": "http://loinc.org", "code": "85354-9", "display": "Blood pressure panel" } ] },
   "subject": { "reference": "Patient/p-7f3a9c21d4e8" },
   "effectiveDateTime": "2026-08-20",
   "component": [
    {
     "code": {
      "coding": [
       { "system": "http://loinc.org", "code": "8480-6", "display": "Systolic blood pressure" } ] },
     "valueQuantity": {
      "value": 148,
      "unit": "mm[Hg]",
      "system": "http://unitsofmeasure.org",
      "code": "mm[Hg]" } },
    {
     "code": {
      "coding": [
       { "system": "http://loinc.org", "code": "8462-4", "display": "Diastolic blood pressure" } ] },
     "valueQuantity": {
      "value": 92,
      "unit": "mm[Hg]",
      "system": "http://unitsofmeasure.org",
      "code": "mm[Hg]" } } ] },
  "row": { "table": "public.fhir_observation_emr", "fhir_resource_id": "obs-bp-1", "fhir_resource_type": "Observation", "patient_id": "p-7f3a9c21d4e8", "code": "85354-9", "code_system": "http://loinc.org", "value": null, "unit": null, "effective_date": "2026-08-20", "ingestion_batch_id": "emr" } },
 {
  "resource": {
   "resourceType": "Observation",
   "id": "obs-bp-1-8480-6",
   "status": "final",
   "code": {
    "coding": [
     { "system": "http://loinc.org", "code": "8480-6", "display": "Systolic blood pressure" } ] },
   "subject": { "reference": "Patient/p-7f3a9c21d4e8" },
   "effectiveDateTime": "2026-08-20",
   "valueQuantity": {
    "value": 148,
    "unit": "mm[Hg]",
    "system": "http://unitsofmeasure.org",
    "code": "mm[Hg]" } },
  "row": {
   "table": "public.fhir_observation_emr",
   "fhir_resource_id": "obs-bp-1-8480-6",
   "fhir_resource_type": "Observation",
   "patient_id": "p-7f3a9c21d4e8",
   "code": "8480-6",
   "code_system": "http://loinc.org",
   "value": 148,
   "unit": "mm[Hg]", "effective_date": "2026-08-20", "ingestion_batch_id": "emr" } },
 {
  "resource": {
   "resourceType": "Observation",
   "id": "obs-bp-1-8462-4",
   "status": "final",
   "code": {
    "coding": [
     { "system": "http://loinc.org", "code": "8462-4", "display": "Diastolic blood pressure" } ] },
   "subject": { "reference": "Patient/p-7f3a9c21d4e8" },
   "effectiveDateTime": "2026-08-20",
   "valueQuantity": {
    "value": 92,
    "unit": "mm[Hg]",
    "system": "http://unitsofmeasure.org",
    "code": "mm[Hg]" } },
  "row": {
   "table": "public.fhir_observation_emr",
   "fhir_resource_id": "obs-bp-1-8462-4",
   "fhir_resource_type": "Observation",
   "patient_id": "p-7f3a9c21d4e8",
   "code": "8462-4",
   "code_system": "http://loinc.org",
   "value": 92,
   "unit": "mm[Hg]", "effective_date": "2026-08-20", "ingestion_batch_id": "emr" } }
]
```
