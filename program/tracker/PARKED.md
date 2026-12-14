# Parked rows (not deleted)

> Part of `../TRACKER.md`. Taken out of the stage files on 2026-12-14 (owner: sort the tracker, FHIR-native direction, decision E-11). Full row text kept below. To revive a row, move it back into its stage file. Read only when asked.

## S8.12 (from S8)
**Why parked:** split: the export half became S19.03 (FHIR read API), the import half S21.05; this row is kept for its text

- [ ] **S8.12** [EMR] E7.1 FHIR export and staged import (plan: identified, permission-gated, audited export; import only through a review staging step). Sized 2026-12-11: four jobs, split into a to d; tick when all are done. Done when: round trip
  - (finished sub-rows S8.12a, S8.12c, S8.12d and rows S8.13, S8.14 are in TRACKER_ARCHIVE.md, batch 2026-12-11 b)
  - [~] **S8.12b** [EMR] "Download chart (FHIR)" button on an opened chart, doctor only. `public/chart-export.js`, `public/index.html`; browser check `test/browser/chart-export.check.py` written, **not run** (no PostgreSQL or Playwright here). Done when: the downloaded file equals the route's Bundle; a nurse does not see the button

## S8.15 (from S8)
**Why parked:** release tags wait until S19 to S20 are done

- [ ] **S8.15** [All] VCC T-090, T-091; README, KNOWN-LIMITS, `v0.1.0-demo` tags. Sized 2026-12-11: six repos plus an owner decision, so split into a to h; tick when all are done
  - [~] **S8.15a** [VCC] T-090: full test run 38/38 with and without a Marketplace clone; fixed the two selftests that failed on `analytics-spec` (encyclopedia reader now skips the other Marketplace types); README rewritten; `docs/KNOWN-LIMITS.md`. VCC `0248061`
  - [~] **S8.15b** [EMR] README tidy and `docs/KNOWN-LIMITS.md` (open EMR findings 3, 4, 5, 8, 9, 10; TZ note; browser checks not run). Docs only, no test needed
  - [~] **S8.15c** [VCF] README tidy and `docs/KNOWN-LIMITS.md` refreshed (security finding 6, current status). VCF `1c8da9c`; `npm test` 38/38 on 2026-12-11
  - (finished rows S8.15d, S8.15e are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [~] **S8.15f** [Market] README status and new `docs/KNOWN-LIMITS.md`. Market `51749e7`; tests 254: 252 pass, 0 fail, 2 skipped with the pinned CCIS clone; catalog, index, relation and dependency checks pass. **Found: no `index.sig.json`, and CI requires a signature on a `v*` tag, so S8.15h needs the owner to sign the Marketplace release first**
  - [~] **S8.15g** [Owner] Owner 2026-12-11: "fix as needed". Taken as the suggestions in `docs/DECISION_S8_15g.md`: **fix** 3, 7, 8, 10, 11, 12, 13, 15, 16, 17, 18; **accept and document** 4, 5, 6, 9, 14; **19** stays as is (shared accounts, documented). Change any of it by telling me. Fixes are rows g1 to g6. Still yours: signing the Marketplace release, S8.09, tag name check
    - [~] **S8.15g3** [VCC] Findings 7, 8, 10: listens on 127.0.0.1 by default (HOST wins; 0.0.0.0 on Render), Host check (421, `VCC_ALLOWED_HOSTS`), CSP and Referrer-Policy, HSTS over HTTPS. VCC `059c2c7`; app selftest extended, 38/38 with and without the Marketplace clone. **Not seen in a real browser**: the page policy allows inline script and style, so a UI check of all three pages (graph, list, market) is still due
    - [~] **S8.15g4** [Case] Findings 12, 13, 15, 16, 18. Sized 2026-12-11: five findings over size S, split into a to c; tick when all are done
      - [~] **S8.15g4a** [Case] Findings 12, 13, 15: JSON limit 6 MB (`JSON_MAX_BYTES`), import route only `IMPORT_MAX_BYTES`; listens on 127.0.0.1 (`HOST`; 0.0.0.0 on Render); DB certificate checked (`DB_SSL_CA`, `DB_SSL_INSECURE`). Case `8f1ed8f`; `test/server-hardening.test.js` 4/4, server and case-file tests pass; not tried against a real remote database or `npm run stack:e2e`
      - [~] **S8.15g4b** [Case] Finding 16: new `http-headers.js` first in `createApp`: CSP (inline allowed, `connect-src` http and https for the browser's LLM calls), frame protection, nosniff, Referrer-Policy, HSTS over HTTPS, no `X-Powered-By`, Host check 421 (`CASE_ALLOWED_HOSTS`). Case `bb45f00`; `test/http-headers.test.js` 3/3; all 206 Case test files pass one by one (database tests skipped). **Not seen in a real browser**: UI check of `index.html` and `login.html` still due (no PostgreSQL or Playwright here)
      - [~] **S8.15g4c** [Case] Finding 18: `knowledge.js` (vendored from Cohort; pin recorded with `--accept-local`, reason cites your "fix as needed"): a name that resolves to a private, link-local, shared or reserved address is refused before every FHIR or token request; redirects followed by hand (3 at most), each checked, no credentials to another origin; `EHR_ALLOWED_HOSTS` hosts and a typed loopback name stay allowed. Case `b799418`; `test/ehr-private-address.test.js` 4/4; all 207 Case test files pass one by one (database tests skipped); selftest ok. Not tried against a real FHIR server. **The Cohort copy of `knowledge.js` needs the same change in S8.15g5**
    - [~] **S8.15g5** [Cohort] Findings 12, 13, 17, 18. Sized 2026-12-11: `server.js` is one script and finding 18 is a change to the shared `knowledge.js`, so split into a and b; tick when both are done
      - [~] **S8.15g5a** [Cohort] Findings 12, 13, 17: new `http-limits.js` (6 MB default; `IMPORT_MAX_BYTES` 512 MB only for `/api/import-fhir` and `/api/snomed/hierarchy/load`; saved sessions keep 100 MB; listens on 127.0.0.1, `HOST`, 0.0.0.0 on Render); CORS headers removed. Cohort `c32e997`; `http-limits.test.js` 4/4 (includes the real `server.js` started without a database); all 18 root test files and `npm test` pass; database and browser checks not run
      - [~] **S8.15g5b** [Cohort] Finding 18: the same patch as Case's S8.15g4c applied to Cohort's `knowledge.js` (private-address check, redirects by hand). Cohort `eb24e56`; `ehr-private-address.test.js` 4/4; `knowledge.js` selftest, all 19 root test files and `npm test` pass. Case `376181f`: the vendor pin note for `knowledge.js` had lost its older B4d4 and D05 text when I recorded S8.15g4c; restored and extended; `vendor.test.js` 7/7. Case is still pinned to the old Cohort commit (a full re-sync would overwrite other local edits; left for you to decide). Not tried against a real FHIR server
    - [~] **S8.15g6** [Cohort] Findings 11, 15, 16. Sized 2026-12-11: three findings, split into a and b; tick when both are done
      - [~] **S8.15g6a** [Cohort] Findings 15, 16: new `db-ssl.js` (certificate checked; `DB_SSL_CA`, `DB_SSL_INSECURE`) and `http-headers.js` (CSP with Google Fonts, frame protection, nosniff, Referrer-Policy, HSTS over HTTPS, Host check 421, `COHORT_ALLOWED_HOSTS`). Cohort `8d55699`; `http-headers.test.js` 3/3, all root test files and `npm test` pass; headless browser: `index.html`, `about.html`, `login.html` load with no policy violation (static, no database or sign-in). Not tried against a remote database or `npm run stack:e2e`
  - (finished sub-rows S8.15g1, S8.15g2, S8.15g6b are in TRACKER_ARCHIVE.md, batch 2026-12-11 b)
  - [ ] **S8.15h** [All] T-091: `CHANGES.md` entry, tag `v0.1.0-demo` in each repo, first connectome release (DM2 + HTN). Blocked on a to g and a final `run tests` on all repos

## S12.09 (from S12)
**Why parked:** covered by S14.09 (Fill pathway); live check goes to the owner list

- [ ] **S12.09** [EMR] Find why pathways do not show; show the VCF pathway suggestion in the chart. Sized 2026-12-11: finding plus two builds across VCF and EMR, so split into a to d; tick when all are done
  - (finished sub-rows S12.09a, S12.09b are in TRACKER_ARCHIVE.md, batch 2026-12-12)
  - [~] **S12.09c** [EMR] Chart panel shows name, why suggested, steps (text only). Done when: a DM2 patient shows the panel; test added. Built 2026-12-12: `public/pathways.js` (`pathwayView`: name line, text, "Why suggested", numbered steps with hours; null or missing steps said in words), `public/index.html` note, `test/pathway-view.test.js` 3/3, `test/vcf-client.test.js` 11/11; `test/browser/pathways.check.py` has a new check (steps in the DM2 chart), **not run** (no PostgreSQL or Playwright here). Needs the real VCF with `dm.pathway-relations` activated and demo ON to show
  - [ ] **S12.09d** [Owner, EMR, VCF] Check the live apps (after S12.14): installs kept, admin page and demo switch reachable, panel shows

## S12.13 (from S12)
**Why parked:** content pack: author it after definitions are FHIR (S20), not in the old format

- [ ] **S12.13** [Market] (was blocked on the generator carrier; the route is now proven by S12.12: an authored Case pathway and profile with a generator block, then the pack) Snake bite pack (20 min clotting time, pathway): proof that the route repeats
  - Sized 2026-12-13: the snake bite pack needs a generator carrier (an authored Case pathway and profile, as for fever), encyclopedia content that does not exist yet (the CCIS-copied `snake.*` artefacts hold demo codes only, no SNOMED or LOINC element, no form, no relation set), then the pack. Over size S across three kinds of file, so split into a to c; tick S12.13 when all are done. Decisions made (tell me to change): pack id `snake-bite` (DISEASE_PACK.md point B); descriptive only, no antivenom, dose or treatment anywhere (same exclusions as `snake.documentation-path`); the form stays a draft from the encyclopedia, so the pack stays draft (S12.06c: both ways open)
  - [~] **S12.13a** [Market] BUILT 2026-12-13, Market `25da992` (authored, committed first) and `2659bec`: `authored/case/pathways/snake-bite.json` (the generic steps plus `snake-bite-review`) and `authored/case/profiles/snake-bite.json` (generator data shape: condition Snake bite SNOMED `75478009`, whole blood clotting time LOINC `3184-9` in min, typical 16 spread 6, heart rate `8867-4`; analytic block with the same two labs and ICD-10 start T63.0 as a read-side match only; summary, two line charts, drill codes; no drugs, nothing judged); `import-fhir.js` registers them (`AUTHORED_CASE_DISEASES`, `PATHWAY_CODES`, `TOPICS`, `caseTopics`: topic `snake-envenomation`) and publishes `fhir/case/pathways/snake-bite.json` and `fhir/case/profiles/snake-bite.json` byte for byte; the Case checkout's own validators accepted both (import refuses otherwise); manifest, catalog, install list (52 entries) and `ARCHITECTURE.md` file map regenerated; second import identical; Case `03724c2`, Cohort `f3b7104` unchanged. CHECKED with the real Case code: same seed gives the same bundle; 60 patients each with the Snake bite condition, 555 clotting time values (0 to 35 min, 122 over 20) and heart rates; `snake-bite-review` registers with the same modes as `fever-review`. Market suite 317 tests, 286 pass, 0 fail, 31 skipped (needs CCIS); catalog, install list, relation, dependency, governance and coding-coverage checks pass (count 20 to 22). **SNOMED and LOINC codes written from memory, unverified (draft, no clinician review: tell me to change). Clotting time numbers are demo values. Not run:** `snake-bite-review` on rows loaded into the Case database; CI not seen running
  - [~] **S12.13b** [Market] BUILT 2026-12-13, Market `f842e1a`: elements `snake.bite` (SNOMED `75478009`, ICD-10 T63.0 crosswalk only) and `snake.whole-blood-clotting-time` (LOINC `3184-9`, min, plausible 0 to 120); draft form `snake-wbct` (one number field, no reading of it); relation set `snake.wbct-relations` (`signals` snake bite to clotting time when no value and no completed `snake-wbct` form in 1 day, and `measuredBy` to the form); no treatment, product or dose anywhere. Encyclopedia index (49 entries), both projection packages, install list (53 entries), catalog and file map regenerated; 6 stale counts in 4 tests updated and the provenance filter in `encyclopedia-elements.test.js` now also skips S12 elements. Market suite 317 tests, 286 pass, 0 fail, 31 skipped (needs CCIS); relation, dependency, governance, coding-coverage and `check-pack.js --all` (4 packs) pass. **Codes from memory, unverified; the 1-day window is a demo value (tell me to change). Open for S12.13c:** `check-relations` notes the form end `snake-wbct` is "held outside this repo" (same as a VCF form), so the pack checker may or may not accept an encyclopedia form there; no signal to a pathway was written, since the Case pathway `snake-bite` is not in `index.json` (the pack lists it as a part instead)
  - [~] **S12.13c** [Market] BUILT 2026-12-13, Market `ced7d10`: `packs/snake-bite` (draft): relation set `snake.wbct-relations`, draft form `snake-wbct` 0.1.0 (from the encyclopedia, so the pack stays draft), pathway and Case profile `snake-bite` (the generator carrier), elements `snake.bite` and `snake.whole-blood-clotting-time`; no Cohort module or Case analytic spec (said in provenance); `cases/rules.json` and 4 generated cases as of 2026-12-13; install list 54 entries. `check-pack.js --all` with the EMR import step (`EMR_DIR`) passes ckd, dm2, fever, htn, snake-bite; 2 new tests in `test/check-pack.test.js`; Market suite 319 tests, 288 pass, 0 fail, 31 skipped (needs CCIS); relation, dependency, governance, coding-coverage checks pass. Also changed: the relation window of S12.13b is 3 days (the case generator needs at least 3); case onset is 60 days ago because the old-result outcome needs the bite to be older than the result (demo values, tell me to change). The encyclopedia form end is accepted by the checker (the earlier worry did not happen). Made only by the pack route; the one shared code change is the registration in `import-fhir.js` from S12.13a (same as fever). Codes unverified; CI not seen running. S12.13 and S12.13a to c tick after `run tests`

## S12.14 (from S12)
**Why parked:** S12.14a and S12.14b (https address allow-list, optional token) are reused by S19.06; the Render settings (S12.14d) are done when S19.06 needs them

- [ ] **S12.14** [EMR, VCF] Connect the two Render apps and add a live smoke-test script
  - Sized 2026-12-12: VCF is "no auth, no TLS, loopback" and the EMR refuses any non-loopback VCF address, so two public Render apps need a remote https address, a sign-in between them and a smoke script, across two repos. Split into a to d; tick S12.14 when all are done. Decisions made (tell me to change): sign-in is one shared bearer token (`EMR_VCF_TOKEN` on the EMR, `VCF_API_TOKEN` on VCF); remote VCF address only over https and only for a host in `EMR_VCF_ALLOWED_HOSTS`
  - [~] **S12.14a** [EMR] `src/vcf/client.js`: https VCF address allowed only for a host named in `EMR_VCF_ALLOWED_HOSTS` (none by default; loopback http unchanged); `EMR_VCF_TOKEN` sent as `Authorization: Bearer` on every call, checked for shape, never in an error or answer. `test/vcf-client-remote.test.js` 4/4; all other VCF client tests pass. Not tried against the live VCF (VCF does not check the token until S12.14b)
  - [~] **S12.14b** [VCF] Optional `VCF_API_TOKEN`: when set, `/suggest`, `/prefill`, `/extract`, `/forms/*/questionnaire` and CDS Hooks need the bearer token (constant-time compare, 401 without); `/health` stays open; host allow-list `VCF_ALLOWED_HOSTS` (plus `RENDER_EXTERNAL_HOSTNAME`, 421 otherwise). Done when: selftest covers token right, wrong, missing, and an unlisted host. Admin and `/ui` pages are a separate question: they are public on Render today. Checked 2026-12-12: already built in VCF `31cc54a` (`src/server/app.js` `apiToken`, `allowedHosts`; `docs/API.md`; selftest block S12.14b covers right, wrong, missing token and an unlisted Host, /health exempt); `node src/server/app.js --selftest` ok; not tried against the live Render VCF
  - (finished rows S12.14c are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [ ] **S12.14d** [Owner] Set the Render environment variables (EMR: `EMR_VCF_URL`, `EMR_VCF_ALLOWED_HOSTS`, `EMR_VCF_TOKEN`; VCF: `VCF_API_TOKEN`, `VCF_ALLOWED_HOSTS`), then run the smoke script Checklist prepared 2026-12-12: `docs/S12_14d_CHECKLIST.md` (token, variables, VCF steps, smoke command, failure table). Waiting for you

## S12.17 (from S12)
**Why parked:** import half is S21.05; kept for its text

- [ ] **S12.17** [EMR] Outside-file converter: transaction, searchset or batch Bundle to `collection`; `urn:uuid` references to `Type/id`; several Patients: choose one; nothing guessed silently. Sized 2026-12-12: converter, route and screen are over size S. Split into a to c; tick when all are done. Decisions made while sizing (tell me to change): one new file `src/import/convert-bundle.js`; a Bundle that names several Patients is never guessed: the answer is the list to choose from; an id that is not usable gets a stable new one (`imp-` and 16 hex), or the `urn:uuid` of its fullUrl
  - (finished rows S12.17b are in TRACKER_ARCHIVE.md, batch 2026-12-12 b)
  - [~] **S12.17c** [EMR] Import screen: show the changes, and a choose-Patient list that sends the pick. Done when: the screen stages a two-Patient file after a pick (browser check). Built 2026-12-12: new `public/import-view.js` (wording, pure), `public/import.js` (`stageChosenFile`: changes list, choose-Patient buttons that send `?patient=`, changes also on a refusal), `public/index.html`; `test/import-view.test.js` 3/3. **Not seen in a browser** (no PostgreSQL or Playwright here; no import browser check script exists yet): to look at: stage a two-Patient transaction file, pick one, see the batch and the change list; check at 1280 and 390 wide
  - (finished sub-row S12.17a is in TRACKER_ARCHIVE.md, batch 2026-12-14)

## S12.19 (from S12)
**Why parked:** the sample files (big Synthea patient, HAPI-style example, a bad file) are the fixtures for S19.04 and S21.05

- [ ] **S12.19** [EMR] 3 outside sample files as test fixtures (big Synthea patient, HAPI-style example, a bad file) with their source in a README. Split 2026-12-12 into a and b (the HAPI file was not attached yet); tick when both are done
  - (finished sub-rows S12.19a, S12.19b are in TRACKER_ARCHIVE.md, batch 2026-12-14)

## S14.11 (from S14)
**Why parked:** needed only while the `fhir_*` feed lives; skip if S19.07 retires the feed (D-19c)

- [ ] **S14.11** [EMR] Feed parity for encounter-built data. Done when: real-PostgreSQL test passes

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

> Part of `../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../TRACKER_ARCHIVE.md`. Stage design note: `../stages/`.

## S9. EMR ease of use and FHIR profiles
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S9.01** (on hold, owner plan needed) [Owner] Describe the EMR ease-of-use changes and the FHIR profiles wanted (after S0 to S8 are complete). Claude then splits the work into rows here. Done when: the owner's description is written down as rows
- [!] **S9.02** (on hold, owner plan needed) [EMR] Modify the EMR for ease of use and FHIR profiles, as described in S9.01. Split before building. Done when: set per sub-row when S9.01 is answered


## Stage S10 (whole stage file)
**Why parked:** real terminology: waits for the licences (after 1 January 2027)

# Tracker S10 (open rows only)

> Part of `../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../TRACKER_ARCHIVE.md`. Stage design note: `../stages/`.

## S10. Real terminology across the whole ecosystem
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S10.01** (on hold, owner plan needed) [All] Inventory every place each repo uses demo or draft codes, and how each could load real SNOMED CT, LOINC and RxNorm files (the Cohort app already can add SNOMED files). Propose one shared way. Also check the Cohort `htn` module, which has only one SNOMED code beside six ICD-10 codes (S7.01 report). Done when: the list and proposal are agreed by the owner
- [!] **S10.02** (on hold, owner plan needed) [All] Load real terminology files from the owner's own licensed copies in every app (EMR, VCF, VCC, Case, Cohort, Market), easily, with the release and version shown. Licensed files are never committed. Split before building. Done when: each app loads a release and shows its version
- [!] **S10.03** (on hold, owner plan needed) [All] Real terminology takes over: once loaded, demo and draft codes are not used; a missing code is reported, never filled from the demo set. Split before building. Done when: end-to-end test: with a release loaded no app reads a demo code


## Stage S11 (whole stage file)
**Why parked:** user guide: write it when the build is stable, after S20

# Tracker S11 (open rows only)

> Part of `../TRACKER.md`. Statuses: `[ ]` to do, `[~]` built not tested, `[x]` done, `[!]` blocked. Finished rows live in `../TRACKER_ARCHIVE.md`. Stage design note: `../stages/`.

## S11. User guide
> **ON HOLD (owner 2026-12-11): to be planned and done later. Do not start, split, edit or re-plan until the owner gives the plan.**
- [!] **S11.01** (on hold, owner plan needed) [All] User guide: first, everything critically important (prototype, synthetic data only, not for clinical use, draft and unreviewed content, licences, security, known limits); then how to set up the whole stack, load real terminology, and use each app. Split before building. Done when: the owner follows it on a clean machine and it works

**Order:** S9, S10 and S11 are ON HOLD until the owner gives the plan for each. `do next` and `do next small` skip them, and nothing in them is touched until then.

