# S19 to S21: connect any FHIR EMR (owner 2026-12-14)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Decision E-12 (replaces E-11, the shared-database plan, the same day).

## Idea
The ecosystem is defined by standards at its edges: FHIR for data, SNOMED CT, LOINC and RxNorm for codes, SDC for forms, CDS Hooks for recommendations, SMART on FHIR for login. VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source. Our EMR is one such source and the reference other EMR makers can copy. It already stores FHIR R4 resources in its own PostgreSQL store (an earlier "openEHR-like" description was wrong); nothing is migrated, and the connection layer is additive.

## Capability tiers (decision D-19a)
1. **Read-only:** the EMR serves FHIR reads. VCF recommends, Case and Cohort ingest.
2. **Plus SDC forms:** VCF serves Questionnaires (`$populate`, `$extract`); capture happens in the EMR using them.
3. **Plus write-back:** extracted resources and accepted pathways are written to the EMR.

## Proof
A stock HAPI server loaded with synthetic patients must give the same suggestions (S19.06, S20.05) and the same analytics counts (S19.05) as our EMR. If HAPI passes tier 1 and our EMR passes tier 3 (S19.08), "any FHIR EMR" is shown, not claimed.

## What this does not remove
Real EMRs use local codes, miss fields and support FHIR unevenly, so each needs a mapping and a check; the tier test kit tells a vendor where it stands. A profile (ABDM, US Core) states what must be captured; capturing it is the EMR's job.

## Order
S19 (connection) then S20 (standard shapes) then S21 (profile packs). The Marketplace tab (S18) is independent and goes before S19.03. S14, S15, S16, S17 are EMR features and resume after S20; they are the "our code helps them" reference.

## Parked
`tracker/PARKED.md` (reasons updated for E-12).
