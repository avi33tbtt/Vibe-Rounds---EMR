# FHIR capability tiers (S19.08)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Tiers are decision D-19a.

| Tier | What a FHIR server offers | Check | State |
|---|---|---|---|
| 1 | Read only: recommendations (VCF) and analytics (Case, Cohort) | `node scripts/tier-check.js --tier 1 --base <FHIR base> [--patient <id>] [--token <bearer>]` | built (S19.08a, S19.08b) |
| 2 | Tier 1 plus SDC forms through VCF (`$populate`, `$extract` that writes) | `node scripts/tier-check.js --tier 2 --base <FHIR base> --vcf <VCF address> [--patient <id>] [--token <bearer>] [--vcf-token <token>]` | check built (S20.04d4a); real runs: S20.04d4b (HAPI, CI job `hapi`, not run yet), S20.04d4c (our EMR with a real VCF and a SMART token: passes, `test/tier2-emr-db.test.js`); S19.08c |
| 3 | Tier 2 plus write-back by any client (D-19j) | `node scripts/tier-check.js --tier 3 ...` (same options as tier 2) | check built (S19.08d1); real runs: our EMR passes (S19.08d2, `test/tier3-emr-db.test.js`), HAPI S19.08d3 (built: `scripts/vcf-hapi.js` runs tier 3 in CI job `hapi`; not run on real HAPI yet) |

## Tier 1 checks (all must pass; nothing is written)
1. `GET [base]/metadata` is a CapabilityStatement, FHIR R4 (4.0.x), and states `read` and `search-type` for Patient, Encounter, Condition, Observation, MedicationRequest and AllergyIntolerance (D-19b).
2. `GET Patient/[id]` returns that Patient (default id `pt-dm2-a`, a fixture patient of `contracts/fixtures`; load it first, for HAPI with `npm run hapi`).
3. For each of the other five types, `GET [Type]?patient=[id]` returns a `Bundle` of type `searchset` whose entries are all of that type.
4. `GET Patient/no-such-patient-x9` answers 404.

A server that needs sign-in: pass `--token` (a bearer token). Our EMR uses SMART Backend Services (`docs/SMART_DESIGN.md`); its own tier 1 run is `test/tier1-emr-db.test.js` (S19.08b, needs `EMR_TEST_ADMIN_URL`).
The check is `src/interop/tier1.js` (no dependencies); `test/tier1.test.js` runs it against mock servers.

## Tier 2 checks (all must pass; **this writes**)
Tier 2 writes Observations for the patient (default `pt-fever-d`): use a synthetic or throwaway server. VCF must list the server in `VCF_FHIR_SERVERS`; `--token` is the bearer token VCF uses for both its reads (`$populate`) and its write (`$extract`). On our EMR that means a SMART token with read scopes for what `$populate` reads (the six types of tier 1 and `system/QuestionnaireResponse.rs`, which our EMR serves beyond tier 1 for VCF) and `system/Observation.c` for the write; the script uses the same `--token` for its own reads and hands it to VCF.
1. Every tier 1 check passes (otherwise VCF is not called).
2. `$populate`: `POST [VCF]/Questionnaire/body-temperature/$populate` with `subject` and `fhirServer` answers 200 and fills at least one answer.
3. `$extract writes`: `$extract` of that response with `fhirServer` answers 200, returns a `transaction` Bundle and a `transaction-response` in which every entry is 2xx.
4. `read back`: each Observation VCF sent is read with `GET [base]/Observation/[id]` with the same code and value.
5. `resend`: the same `$extract` again is accepted and the Observation is unchanged.
The check is `src/interop/tier2.js` (no dependencies); `test/tier2.test.js` runs it against a mock server and a mock VCF.

## Tier 3 checks (all must pass; **this writes**)
Tier 3 is tier 2 and then a write the check makes itself, without VCF (D-19j). Same options as tier 2 (`--vcf` is needed for the tier 2 part). The check writes Observations `tier3-<run>` for the patient (default `pt-fever-d`): use a synthetic or throwaway server. On our EMR the write needs a SMART token with `system/Observation.c` and an installed body temperature element.
1. Every tier 2 check passes (otherwise nothing more is written).
2. `capability: transaction`: `GET [base]/metadata` states the `transaction` interaction.
3. `write`: `POST [base]` with a transaction Bundle of one body temperature Observation (`PUT Observation/<own id>`, LOINC 8310-5, Cel) answers 2xx and a `transaction-response` with a 2xx entry.
4. `read back`: the Observation is read with the same code and value.
5. `resend`: the same Bundle again is accepted; a search by patient (sent with `Cache-Control: no-cache`, because stock HAPI answers a repeated search from a cache for about a minute) finds that id once, with the same value.
6. `all or none`: a transaction of one good new Observation and one broken entry (a non-numeric value) is refused (not 2xx), and the good one is not stored.
The check is `src/interop/tier3.js`; `test/tier3.test.js` runs it against mock servers (no VCF, no database).
HAPI: `scripts/vcf-hapi.js` runs this check (tier 2 first) after its own steps. Stock HAPI may accept a transaction with a broken entry or store part of it; if the first real run shows that, tier 3 stays unmet for HAPI and the finding is written here (the check is not weakened).
