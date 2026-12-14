# FHIR connection assessment (S19.01, W01)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14. Read-only: no code was changed. Sources read: `FHIR_EMR_INTEGRATION.md`, `ARCHITECTURE.md`, `docs/API.md` and the named source files of the EMR, VCF, Case and Cohort repos (shallow clones of `main`). Not read: VCC, Marketplace. Nothing here was run against a live server.

## 1. A correction first
Earlier in this programme (in chat, not in these files) the EMR was described as openEHR-like. **That was wrong.** The EMR already stores **FHIR R4 resources**: `emr.resource` holds one row per version of a resource as JSON (`migrations/0001_emr_core.sql`), append-only, with a latest-version table kept by a trigger, validation (`src/store/validate.js`) and coding rules (`src/store/coding.js`), and every call goes through permission and audit (`src/auth/guard.js`). There is no archetype or template layer (a search for "openEHR" and "archetype" finds nothing). So the plan to "connect any FHIR EMR" needs no storage migration; the EMR side is a thin read layer over what exists.

## 2. The connection list against each repo
| Connection point | EMR | VCF | Case | Cohort |
|---|---|---|---|---|
| FHIR read and search API | **None.** Only `GET /api/patients/:id/fhir-export` (one patient, `collection` Bundle, doctor only, audited, identified; `src/server/fhir-export.js`) | n/a | n/a | n/a |
| `CapabilityStatement` (`/metadata`) | None | None | n/a | n/a |
| Takes patient data in | n/a | **A FHIR R4 Bundle in the request body** (`POST /suggest`, `/prefill`, `/extract`; 1,000,000 byte limit). It never fetches from a server and has no database | Connector to any FHIR R4 server (below), and file import (JSON, NDJSON, CSV) | Same connector and file import |
| Connect to a FHIR server | n/a | **No.** The CDS Hooks route ignores `fhirServer` and `fhirAuthorization` | **Yes** (`/api/ehr/*` routes; tests exist) | **Yes**, shared code in `knowledge.js`: auth none, bearer, basic, client secret, SMART Backend Services (private key JWT), custom headers; sources list, ids, Group, Bulk `$export`; presets HAPI, SMART sandbox, Epic, Oracle Health; secrets kept in memory only; names that lead to a private network are refused |
| Recommendations as CDS Hooks | EMR uses VCF's own `/suggest`, not CDS Hooks | `GET /cds-services` and `POST /cds-services/vcf-form-suggestions`, hook `patient-view` only. Cards are **links only** (no suggestion or action cards); a pathway gives no card; the full `prefetch` (conditions, observations, responses) is required or the answer is 412; no JWT check; no CORS; links are `http://` | n/a | n/a |
| `PlanDefinition/$apply` | None | None (pathways are a separate list in the `/suggest` answer) | n/a | n/a |
| SDC forms | Fills and extracts through VCF (`src/vcf/client.js`); pathway steps as a Questionnaire (`src/pathways/questionnaire.js`) | Serves `GET /forms/:id/questionnaire`; `POST /prefill` and `POST /extract` are custom paths, not `$populate` and `$extract`; extract returns observations and a Bundle, writes nothing | n/a | n/a |
| Login | Its own accounts and sessions (`src/auth`) | One static bearer token (`VCF_API_TOKEN`) | Own login; as a client supports SMART Backend Services | same |
| SMART on FHIR launch (EMR launches an app) | None | None | None | None |
| Terminology service (`$translate`, `$expand`, `$lookup`, `ValueSet`) | Local store (`src/terminology`: SNOMED RF2, LOINC, RxNorm loaders), no FHIR operations | Demo subset lookup only | n/a | n/a |
| Analytics feed | `fhir_*_emr` tables, de-identified, projected from an outbox (`src/feed`) | n/a | Reads that feed (read-only role) | Reads that feed |

## 3. What this changes in the plan
1. **W09 (S19.03) is smaller than written.** The store is already FHIR JSON with versions and permissions. The work is a read and search layer (`/fhir/<Type>/<id>`, `?patient=`, `?code=`, `_count` paging), a `CapabilityStatement`, and reusing the permission and audit pattern of `fhir-export.js`.
2. **W11 (S19.05) is mostly built.** Case and Cohort can already pull from any FHIR R4 server, including Bulk `$export` and SMART Backend Services. What is missing is proof: running them against a local HAPI server and against our EMR once W09 exists, and comparing counts. I saw stubbed tests for the connector (`ehr-ui.test.js` replies with a stub); I did not check whether any test reaches a real server.
3. **W12 (S19.06) has a standard answer.** CDS Hooks lets a service fetch what it needs from the caller's `fhirServer` when prefetch is missing. VCF currently ignores that field and wants the full prefetch. Honouring `fhirServer` (with the private-address refusal Cohort already has) is how "any EMR" connects without changing VCF's no-database design.
4. **W19 and W20 (S20.04, S20.05)** are extensions, not new builds: add `$populate` and `$extract` names beside `/prefill` and `/extract`; add suggestion cards, a pathway card or `$apply`, and an `encounter-start` hook; check the JWT; CORS where wanted.
5. **No FHIR terminology operations exist anywhere.** `$translate` for local codes is a gap not yet on the work list. I suggest adding it under S20 only if you want vendors with local codes to connect; otherwise leave it out.
6. **No SMART launch anywhere.** Login for "any EMR" can stay a bearer token or SMART Backend Services for now; a launch flow is separate work.
7. **The `fhir_*_emr` feed is a second route to Case and Cohort.** With the connector proven (W11), the feed becomes optional, which is the D-19c decision.

## 4. Decisions for W02 (D-19a to f), with a recommendation each
| ID | Question | Recommendation |
|---|---|---|
| D-19a | Capability tiers | Accept three: 1 read-only (recommendations, analytics); 2 plus SDC forms; 3 plus write-back |
| D-19b | Smallest resource set every connected EMR serves | Patient, Encounter, Condition, Observation, MedicationRequest, AllergyIntolerance (the six the EMR already stores and VCF reads), FHIR R4 |
| D-19c | Fate of the `fhir_*` feed | Keep until W11 passes against our EMR and HAPI, then decide; the de-identified feed is the safer route for real use, the connector the more general |
| D-19d | Case and Cohort databases | Keep their own; they ingest |
| D-19e | Login | Bearer token now; SMART Backend Services for server-to-server; SMART launch only if you ask |
| D-19f | Reference test server | Stock HAPI R4, run in CI; check first whether it can run in Claude's sandbox |
