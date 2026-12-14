# Tracker (small index; read this first)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

**NEXT: W10 / S19.04 (stock HAPI test server loaded with synthetic patients; check first whether it can run in Claude's sandbox, if not run it in CI only). W43 / S19.09 done (all of a to f: a backend client and an app launched from a chart each get a token and read only within their scopes and role; an app reads only the patient the person chose or the chart had open; a backend client and a standalone app each get a token and read within their scopes and role; an app reads only the patient the person chose or the chart had open; design and what is not claimed in `docs/SMART_DESIGN.md`). W09 / S19.03 a to c done, d built but not run (needs the validator on a machine that can reach packages.fhir.org, G8). W156 done (`docs/INTEROP_DESIGN.md`). T11 done: M10 W73 to W77 and S28.01 to S28.03 all `[x]`. Install is in regular mode unless `EMR_MARKET_MODE=demo`. Real signing waits for the owner's key (G5). Open points and the governance plan (G1, 0 = unclear): `LAST_OPEN_TASKS.md`.**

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
| 2026-12-14 | W43 | S19.09f `[x]`, so S19.09 `[x]`: test app `scripts/smart-test-app.js` (`npm run smart:test-app`; client file `smart-clients/test-app.json` shipped switched off) launches from a chart, takes the patient from the launch, reads two things inside its scopes (200) and two outside (403); a backend client reads inside and is refused outside; discovery now says `launch-ehr`; the browser check (`test/browser/smart-launch.check.py`, 16 checks at 1280 and 390 px, real Chromium, real server and test app) found two faults that no HTTP test shows: Chromium sends `Origin: null` on a form post under `no-referrer` (now accepted only with `Sec-Fetch-Site: same-origin`) and the page policy `form-action 'self'` aborted the redirect to the app (the consent page now also names the app's registered return origin); the consent text no longer says "Search undefined records" for `launch`; 4 + 1 new tests, four planted faults caught; EMR 579 pass / 0 fail / 30 skipped (clones not set) on PostgreSQL 16 |
| 2026-12-14 | W43 | S19.09e `[x]`: EHR launch: "Open app" on an opened chart (`public/open-app.js`; list `GET /api/fhir/auth/launch-apps`, make `POST /api/fhir/auth/launch`, session and same origin and JSON only) makes a one-time launch id (5 minutes, SHA-256 stored, bound to person, app and patient) and opens the app's `launch_uri` with `iss` and `launch`; `authorize` with scope `launch` and that id shows the patient the chart had open (no picker, a patient sent by the browser is ignored), is refused for another person, another app, a used, expired or made-up id, uses the launch up at the decision (atomic; Deny also uses it up); `launch` with `launch/patient` refused; new migration 0013 (`smart_launch`, reason `bad-launch`); 7 new tests, four planted faults caught (two only after a second test was added for the decision step); EMR 574 pass / 0 fail / 30 skipped (clones not set) on PostgreSQL 16 |
| 2026-12-14 | W43 | S19.09d `[x]`: standalone app launch: `GET /api/fhir/auth/authorize` (client and redirect checked first, PKCE S256, `state`, `aud`, scopes), EMR sign-in then consent page with patient picker (no script, same-origin posts only, never skipped), 60 second single-use code, token 15 minutes bound to the person and one patient; a patient/ token reads only that patient, user/ tokens never more than the person's role and the app's ceiling; a reused code takes back its token; EHR launch, openid, fhirUser and refresh refused in words; 16 new tests, four planted faults caught; EMR 567 pass / 0 fail / 30 skipped (clones not set) on PostgreSQL 16 |
| 2026-12-14 | W43 | S19.09c `[x]`: backend client gets a 5 minute opaque token (`POST /api/fhir/auth/token`, private_key_jwt RS384 or ES384, `jti` replay refused, scopes inside the client file, read only); bearer works on `/api/fhir` only; scope and role both apply (`scope-not-granted` and `role-not-permitted` audited with `client:<id>`); discovery and CapabilityStatement say SMART; 3 owner points of the design note accepted as proposed (D-19g); 4 + 16 new tests, planted faults caught; EMR 551 pass / 0 fail / 30 skipped (clones not set) on PostgreSQL 16 |
| 2026-12-14 | W166 | S34.08d4 `[x]`, so S34.08 `[x]` (Cohort `24fb77d`, Marketplace `2ea3f2c`): `ckd` split into body and rule pack, `dm2-htn` to schema 2 with no pack; Marketplace imports again; tests pass in both repos; tracker only here |
| 2026-12-14 | W166 | S34.08d3 `[x]` (Cohort `4bef3a8`, Marketplace `ef957c6`): `dm2` and `htn` split into body and rule pack; tests pass in both repos; tracker only here |
| 2026-12-14 | W166 | S34.08d2 `[x]` (Cohort `794ba7c`): tests and checks read a built-in as the joined profile (`readBuiltin`); no file split yet; tracker only here |
| 2026-12-14 | W166 | S34.08d split into d1 to d4; S34.08d1 `[x]` (Cohort `9d0aa23`): seeding reads the pack; no file split yet; tracker only here |
| 2026-12-14 | W166 | S34.08b `[x]` (Marketplace `451d5bf`): the rule pack is carried as a second file, role `disease-rules`; importer and rules-pack builder read it; tracker only here |
| 2026-12-14 | W166 | S34.08 split; S34.08a done in Cohort (`f0a1b70`): version 2 body + rule pack loads to the same profile; npm test and test:market pass; no module split yet; the three mapping questions taken as proposed |
| 2026-12-14 | W165 | `[x]` S34.07: Cohort profile to v2 mapping note (`baa2a96`), docs only |
| 2026-12-14 | W101 | `[x]` S28.03: VCF validates and exports a v2 package (`92c11ee`); 41/41 VCF modules pass |
| 2026-12-14 | W100 | `[x]` S28.02: the EMR declares no runtime capabilities yet and refuses, in words, a package that needs one |
| 2026-12-14 | W99 | `[x]` S28.01: undefined capability or app fails both Marketplace checkers (`f7dbee7`) |
| 2026-12-14 | W77 | `[x]` S25.06b: sync refuses a tampered source and keeps the earlier snapshot |
| 2026-12-14 | W77 | S25.06 split; S25.06a done: install policy, regular by default (drafts and unsigned content need `EMR_MARKET_MODE=demo`) |
| 2026-12-14 | W76 | `[x]` S25.05c: EMR sync flags unsigned, tampered or untrusted sources in words; EMR 533 tests on PostgreSQL 16 with TZ=UTC: 504 pass, 0 fail, 29 skipped; one older feed test fails in the Asia/Kathmandu timezone (see `tracker/LATER.md`) |
| 2026-12-14 | W76 | S25.05b done in the Marketplace (`c5e6225`): market check verifies the release signature, `require` on release tags; 339 pass, 0 fail, 4 skipped (with CCIS); live content has no signature yet, so a release tag fails until the owner signs (G5) |
| 2026-12-14 | W76 | S25.05 split; S25.05a done in the Marketplace (`b1df1e1`): `release.json` sign and check, 5 new tests, 311 pass, 0 fail, 31 skipped (need CCIS or EMR checkout); nothing signed yet; repo links added to the tracker |
| 2026-12-14 | W75 | S25.04b / D-26n: governance policy file in the Marketplace (`14a9e93`), default 0 = unclear; an ai-draft stays draft until governance is planned; `program/LAST_OPEN_TASKS.md` created with G1 (governance plan) and G2 to G7; 306 Marketplace tests pass |
| 2026-12-14 | W74 | owner chose publisher-aware: engine evaluates per publisher (results carry `publisher`; broken content of one publisher is left out in words), `pick` helper, routes accept optional `publisher` and answer 409 AMBIGUOUS for a same-id clash; 6 new engine tests, 11/11 with the VCF parity test; no-publisher content gives the same answer as before; EMR suite 13 DB tests fail before and after (no PostgreSQL) |
| 2026-12-14 | W75 | S25.04 done in the Marketplace (2bf8bdd): review-record rule (named reviewer with role, date not in the future, scope; draft carries none; ai-draft refused above draft; passing technicalCheck never makes reviewed); 301 tests pass; live content all draft and passes |
| 2026-12-14 | W74 | S25.03 built: Marketplace fb8145b (install-list checker per publisher) and EMR (key with optional publisher, sameId per publisher, stored path publishers/<id>/..., pack parts by publisher); 5 new EMR tests pass; EMR suite 225 pass, the same 13 DB-dependent tests fail before and after (no PostgreSQL here); engine still finds content by type and id (open) |
| 2026-12-14 | W73 | VCC row done: encyclopedia reader skips clinical-rule, agentic-workflow, hybrid (was `unknown-type`, refusing the whole encyclopedia); 38 selftests pass with Marketplace `bef9a80` and with a v2 copy holding a real clinical-rule item; the Marketplace builder indexes it too (publisher, origin carried) |
| 2026-12-14 | W73 | S25.02 built in the Marketplace repo (`bef9a80`): one additive schema, format strings and live lists unchanged, 298 tests pass; found: terminology records already use `publisher` for the code-system owner (not read as package publisher); VCF, Case, Cohort readers not yet run against v2 |
| 2026-12-14 | W95, W72 | owner answers Q1 to Q9 recorded (yes), publisher named Vibe Rounds (`vibe-rounds`); Q10 / D-26k still open; docs and tracker only, no code |
| 2026-12-14 | W95, W72, W73 | design note only: `docs/PACKAGE_V2_DESIGN.md` (evidence from real readers, proposal P1 to P7, owner questions Q1 to Q10); no code changed; W95 and W72 stay `[ ]` until answered |
| 2026-12-14 | T01, W05, W07 | `[x]` test stop M1: EMR 522 pass 0 fail 0 skipped on PostgreSQL 16 with all clones; Marketplace 321 pass (CI green); VCC 38 selftests; new `test/browser/market-tab.check.py` 25 ok at 1280 and 390 px; Marketplace tab and sync ticked; W04 stays `[~]` (S0.12b open) |
| 2026-12-14 | S0.14, W98 | `[x]` already fixed in VCC `0248061`; re-checked: 38 VCC selftests, 0 failed with a real Marketplace clone (`06ead6c`); no code change |
