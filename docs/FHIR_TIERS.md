# FHIR capability tiers (S19.08)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Tiers are decision D-19a.

| Tier | What a FHIR server offers | Check | State |
|---|---|---|---|
| 1 | Read only: recommendations (VCF) and analytics (Case, Cohort) | `node scripts/tier-check.js --tier 1 --base <FHIR base> [--patient <id>] [--token <bearer>]` | built (S19.08a, S19.08b) |
| 2 | Tier 1 plus SDC forms | not built (after S20.04) | S19.08c |
| 3 | Tier 2 plus write-back | not built; no FHIR write exists in our EMR yet | S19.08d |

## Tier 1 checks (all must pass; nothing is written)
1. `GET [base]/metadata` is a CapabilityStatement, FHIR R4 (4.0.x), and states `read` and `search-type` for Patient, Encounter, Condition, Observation, MedicationRequest and AllergyIntolerance (D-19b).
2. `GET Patient/[id]` returns that Patient (default id `pt-dm2-a`, a fixture patient of `contracts/fixtures`; load it first, for HAPI with `npm run hapi`).
3. For each of the other five types, `GET [Type]?patient=[id]` returns a `Bundle` of type `searchset` whose entries are all of that type.
4. `GET Patient/no-such-patient-x9` answers 404.

A server that needs sign-in: pass `--token` (a bearer token). Our EMR uses SMART Backend Services (`docs/SMART_DESIGN.md`); its own tier 1 run is `test/tier1-emr-db.test.js` (S19.08b, needs `EMR_TEST_ADMIN_URL`).
The check is `src/interop/tier1.js` (no dependencies); `test/tier1.test.js` runs it against mock servers.
