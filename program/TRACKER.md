# Tracker (small index; read this first)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

**NEXT: W157 / S27.02 (registry v0: one version-controlled source config per FHIR source, for our EMR and HAPI; schema checked; a malformed config refused). W10 / S19.04 is built but not run: it waits for its first green CI job `hapi` (Claude's sandbox cannot run HAPI), and W11, W12, W14 need that running server, so they wait too. W43 / S19.09 done (all of a to f: a backend client and an app launched from a chart each get a token and read only within their scopes and role; an app reads only the patient the person chose or the chart had open; a backend client and a standalone app each get a token and read within their scopes and role; an app reads only the patient the person chose or the chart had open; design and what is not claimed in `docs/SMART_DESIGN.md`). W09 / S19.03 a to c done, d built but not run (needs the validator on a machine that can reach packages.fhir.org, G8). W156 done (`docs/INTEROP_DESIGN.md`). T11 done: M10 W73 to W77 and S28.01 to S28.03 all `[x]`. Install is in regular mode unless `EMR_MARKET_MODE=demo`. Real signing waits for the owner's key (G5). Open points and the governance plan (G1, 0 = unclear): `LAST_OPEN_TASKS.md`.**

**Last open tasks (governance plan G1, default 0 = unclear, and other open points): `LAST_OPEN_TASKS.md`.**

## Repo links
| Repo | Link | State |
|---|---|---|
| 2026-12-14 | W43 | S19.09 split a to f; a design note (`docs/SMART_DESIGN.md`) and b pure modules done (`src/smart/scopes.js`, `clients.js`, `discovery.js`; 7 tests); no route or endpoint yet, c builds them; three owner points, none blocking |
| 2026-12-14 | W09 | S19.03c done: search per type (`patient`, `_id`, `code`, `_count`, `_offset`; searchset Bundle; unknown parameters refused in words; CapabilityStatement lists search); S19.03d built not run: validator test written, sandbox cannot fetch the R4 core package; EMR 553 pass on PostgreSQL 16 |
| 2026-12-14 | W09 | S19.03 split a to d; a and b done: `GET /api/fhir/metadata` and `GET /api/fhir/:Type/:id` (six D-19b types; permission and audit through the store; OperationOutcome; 410 entered in error); base `/api/fhir`; 5 new tests, EMR 548 pass on PostgreSQL 16; c search and d validator open |
| 2026-12-14 | W156 | S27.01 done: `docs/INTEROP_DESIGN.md` (four parts, what exists vs not built, D-26f and D-26g confirmed, what is not claimed); docs only; two owner points, none blocking |
| 2026-12-14 | T11 | test stop done: EMR 543 pass / 0 fail / 0 skipped on PostgreSQL 16 (TZ=UTC, VCF, VCC, Case, Cohort, Market clones set); Marketplace 321 pass; Cohort, VCF, VCC, Case `npm test` exit 0; no fixes needed; W73, W74, W75, S25.02, S25.03 ticked; W171 and W172 stay unblocked; tracker only |
| 2026-12-14 | W171, W172 | S34.13 and S34.14 unblocked by the owner (`[!]` to `[ ]`); built when their turn comes; their conditions stay in the rows (licensed `Loinc.csv` never committed, labels unreviewed until a named clinician reviews them, verify \`$translate\` first); tracker only |
| 2026-12-14 | W168 | S34.10 `[x]` (Cohort `6785f9e`): a disease-profile package imports into `disease-modules/` after the loader's checks; an unreviewed non-demo package is refused; tests pass; tracker only here |
| 2026-12-14 | W167 | S34.09 `[x]` (Cohort `5657fc5`): a profile exports as a package in format v2 (manifest, checksums, `dataEgress`, drafts only); the Marketplace's checkers accept the files; also fixed the installed `dm2-htn` read after d4; tracker only here |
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
| M2 | Connect any FHIR EMR | 0 / 11 | [plan/M2.md](plan/M2.md) |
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

One tracker for all work (owner 2026-12-14): the open rows of the Case and Cohort apps are rows W159 to W172 in M4, M7, M9, M10 and M11 (stage S34, `tracker/S34.md`), each with its original Case or Cohort id.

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
| 2026-12-14 | W10 | S19.04 `[~]` built, not run: `scripts/hapi.js` (`npm run hapi`: start the stock HAPI image with Docker, load the four fixtures of `contracts/fixtures` as PUT transactions and the real Synthea transaction Bundle, read every patient back; `npm run hapi:down`), CI job `hapi`, 5 offline tests against a mock FHIR server (nothing loaded, observations lost, Synthea missing, a refused or half applied transaction are each said in words); Claude's sandbox cannot run HAPI (no Docker, no Docker Hub, no Maven Central), so the done-when is checked by the first green `hapi` job; EMR 584 pass / 0 fail / 30 skipped (clones not set) |
