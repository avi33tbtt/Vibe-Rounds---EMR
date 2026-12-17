# Tracker PARKED, chunk 03 (index: `../PARKED.md`)

## S14.12 (from S14)
**Why parked:** moved into S20.05 (recommender contract)

- [ ] **S14.12** [EMR] `engine` setting local or vcf, parity on the live demo. Done when: both give the same suggestions

## S16.09 (from S16)
**Why parked:** covered by S19.05 (Case and Cohort ingest) once the feed is retired; revive if the owner keeps the feed

- [ ] **S16.09** [Case, Cohort] Engine-recorded data is counted by the installed disease modules. Done when: a synthetic encounter changes the expected counts

## S0.10 (from S0)
**Why parked:** SNOMED CT licence enquiry after 1 January 2027 (owner 2026-12-11); part of real terminology

- [ ] **S0.10** [Owner] Send SNOMED CT licence enquiry; get LOINC and RxNorm accounts. Owner 2026-12-11: **after 1 January 2027**; not blocking anything before then

## Stage S9 (whole stage file)
**Why parked:** replaced by S21 (profile packs), after S19 and S20; the owner plan is the 2026-12-14 direction

# Tracker S9 (open rows only)

> Part of `../../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../../TRACKER_ARCHIVE.md`. Stage design note: `../../stages/`.

## S9. EMR ease of use and FHIR profiles
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S9.01** (on hold, owner plan needed) [Owner] Describe the EMR ease-of-use changes and the FHIR profiles wanted (after S0 to S8 are complete). Claude then splits the work into rows here. Done when: the owner's description is written down as rows
- [!] **S9.02** (on hold, owner plan needed) [EMR] Modify the EMR for ease of use and FHIR profiles, as described in S9.01. Split before building. Done when: set per sub-row when S9.01 is answered


## Stage S10 (whole stage file)
**Why parked:** real terminology: waits for the licences (after 1 January 2027)

# Tracker S10 (open rows only)

> Part of `../../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../../TRACKER_ARCHIVE.md`. Stage design note: `../../stages/`.

## S10. Real terminology across the whole ecosystem
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S10.01** (on hold, owner plan needed) [All] Inventory every place each repo uses demo or draft codes, and how each could load real SNOMED CT, LOINC and RxNorm files (the Cohort app already can add SNOMED files). Propose one shared way. Also check the Cohort `htn` module, which has only one SNOMED code beside six ICD-10 codes (S7.01 report). Done when: the list and proposal are agreed by the owner
- [!] **S10.02** (on hold, owner plan needed) [All] Load real terminology files from the owner's own licensed copies in every app (EMR, VCF, VCC, Case, Cohort, Market), easily, with the release and version shown. Licensed files are never committed. Split before building. Done when: each app loads a release and shows its version
- [!] **S10.03** (on hold, owner plan needed) [All] Real terminology takes over: once loaded, demo and draft codes are not used; a missing code is reported, never filled from the demo set. Split before building. Done when: end-to-end test: with a release loaded no app reads a demo code


## Stage S11 (whole stage file)
**Why parked:** user guide: write it when the build is stable, after S20

# Tracker S11 (open rows only)

> Part of `../../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../../TRACKER_ARCHIVE.md`. Stage design note: `../../stages/`.
