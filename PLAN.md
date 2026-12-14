# VibeRounds EMR (FHIR edition): plan and tracker

> **PROTOTYPE. Synthetic data only. Not for clinical use. No real patient data, ever.**
> Written 2026-12-08 from a read of the eight repos. No code or tests were run.
> Repo: https://github.com/avi33tbtt/Vibe-Rounds---EMR

> **Task order and status now live in [`program/TRACKER.md`](program/TRACKER.md).** This file is the EMR design; its section 9 boxes are not ticked.

## 0. Protocol ("do next")
1. Clone this repo and only the repos the task names (`git clone --depth 1`). If a clone fails, stop.
2. Read sections 0 to 5 and the one task. Do the first unticked task in section 9 only. Sizes: only S is built in one go (see `program/README.md`, "Split before building"); split anything M or bigger into S sub-rows first, build the first, and stop.
3. Run the task's "Done when" check. Never tick a failed or unrun check.
4. Deliver a zip of changed files only, tick the task, add a log line, ask "Run tests, or do next?".
5. Other repos are edited only by their own plans (section 8). Reused code goes to `vendor/` with repo, path and commit.

## 1. Goal and boundary
A FHIR R4 (4.0.1) EMR that is the system of record for the **FHIR stack**, coded in SNOMED CT, LOINC and RxNorm.

| In the FHIR stack | Role |
|---|---|
| **This EMR** (new) | Registers, records, stores FHIR resources, publishes the analytics feed |
| VCF | Suggests SDC forms for the patient context; extracts answers |
| VCC-FHIR | Read-only, reviewed signals about the patient context |
| Marketplace (`fhir/`) | Pathways, disease modules, analytics definitions |
| Case analytics app / Cohort analytics app | Read the feed. Their DB schema and UI are the standard |
| Vibe-Rounds---CCIS | Listed on the FHIR side: only its FHIR Mode, later (phase 7) |

**CCIS side, unchanged:** EMR Enhancer, Clinical Intelligence Studio, native CCIS engine and `ccis-market/1`. That side already works. This EMR is not a rewrite of the EMR Enhancer and shares no database with it.

**Not v1:** billing, claims, inventory, scheduling optimisation, being a general FHIR server, SMART on FHIR, real patient data.

## 2. Decisions
| ID | Decision | Status |
|---|---|---|
| E-01 | New repo, separate from the EMR Enhancer | **Assumed, confirm** |
| E-02 | Node 22, Express, `pg`, PostgreSQL 16, plain JavaScript, no build step | Assumed |
| E-03 | SNOMED CT for everything except LOINC for labs and RxNorm for drugs | Owner |
| E-04 | Vital signs: LOINC first (FHIR vital-signs profile and current analytics need it), SNOMED CT as a second coding | **Assumed, confirm** |
| E-05 | Drug allergies use RxNorm ingredient; food and environmental allergies use SNOMED CT | **Assumed, confirm** |
| E-06 | ICD is never entered or stored by the EMR. Marketplace ICD10 codes stay as read-side matching for imported data | Follows E-03 and VCF F-023 |
| E-07 | One database: private schema `emr` (source of truth) plus the analytics `fhir_*` tables as a derived feed | Assumed |
| E-08 | The feed is de-identified (section 5) | Assumed; required by case app CD-11 |
| E-09 | UI follows the case and cohort apps | Owner |
| E-10 | The EMR is the only writer of clinical records. VCF and VCC return suggestions and files | Keeps VCF and VCC read-only |

## 3. Coding rules
`coding[0]` is always the primary system below. Both analytics apps index only `coding[0]`.

| Data (resource.element) | Primary | Also allowed |
|---|---|---|
| Problem, diagnosis (`Condition.code`) | SNOMED CT | local |
| Symptom, finding, exam answer, coded value | SNOMED CT | |
| Lab order and result (`ServiceRequest.code`, lab `Observation.code`, `DiagnosticReport.code`) | LOINC | SNOMED CT |
| Vital signs | LOINC (E-04) | SNOMED CT |
| Procedure, imaging order, referral | SNOMED CT | |
| Medication (`medicationCodeableConcept`) | RxNorm | local brand |
| Dose route, form, site; specimen; body site | SNOMED CT | |
| Allergy substance | RxNorm or SNOMED CT (E-05); reaction SNOMED CT | |
| Vaccine (`Immunization.vaccineCode`) | SNOMED CT | CVX on import only |
| Units | UCUM | |
| FHIR status, category, class fields | The HL7 code systems FHIR requires | |

- **Unmapped:** keep `text`, add no guessed code, list it in the "Needs coding" queue. Reuse the `code_enrichment` review states (proposed, approved, edited, rejected).
- **Local drugs (Nepal brands):** a formulary table maps each product to an RxNorm ingredient or clinical drug, reviewed by a named person. Many may have no exact match.
- **Terminology data** loads from your own licensed releases (SNOMED RF2, `Loinc.csv`, RxNorm RRF) into schema `terminology`. Never committed. Each stored coding keeps its release `version`.
- The loader also fills the existing `snomed_concept` and `snomed_isa` tables so both analytics apps get the hierarchy.
- **Licence check before any deployment:** non-member territories apply through SNOMED's MLDS yearly; fee exemption depends on World Bank classification and does not by itself remove the licence step. Confirm Nepal's position with info@snomed.org. Web applications may need extra permission. Sources: https://www.snomed.org/get-snomed and https://www.snomed.org/fee-exemptions

## 4. Data model

### 4.1 Source of truth: schema `emr` (private)
Not granted to `vibe_readonly`.

| Table | Holds |
|---|---|
| `emr.resource` | `type, id, version, patient_id, status, json JSONB, recorded_at, recorded_by`. Primary key `(type, id, version)`. Append only: a change is a new version |
| `emr.current` | Latest version per `(type, id)`, with search columns |
| `emr.patient_identity` | MRN and other identifiers, feed pseudonym |
| `emr.users`, `emr.sessions`, `emr.audit_log` | Separate from the analytics apps' `public.users`, so no EMR account gains analytics rights |
| `emr.outbox` | Resources waiting to be written to the feed |
| `emr.form_capture` | QuestionnaireResponse plus VCF form id, version, checksum |

No hard delete of clinical data. A mistake is `entered-in-error`.

Resources: Patient, Practitioner, Organization, Encounter, Condition, Observation, AllergyIntolerance, MedicationStatement, MedicationRequest, MedicationAdministration, ServiceRequest, Specimen, DiagnosticReport, Procedure, Immunization, DocumentReference, QuestionnaireResponse, Provenance.

### 4.2 Analytics feed: the existing schema, unchanged
`public.fhir_{patient,encounter,observation,diagnosis,procedure,immunization,medication,allergy,organization}_emr`, batch suffix `emr`.

- DDL is vendored from the case app's `server.js` (`FHIR_TABLES`, `batchDdl`) and the row mapping from `mapResource`, at commit `0e569a3`. A test fails if a column differs.
- Common columns: `fhir_resource_id` (unique), `fhir_resource_type`, `patient_id`, `json_content`, `imported_at`, `ingestion_batch_id`.
- Upsert on `fhir_resource_id`. `entered-in-error` **deletes** the feed row (no status filter was found in the analytics apps). History stays in `emr.resource`.
- Grant `SELECT` on each feed table to `vibe_readonly` explicitly (default privileges only cover the analytics owner role). The analytics app role also needs read access.
- The feed is disposable: `npm run feed:rebuild` recreates it, so a batch delete in an analytics app loses nothing.

**Mapping traps the projector must handle**
| Trap | Handling |
|---|---|
| Only `coding[0]` is read | Section 3 ordering |
| `value` is numeric; components are ignored | Blood pressure: also emit one derived row per component (systolic, diastolic), id `<id>-<code>` |
| Medication code is read only from `medicationCodeableConcept` | Never use `medicationReference` in the feed |
| `substance` and `reaction` store display text | Always send a display |
| `encounter_type` is `class.code` | Use AMB, EMER, IMP |

## 5. Privacy in the feed
The analytics apps accept only de-identified, approved, permitted data, and can send case data to an external LLM. So the projector, not the user, de-identifies:
- patient id becomes a stable pseudonym (keyed hash, key in env);
- no name, MRN, phone, address, practitioner name, narrative `text`, notes, attachments or free-text answers;
- birth date reduced to year (stored as 1 January);
- an allow-list of elements per resource builds `json_content`; anything not listed is dropped.

This is not a certified de-identification (clinical dates remain). With synthetic data that is acceptable; real data needs ethics, legal and security review first.

## 6. UI
Copy the case app's tokens and layout (`index.html` `:root` blocks), which already follow the cohort app: accent `#0d6b50`, hover `#0a553f`, tint `#e7f3ee`, light and dark, white app bar, tab row, `.card`, `.chip`, `.btn-primary`, guide box, busy bar, right-hand source drawer, slim "synthetic data" banner. No CDN or external fonts; 44px touch targets; keyboard access.

| Tab | Content |
|---|---|
| Patients | Search, register, open chart (explorer table pattern) |
| Chart | Summary, problems, allergies, medications, vitals, results, timeline |
| Encounter | Visit or admission, notes, forms |
| Orders and results | Lab (LOINC), imaging and procedures (SNOMED CT), prescriptions (RxNorm), result acknowledgement |
| Forms | VCF suggestions, fill, review before save |
| Signals | VCC read-only signals with rule, version, matched and missing inputs |
| Coding | Needs-coding queue, formulary mapping, terminology release status |
| Admin / Audit | Users, roles, audit log, feed status |

Roles: admin, doctor, nurse, lab, viewer.

## 7. Integration contracts
```
 user -> EMR (emr.resource) --projector (de-identify)--> fhir_*_emr --> case + cohort analytics
          |  ^
          |  +-- suggestions, signals, extracted Observations
          +--> VCF  /suggest /prefill /extract
          +--> VCC  signals API (not built yet: VCC T-070)
 Marketplace fhir/ --(checksum-verified)--> VCF, VCC, analytics
```
- **VCF:** server-side calls only (VCF has no authentication or TLS; keep it on loopback). Send one patient's complete resources, under its 1,000,000 byte limit; if too big, say so and do not truncate. `/extract` returns a `collection` Bundle: a person reviews, then the EMR writes it with Provenance. Store the QuestionnaireResponse so a form is not suggested twice. Without released content VCF suggests nothing.
- **VCC:** display only. Never creates an order or diagnosis. Panel stays hidden until the API exists.
- **Marketplace:** read `fhir/` and verify against `fhir/manifest.json`. Disease modules already carry SNOMED CT beside ICD10.
- **Analytics:** through the feed only; no HTTP coupling. Suffix `emr` is reserved for the EMR.
- **Failure rule:** if VCF, VCC or analytics is down, the EMR still records. Missing is shown as missing, never as normal.
- **FHIR out:** `GET Patient/{id}/$everything`-style Bundle export (identified, permission-gated, audited). Import goes through a review staging step.

## 8. Changes needed in other repos
Each repo gets a `FHIR_EMR_INTEGRATION.md` with its own rows.

| Repo | Change |
|---|---|
| VCF | Adopt the shared UI; read context from the feed-shaped schema; confirm EMR call contract |
| VCC-FHIR | Shared UI; E-03 replaces V-007 for new content (ICD10 only as crosswalk); signals API contract |
| Case analytics | Reserve suffix `emr`; check SNOMED vaccine codes and component rows |
| Cohort analytics | Same, plus `fhir_organization` compatibility |
| Marketplace | SNOMED/LOINC/RxNorm present in every `fhir/` package; reconcile Encyclopedia D2 |
| CCIS, Studio, EMR Enhancer | Boundary note only. No code change |

## 9. Tasks
**Phase 0: foundation**
- [ ] **E0.1 (S)** Repo scaffold, CI, `npm test`, README, `DECISIONS.md`, `NOTICE.md`, `.gitignore` (`.env`, `terminology/licensed/`, `node_modules/`). Done when: CI green.
- [ ] **E0.2 (S)** Confirm E-01, E-04, E-05, E-07, E-08. Done when: recorded in `DECISIONS.md`.
- [ ] **E0.3 (S)** Vendor schema DDL, `mapResource`, UI tokens, with provenance. Done when: checksum test passes.

**Phase 1: core**
- [ ] **E1.1 (M)** Migrations for schema `emr`, append-only triggers. Done when: UPDATE and DELETE are refused in a test.
- [ ] **E1.2 (M)** Auth, roles, audit (reuse EMR Enhancer / case app modules). Done when: permission matrix test passes.
- [ ] **E1.3 (M)** Resource store: create, new version, entered-in-error, validation. Done when: version history test passes.

**Phase 2: terminology**
- [ ] **E2.1 (M)** Demo subset and search (reuse VCF `src/terminology`). Done when: search selftest passes.
- [ ] **E2.2 (M)** Loaders for RF2, LOINC, RxNorm. Done when: synthetic release files load.
- [ ] **E2.3 (S)** Coding-rule validator for section 3. Done when: an ICD or wrong-system coding is refused.

**Phase 3: feed (before most UI, so integration is proven early)**
- [ ] **E3.0 (S)** Seeded synthetic diabetes and hypertension patients written through the resource store (reuse the cohort app `synthetic.js`). Done when: same seed gives the same records.
- [ ] **E3.1 (M)** Outbox and projector for the nine tables. Done when: rows equal `mapResource` output.
- [ ] **E3.2 (M)** De-identifier allow-list. Done when: planted names, MRN and free text never appear in the feed.
- [ ] **E3.3 (S)** Rebuild, grants, entered-in-error, BP component rows. Done when: real-PostgreSQL test passes.
- [x] **E3.4 (S)** Case app opens a synthetic EMR patient from scope `batch:emr`. Done when: seen in a browser.

**Phase 4: clinical screens** (each M, done when its route and browser checks pass)
- [x] **E4.1** Shell and Patients  - [x] **E4.2** Chart and problems  - [x] **E4.3** Allergies and medications
- [x] **E4.4** Encounters and vitals  - [ ] **E4.5** Lab orders, results, acknowledgement
- [x] **E4.6** Procedures, immunizations, notes  - [ ] **E4.7** Coding queue and formulary

**Phase 5: VCF**
- [ ] **E5.1 (M)** Suggest and prefill proxy. - [ ] **E5.2 (M)** Fill, extract, review, save.
  Done when: Fever to temperature form works end to end and is not re-suggested.

**Phase 6: VCC**
- [x] **E6.1** Signals panel: built, then removed (owner 2026-12-10: only VCF suggests to the EMR).

**Phase 7: later**
- [ ] **E7.1** FHIR export and staged import  - [ ] **E7.2** CCIS FHIR Mode mapping (one direction, explicit, versioned)
- [ ] **E7.3** Backup, restore test, HTTPS (reuse EMR Enhancer chunks)

**First slice:** diabetes plus hypertension, synthetic patients: register, diagnose (SNOMED CT), BP and HbA1c (LOINC), metformin (RxNorm), see the case in analytics. That is E0 to E3 plus E4.1 to E4.5.

## 10. Open questions
1. Is E-01 right, or should the EMR Enhancer be converted instead?
2. E-04 and E-05 as written?
3. Does national reporting need ICD? If yes, it should be a reviewed export-time crosswalk, not data entry.
4. Same database as the analytics apps (E-07), or a separate analytics database the projector writes to?
5. Encyclopedia D2 says external EMRs get no SDC forms. This plan treats this EMR as internal to the FHIR stack, so it uses VCF forms. Agreed?

## 11. Log
| Date | Task | Note |
|---|---|---|
| 2026-12-08 | plan | Written; nothing built or tested |
