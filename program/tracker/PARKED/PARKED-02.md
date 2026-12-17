# Tracker PARKED, chunk 02 (index: `../PARKED.md`)

## S12.09 (from S12)
**Why parked:** covered by S14.09 (Fill pathway); live check goes to the owner list

- [ ] **S12.09** [EMR] Find why pathways do not show; show the VCF pathway suggestion in the chart. Sized 2026-12-11: finding plus two builds across VCF and EMR, so split into a to d; tick when all are done
  - (finished sub-rows S12.09a, S12.09b are in TRACKER_ARCHIVE.md, batch 2026-12-12)
  - [~] **S12.09c** [EMR] Chart panel shows name, why suggested, steps (text only). Log: `logs/PARKED.md`
  - [ ] **S12.09d** [Owner, EMR, VCF] Check the live apps (after S12.14): installs kept, admin page and demo switch reachable, panel shows

## S12.13 (from S12)
**Why parked:** content pack: author it after definitions are FHIR (S20), not in the old format

- [ ] **S12.13** [Market] (was blocked on the generator carrier; the route is now proven by S12.12: an authored Case pathway and profile with a generator block, then the pack) Snake bite pack (20 min clotting time, pathway): proof that the route repeats
  - [~] **S12.13a** [Market] Log: `logs/PARKED.md`
  - [~] **S12.13b** [Market] Log: `logs/PARKED.md`
  - [~] **S12.13c** [Market] Log: `logs/PARKED.md`

## S12.14 (from S12)
**Why parked:** S12.14a and S12.14b (https address allow-list, optional token) are reused by S19.06; the Render settings (S12.14d) are done when S19.06 needs them

- [ ] **S12.14** [EMR, VCF] Connect the two Render apps and add a live smoke-test script
  - [~] **S12.14a** [EMR] `src/vcf/client.js`: https VCF address allowed only for a host named in `EMR_VCF_ALLOWED_HOSTS` (none by default; loopback http unchanged); `EMR_VCF_TOKEN` … Log: `logs/PARKED.md`
  - [~] **S12.14b** [VCF] Optional `VCF_API_TOKEN`: when set, `/suggest`, `/prefill`, `/extract`, `/forms/*/questionnaire` and CDS Hooks need the bearer token (constant-time compare, … Log: `logs/PARKED.md`
  - (finished rows S12.14c are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [ ] **S12.14d** [Owner] Set the Render environment variables (EMR: `EMR_VCF_URL`, `EMR_VCF_ALLOWED_HOSTS`, `EMR_VCF_TOKEN`; VCF: `VCF_API_TOKEN`, `VCF_ALLOWED_HOSTS`), then run the smoke script Checklist prepared 2026-12-12: `docs/S12_14d_CHECKLIST.md` (token, variables, VCF steps, smoke command, failure table). Waiting for you

## S12.17 (from S12)
**Why parked:** import half is S21.05; kept for its text

- [ ] **S12.17** [EMR] Outside-file converter: transaction, searchset or batch Bundle to `collection`; `urn:uuid` references to `Type/id`; several Patients: choose one; nothing guessed silently. Sized 2026-12-12: converter, route and screen are over size S. Split into a to c; tick when all are done. Decisions made while sizing (tell me to change): one new file `src/import/convert-bundle.js`; a Bundle that names several Patients is never guessed: the answer is the list to choose from; an id that is not usable gets a stable new one (`imp-` and 16 hex), or the `urn:uuid` of its fullUrl
  - (finished rows S12.17b are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [~] **S12.17c** [EMR] Import screen: show the changes, and a choose-Patient list that sends the pick. Log: `logs/PARKED.md`
  - (finished sub-row S12.17a is in TRACKER_ARCHIVE.md, batch 2026-12-14)

## S12.19 (from S12)
**Why parked:** the sample files (big Synthea patient, HAPI-style example, a bad file) are the fixtures for S19.04 and S21.05

- [ ] **S12.19** [EMR] 3 outside sample files as test fixtures (big Synthea patient, HAPI-style example, a bad file) with their source in a README. Split 2026-12-12 into a and b (the HAPI file was not attached yet); tick when both are done
  - (finished sub-rows S12.19a, S12.19b are in TRACKER_ARCHIVE.md, batch 2026-12-14)

## S14.11 (from S14)
**Why parked:** needed only while the `fhir_*` feed lives; skip if S19.07 retires the feed (D-19c)

- [ ] **S14.11** [EMR] Feed parity for encounter-built data. Done when: real-PostgreSQL test passes
