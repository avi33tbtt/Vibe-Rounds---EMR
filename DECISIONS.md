# Decisions

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

Source: `PLAN.md` section 2. Status words: **Owner** (set by the owner), **Assumed** (working assumption, not yet confirmed), **Confirmed**. Confirmation is row S0.09 (task E0.2); until then Assumed rows stay Assumed.

| ID | Decision | Status |
|---|---|---|
| E-01 | New repo, separate from the EMR Enhancer | Assumed |
| E-02 | Node 22, Express, `pg`, PostgreSQL 16, plain JavaScript, no build step | Assumed |
| E-03 | SNOMED CT for everything except LOINC for labs and RxNorm for drugs | Owner |
| E-04 | Vital signs: LOINC first, SNOMED CT as a second coding | Assumed |
| E-05 | Drug allergies use RxNorm ingredient; food and environmental allergies use SNOMED CT | Assumed |
| E-06 | ICD is never entered or stored by the EMR | Follows E-03 |
| E-07 | One database: private schema `emr` plus the analytics `fhir_*` tables as a derived feed | Assumed |
| E-08 | The feed is de-identified | Assumed |
| E-09 | UI follows the case and cohort apps | Owner |
| E-10 | The EMR is the only writer of clinical records; VCF and VCC return suggestions and files | Assumed |
