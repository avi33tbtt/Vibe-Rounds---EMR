# Interoperability layer: design note (S27.01, W156)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14. Docs only: no code, no new service, no new repo. Sources read: `docs/FHIR_CONNECT_ASSESSMENT.md`, `program/stages/S19-S21-fhir-native.md`, `program/stages/S26-S33-ecosystem.md`, `program/tracker/S19.md`, `S21.md`, `S27.md`, `contracts/coding-rules.json`, `src/import/check-bundle.js`.

## 1. Aim
The stack must not depend on one FHIR server. A package or an app is written once; what differs between systems (FHIR version, profiles, terminology, supported operations, auth) is described in configuration and checked by engines. Our EMR is one source among others, with a stock HAPI R4 server as the second. "Works with any FHIR EMR" is shown by the Demo 1 and provider-switch tests (S27.11, S27.12), not claimed.

## 2. The four parts
| Part | Job | Input | Output | Rows |
|---|---|---|---|---|
| **Registry** | Describes each source and each profile: one version-controlled config per source (FHIR version, profiles, terminology bindings, capabilities, auth type) | A reviewed config file | A validated source description; a malformed config is refused | S27.02, S27.08 |
| **Adapters** | Read from a source and return one canonical read result; discover capabilities | A source description | Canonical resources plus the source's own capability list | S27.03 |
| **Conformance engine** | Check a resource or Bundle against a source or target description, inbound and outbound | Resource or Bundle plus a profile | A report: passed, failed with reasons in words, unsupported, ambiguous | S27.04 |
| **Mapping engine** | Source to canonical, canonical to target, from reviewed mapping files | Canonical or source resource plus a mapping file | Mapped resource plus a lossy and unmapped report | S27.06 |

Flow: source, adapter, conformance (inbound), mapping to canonical, app logic, mapping to target, conformance (outbound), target. Every step keeps the **original coding and the source provenance** beside the normalised form (S27.05). Nothing is dropped silently: an item that cannot be mapped or checked appears in a report.

## 3. What exists today (honest list)
Checked in the repos on 2026-12-14. Rows that are still `[ ]` are listed as not built.

| Need | Exists | Not built |
|---|---|---|
| Our EMR as a FHIR source | R4 resources stored as versioned JSON; one-patient `GET /api/patients/:id/fhir-export` (`src/server/fhir-export.js`, doctor only, audited) | FHIR read and search layer and `CapabilityStatement` (S19.03 / W09) |
| Reading from a FHIR server | Case `/api/ehr/*` and Cohort `knowledge.js` connect to any R4 server (none, bearer, basic, client secret, SMART Backend Services, custom headers, Bulk `$export`) | Proof against HAPI and our EMR (S19.05); VCF ignores `fhirServer` (S19.06) |
| Bundle checks | `src/import/check-bundle.js` (pure; every problem reported; ICD refused; unmapped coded text listed) and staged import with Accept all (S21.05a, `[~]`) | Generic validation against a profile pack (S21.02); packs for ABDM and US Core (S21.03, S21.04) |
| Coding rules | `contracts/coding-rules.json` v1: systems (SNOMED CT, LOINC, RxNorm, UCUM, CVX import only, local prefix), `coding[0]` is primary, further codings only in `alsoAllowed`, ICD forbidden in any position | Bindings per profile; a cross-walk (SNOMED to ICD stays out of storage by E-06) |
| Terminology | Local store with SNOMED RF2, LOINC, RxNorm loaders (`src/terminology`); demo subsets only (S10 on hold) | Any FHIR terminology operation (`$translate`, `$expand`, `$lookup`, `ValueSet`) |
| Signed content and install policy | Marketplace signing, publisher registry, trust policy, runtime capability check (W76, W77, W99 to W101); package format v2 | Artefact types `interop-profile`, `terminology-map`, `source-config` (S27.08) |
| Standard shapes | VCF serves a Questionnaire and CDS Hooks `patient-view` (links only) | `$populate` and `$extract`, suggestion cards, `$apply` (S20.04, S20.05) |

## 4. Where content and engines live (D-26f, confirmed here)
- **Content** (profiles, terminology maps, source configs) is versioned and signed as Marketplace artefact types (S27.08). It rides the same checker, publisher, review and signature rules as any package. No unsigned content runs.
- **Engines** (conformance, mapping) are small pure modules, vendored with a pin into each consumer, as the coding rules and the Bundle checker already are. A parity test keeps copies identical (the pattern used for the rule pack in Cohort and the Marketplace).
- **No new service and no new repo** until a second consumer needs a running service. Today the consumers are the EMR (inbound and outbound), VCF (package validation, S27.09) and the Marketplace (checker). Nothing in this note needs a process of its own.
- **Registry v0** is a folder of config files in the EMR repo (S27.02); it moves to Marketplace items when S27.08 is built, with no change to the engines.

## 5. Mapping scope (D-26g, confirmed here)
- Only **configured and reviewed** mapping files. A mapping has a named reviewer, role, date and scope, like any reviewed item (S25.04 rule `review-record`); an unreviewed mapping is `draft` and is marked as such in the output.
- **Validation reports are automatic**; mappings are never learned, guessed or inferred. An ambiguous code (one to many) is reported as ambiguous, not resolved.
- **Lossy mappings are visible**: each mapped item says what was kept, what was dropped and why. The original coding is never overwritten (round trip keeps it).
- The **canonical form** starts from `coding-rules.json` and the resource set of D-19b (Patient, Encounter, Condition, Observation, MedicationRequest, AllergyIntolerance), FHIR R4.
- Terminology resolution runs on the **demo subsets only** (S27.07; S10 stays on hold).

## 6. Safety rules (carried from the stage note)
No silent record write; no unsigned package runs; fail safe (an unknown or unsupported thing is refused or reported, never assumed); outbound data is validated per target before it leaves; a mapping or profile never states clinical status from synthetic tests.

## 7. What is not claimed
- No claim of ABDM, US Core or any national certification. A profile pack states what must be captured; capturing it is the source's job. ABDM consent flows, HIP and HIU APIs, signing and certification are separate work.
- No claim that a server "supports FHIR" beyond what the tier kit (S19.08) and the conformance report show for it.
- No claim of full terminology coverage (demo subsets), of a complete SNOMED to ICD cross-walk (S34.14 verifies it first, and ICD is never stored, E-06), or of clinical validity of any mapping.
- No learning, no auto-mapping, no write-back without the review step.

## 8. Order of the rows
S27.02 registry, S27.03 adapters (needs S19.03 for our EMR), S27.04 conformance (needs S21.02), S27.05 canonical contract, S27.06 mapping, S27.07 terminology, S27.08 artefact types, S27.09 and S27.10 consumers, S27.11 Demo 1, S27.12 provider switch, S27.13 versioning policy. In `ORDER.md`, M2 (W156, W09, W43 and others) runs first; M11 holds the engines and Demo 1.

## 9. Open points for the owner (none blocks the next row)
1. S27.04 needs S21.02, and S21.02 needs S21.01 (pack format, owner answers). Both sit in M11 order; if S27.04 is wanted earlier, S21.01 must be answered earlier.
2. Registry v0 is a folder in the EMR repo; say if it should start in the Marketplace instead (the engines do not change either way).
