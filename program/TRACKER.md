# Tracker (small index; read this first)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

**NEXT: S20.05 [VCF, EMR] (one recommender, VCF; size it and split it first, build only the first sub-row; W14 / S19.08 and S20.04 are done: CI `03acd57` green, tier 2 and tier 3 pass on real HAPI (first real run found that HAPI caches repeated searches, so the tier 3 resend search sends `Cache-Control: no-cache`) and for our EMR with a real VCF; W158 / S27.03d waited for the first CI run of job `hapi`: check it now). S20.04 d1 to d4 all built: tier 2 passes for VCF `a9c8b3d` against our EMR (`test/tier2-emr-db.test.js`), `QuestionnaireResponse` read and search served beyond D-19b; W14 / S19.08c built. S20.04 split a to d; a done: VCF `a5f314a`; c built: VCF `a9c8b3d`, `$extract` returns a transaction Bundle and writes it to a listed FHIR server only when `fhirServer` is given, selftests pass, not run against HAPI, full `npm test` not run; b built: VCF `3a073ab`, `$populate` reads the patient from a listed FHIR server, EMR `scripts/vcf-hapi.js` checks it in CI job `hapi`, not run yet). It unblocks W14 / S19.08c. W173 / S34.15 a to e all built (Cohort `3960f5c` to `1aed4e8`, ABDM option in the generator and importer, not NRCES-validated, not certified). W16 / S20.04b done (b1 Marketplace `8f2bc91`, b2 VCC `38cc396`, b3 VCF `87bc8c2`, b4 EMR `vendor/vcf/` pinned to `87bc8c2`). M2 is otherwise waiting: W14 / S19.08c waits for S20.04, S19.08d for a FHIR write in our EMR; W13 / S19.07 waits for the owner's condition (D-19h); T02 test stop runs on `run tests`. W158 / S27.03d built, waits for the first CI run of job `hapi`. W12 and W14 a, b done (CI green). W13 / S19.07: owner chose to keep the `fhir_*` feed for now (D-19h), waits for Case and Cohort suites on FHIR ingest only. W12 / S19.06b built, not run in CI (job `hapi`; VCF gives a HAPI fever patient the same card as with prefetch). S19.06a done (VCF). W11 / S19.05 done (both connectors, our EMR and HAPI, in CI). W10 / S19.04 done. Also open: S27.03d, W13, W14. W158 / S27.03a to c done. W157 / S27.02 done (`registry/`; `verified: false` until checked against running servers). W43 / S19.09 done. W09 / S19.03 a to c done, d built but not run (needs the validator on a machine that can reach packages.fhir.org, G8). T11 done. Install is in regular mode unless `EMR_MARKET_MODE=demo`. Real signing waits for the owner's key (G5). Open points and the governance plan (G1, 0 = unclear): `LAST_OPEN_TASKS.md`.**

**Last open tasks (governance plan G1, default 0 = unclear, and other open points): `LAST_OPEN_TASKS.md`.**

## Repo links
| Repo | Link | State |
|---|---|---|
| 2026-12-15 | W14 | First real HAPI run (CI job `hapi`): tier 2 passed (`516cadd`); tier 3 failed once (`8103e8e`): the resend search found 0 copies, HAPI answers a repeated search from a cache, so the search sends `Cache-Control: no-cache` (`03acd57`); CI `test` and `hapi` green; S19.08c, d1 to d3, d, S19.08, S20.04b, c, d and S20.04 done, W14 done; `vcf-hapi.js` also writes each problem as a GitHub annotation; NEXT S20.05 (size first) |
| 2026-12-15 | W14 | S19.08d3 `[~]`, so S19.08d1 to d3 all built: `scripts/vcf-hapi.js` runs tier 3 (tier 2 first) against HAPI in CI job `hapi`; `test/vcf-hapi-tier2.test.js` 5 tests with a real VCF and an in-memory server, 29 related tests pass; not run on real HAPI, so S19.08d, S19.08 and W14 stay open; NEXT run CI job `hapi` |
| 2026-12-15 | W14 | S19.08d2 `[~]`: our EMR passes tier 3 (`test/tier3-emr-db.test.js`: PostgreSQL 16, real VCF `a9c8b3d`, SMART token; transaction stated, write, read back, resend, all or none; no token fails and writes nothing); no EMR fix needed; 25 tier tests pass; HAPI and full `npm test` not run; NEXT S19.08d3 |
| 2026-12-15 | W14 | S19.08d split d1 to d3; d1 `[~]`: `src/interop/tier3.js` (tier 2, `transaction` stated, write, read back, resend, all or none), `--tier 3`, docs, `test/tier3.test.js` 11 of 11 + tier1/tier2 tests 21 of 21; D-19i accepted (owner: accept recommended answers), D-19j recorded; not run on a real server; NEXT S19.08d2 |
| 2026-12-15 | W19 | S20.04d4c2 and c3 `[~]`, so S20.04d4c, d4, d all built, S19.08c `[~]`: our EMR serves `QuestionnaireResponse` read and search (`SERVED_TYPES`, scope `system/QuestionnaireResponse.rs`, capability, registry; tier 1 list unchanged, D-19i proposed); `test/fhir-questionnaire-response-db.test.js` 3 of 3; `test/tier2-emr-db.test.js` passes with a real VCF `a9c8b3d`; 126 related tests pass; real HAPI and full `npm test` not run; NEXT S19.08d |
| 2026-12-15 | W19 | S20.04d4c split into c1 to c3 (size M). c1 `[~]`: `test/tier2-emr-db.test.js` runs tier 2 for real (our EMR on PostgreSQL 16 with a SMART token, real VCF `a9c8b3d`); tier 1 passes, `$populate` fails: VCF reads `QuestionnaireResponse?patient=` and our EMR answers 404; test is `todo` until c2; 14 of 14 related tests pass plus 1 todo; full `npm test` not run; NEXT S20.04d4c2 |
| 2026-12-15 | W19 | S20.04d4b `[~]`: `scripts/vcf-hapi.js` runs `checkTier2` against HAPI (writes one Observation, read back, resend); tier 2 marks the populated form `completed` first (VCF never extracts an in-progress form, found with the real VCF); `asOf` option; `test/vcf-hapi-tier2.test.js` + `tier2.test.js` + `vcf-hapi.test.js` + `tier1.test.js` 18 of 18 pass with real VCF and an in-memory server; real HAPI not run; NEXT S20.04d4c |
| 2026-12-15 | W19 | S20.04d4 split a to c (check, HAPI step, real run are three jobs); d4a `[~]`: `src/interop/tier2.js` (tier 1, VCF `$populate` and `$extract` that writes, read back, resend), `--tier 2 --vcf` in `scripts/tier-check.js`, tier 2 section in `docs/FHIR_TIERS.md`; `test/tier2.test.js` 5 of 5 and tier 1 tests pass on mock servers; not run against a real VCF; NEXT S20.04d4b |
| 2026-12-15 | W19 | S20.04d3c `[~]`, so S20.04d3 all built: CapabilityStatement text names the one write (`transaction`, scope `system/Observation.c` when SMART is on); `update` deliberately not claimed (no stand-alone PUT); `test/fhir-capability.test.js` 3 of 3, FHIR and SMART tests pass; NEXT S20.04d4 |
| 2026-12-15 | W19 | S20.04d3b `[~]`: scope `system/Observation.c` (alone, system context, Observation only, no wildcard) lets a backend token send the `$extract` transaction; `guard.authorize` grants create only by a system scope; the route checks scope, role and ceiling once, then runs as the client's role (it must read the Encounter and create the Provenance); a write-only token cannot read; `test/smart-extract-write-db.test.js` 4 of 4, 82 SMART/FHIR tests pass, full `npm test` not run; NEXT S20.04d3c |
| 2026-12-15 | W19 | S20.04d3 split a to c (route, SMART write scope and statement text are three jobs); d3a `[~]`: `POST /api/fhir` takes VCF's `$extract` transaction Bundle (d1 check, d2 per entry, one `createAll`), signed-in doctor or nurse, the patient's one active encounter (0 or several: 409), `transaction-response`; `application/fhir+json` allowed on that path in `app.js`; `transaction` in the CapabilityStatement; `test/fhir-transaction-db.test.js` 5 of 5 + capability, FHIR read, auth tests pass on PostgreSQL 16, full `npm test` not run; NEXT S20.04d3b |
| 2026-12-15 | W19 | S20.04d2 `[~]`: `src/context/extract-writer.js` writes one VCF Observation under its own id (same checks as the element writer, resend = no second record, other content = 409); PostgreSQL 16 tests 4 of 4 + writer 3 of 3 pass; Cohort `abdm-import.test.js` fixed and run 2 of 2; NEXT S20.04d3 |
| 2026-12-15 | W19 | S20.04d split d1 to d4 (no FHIR write in our EMR yet); d1 `[~]`: `src/fhir/extract-transaction.js` + real VCF fixture, 4 tests pass (no database); NEXT S20.04d2 |
| 2026-12-15 | W173 | S34.16a `[~]` (owner asked): Cohort `882b4b3`, Data format selector (Default / ABDM) replaces the ABDM checkbox and second patient count; S34.16b to d planned so disease modules work in both formats; NEXT stays S20.04d |
| EMR (this tracker) | [Vibe-Rounds---EMR](https://github.com/avi33tbtt/Vibe-Rounds---EMR) | Active: system of record, programme hub |
| Marketplace | [Vibe-Rounds---Marketplace](https://github.com/avi33tbtt/Vibe-Rounds---Marketplace) | Active: shared content |
| VCF | [VibeRounds-Context-Forms---VCF](https://github.com/avi33tbtt/VibeRounds-Context-Forms---VCF) | Active: context forms, recommender |
| VCC (Connectome) | [VibeRounds-Clinical-Connectome-VCC-FHIR](https://github.com/avi33tbtt/VibeRounds-Clinical-Connectome-VCC-FHIR) | Active: knowledge and signals |
| Case | [VibeRounds-Case-Based-Clinical-Analytics-App](https://github.com/avi33tbtt/VibeRounds-Case-Based-Clinical-Analytics-App) | Active: case analytics |
| Cohort | [VibeRounds-Clinical-Analytics-App](https://github.com/avi33tbtt/VibeRounds-Clinical-Analytics-App) | Active: cohort analytics |
| CIP | [Vibe-Rounds-Contextual-Interaction-Platform](https://github.com/avi33tbtt/Vibe-Rounds-Contextual-Interaction-Platform) | Scaffold (S29) |
| PHR | [Vibe-Rounds---PHR](https://github.com/avi33tbtt/Vibe-Rounds---PHR) | Not built yet (S30) |
| CCIS | [Vibe-Rounds---CCIS](https://github.com/avi33tbtt/Vibe-Rounds---CCIS) | Legacy, read only (CI still uses it) |
| Studio (old) | [Vibe-Rounds---Clinical-Intelligence-Studio](https://github.com/avi33tbtt/Vibe-Rounds---Clinical-Intelligence-Studio) | Legacy, read only |
| EMR Enhancer (old) | [Vibe-Rounds---EMR-Enhancer-App](https://github.com/avi33tbtt/Vibe-Rounds---EMR-Enhancer-App) | Legacy, read only |

CIO has no repo yet (created when its wave starts, D-N5).

## How to read (keeps context small)
1. This file.
2. Only the one `plan/Mx.md` named under NEXT.
3. Only the file in that row's "Open only" column, and in it only that row.
4. Only the repo files the row needs.

`do next` = the first `[ ]` row of that plan file. When it finishes: mark it there and in its stage file, update **NEXT** and the counts here, add one log line (keep 3). If the plan file has no `[ ]` row left, NEXT moves to the next milestone.

**Tests:** only at the `T` rows (test stops) in the plan files.

Status: `[ ]` to do, `[~]` built but not checked, `[x]` done and checked, `[!]` blocked (say why).

## Milestones (work order is `ORDER.md`; this table is in that order)
| M | What | Done | File |
|---|---|---|---|
| M0 | Reconcile: repo map, contracts, order | 6 / 10 | [plan/M0.md](plan/M0.md) |
| M1 | Trusted base and Marketplace tab | 9 / 11 | [plan/M1.md](plan/M1.md) |
| M10 | Package format v2 and trust core | 9 / 13 | [plan/M10.md](plan/M10.md) |
| M2 | Connect any FHIR EMR | 6 / 12 | [plan/M2.md](plan/M2.md) |
| M3 | Standard shapes: SDC, CDS Hooks, one recommender | 0 / 8 | [plan/M3.md](plan/M3.md) |
| M11 | Interoperability v0 and Demo 1 (one package, two FHIR systems) | 0 / 16 | [plan/M11.md](plan/M11.md) |
| M12 | Signals and deterministic rules (Scenario A) | 0 / 6 | [plan/M12.md](plan/M12.md) |
| M4 | FHIR Studio: elements, forms, pathways, rules | 0 / 16 | [plan/M4.md](plan/M4.md) |
| M5 | Studio analytics | 0 / 11 | [plan/M5.md](plan/M5.md) |
| M7 | Content review, Connectome and owner checks | 1 / 8 | [plan/M7.md](plan/M7.md) |
| M9 | Product: trust UI, companions, standard library | 0 / 19 | [plan/M9.md](plan/M9.md) |
| M13 | EMR inbox and CIP minimum viable | 0 / 10 | [plan/M13.md](plan/M13.md) |
| M14 | PHR minimum viable | 0 / 6 | [plan/M14.md](plan/M14.md) |
| M15 | App-to-app flows (Scenario B, sleep example) | 0 / 13 | [plan/M15.md](plan/M15.md) |
| M6 | Profile import and EMR features | 0 / 12 | [plan/M6.md](plan/M6.md) |
| M16 | CIO, read only | 0 / 7 | [plan/M16.md](plan/M16.md) |
| M17 | Agentic and hybrid, cross-app validation | 0 / 8 | [plan/M17.md](plan/M17.md) |
| M8 | Release | 0 / 5 | [plan/M8.md](plan/M8.md) |

One tracker for all work (owner 2026-12-14): the open rows of the Case and Cohort apps are rows W159 to W173 in M2, M4, M7, M9, M10 and M11 (stage S34, `tracker/S34.md`), each with its original Case or Cohort id.

Map of the whole plan: `FHIR_STACK_PLAN.md`. Stage counts and parked items: `plan/STAGES.md`. Found issues: `tracker/LATER.md`.

## Direction (owner 2026-12-14, E-12)
Connect any FHIR EMR. Each repo keeps its own storage (the EMR already stores FHIR R4 resources; earlier "openEHR-like" wording was wrong, see the assessment). VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source through standards (FHIR R4, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART). **One recommender: VCF.** Our EMR already stores FHIR R4 resources (versioned, in PostgreSQL) and is one FHIR source, a client of VCF, and the reference for other EMRs; its core stands on its own. A stock HAPI server is the proof. Automatic adaptation to an uploaded profile is out of scope; a validation report is in (S21.02). Note: `stages/S19-S21-fhir-native.md`. Audit: `AUDIT_2026-12-14.md`.

## Product direction (owner 2026-12-14, E-13)
The work is now productization, not only integration. The Marketplace is open: anyone (person, lab, hospital, government) publishes; each EMR admin chooses what to trust. AI fills the Marketplace with drafts, clinicians review, and the reviewed set becomes the Vibe Rounds standard library, with other publishers beside it. Items can be linked (pathway, its Case analytics, its Cohort analytics) so using a pathway offers its analytics. The Connectome shows content from one, several or all publishers. Plan: `plan/M9.md`, note `stages/S25-product-library.md`.

## Ecosystem direction (owner go-ahead 2026-12-14, E-14)
Eight repos plus a CIO, three flows kept apart (intelligence, execution, app to app), one package contract (Marketplace format v2) for rules, agentic and hybrid packages, an interoperability layer (registry, adapters, conformance engine, mapping engine), and PHR and CIP built to a minimum viable foundation before any "integrated" claim. Milestones M0 and M10 to M17, stages S26 to S33. Order: `ORDER.md`. Reasoning and audit: `ECOSYSTEM_PLAN.md`. Contracts: `CONTRACTS.md`. Decisions D-26a to m: `stages/S26-S33-ecosystem.md`. Open: D-26h (PHR stack), D-26k (clinical reviewer names).

## Recent log (full log in TRACKER_ARCHIVE.md)
| Date | Row | Result |
|---|---|---|
| 2026-12-15 | W173 | S34.15f `[~]` (owner asked): Cohort `7cce582`, Generate button has the ABDM option; ABDM documents import as batch `<batch>_abdm`; import tests pass; NEXT stays S20.04c |
| 2026-12-15 | W19 | S20.04b `[~]`: VCF `3a073ab`, `$populate` reads the patient from a listed FHIR server; EMR `scripts/vcf-hapi.js` step for CI job `hapi` (not run); VCF `npm test` 43 of 43; NEXT S20.04c |
| 2026-12-15 | W173 | S34.15e `[~]`, so S34.15 all built: Cohort `1aed4e8`, importer takes ABDM bundles (ids unique per document, Prescription medicine code), database test passes with PostgreSQL 16; README, KNOWN-LIMITS; NEXT S20.04b [VCF] |
