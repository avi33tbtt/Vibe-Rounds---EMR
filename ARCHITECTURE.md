# EMR architecture (read this instead of the repo)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** For the whole stack see `program/STACK_ARCHITECTURE.md`.
> Rule for sessions: read this file, then open **only** the files the task row names (use the file map and "Where to look"). Never read whole folders, `test/` as a whole, or `PLAN.md` beyond the section a row cites (`grep -n '^## ' PLAN.md`).

## What it is
FHIR R4 EMR, Node >= 22, Express 5, PostgreSQL (`pg`). System of record. Records coded data (SNOMED CT; LOINC for labs/vitals; RxNorm for drugs), asks VCF for forms, does not call VCC (owner 2026-12-10), and projects a de-identified copy to the analytics apps. If VCF/VCC/analytics are down, the EMR still records.

## Layers (top to bottom)
| Layer | Folder | Job |
|---|---|---|
| Browser screens | `public/` | One JS file per screen (`patients.js`, `vitals.js` ...), `app.js` shell, `index.html`, `app.css`. The browser never calls VCF/VCC |
| HTTP routes | `src/server/` | `app.js` = express app, sign in, `/api` gate; one file per clinical area (routes `/api/patients/:id/<area>`), `host.js` wires them, `clock.js` adds the clinic UTC offset to browser times (`EMR_UTC_OFFSET`, default `+05:45`) |
| Auth | `src/auth/` | `accounts.js`, `guard.js`, `permissions.js` (role -> resource), `password.js` |
| Store | `src/store/` | `resources.js` append-only FHIR writes, `validate.js` (shape, dateTime must have offset), `coding*.js` coding rules and review, `formulary.js` |
| Terminology | `src/terminology/` | Loaders and lookup for LOINC, RxNorm, SNOMED (RF2); demo subset in `terminology/demo-subset.json` |
| VCF client | `src/vcf/` | `bundle.js` builds one patient's Bundle (permission-checked first), `client.js` loopback calls to VCF `/suggest /prefill /extract` |
| Feed | `src/feed/` | `project.js` + `deidentify.js` + `schema.js` + `grants.js` + `rebuild.js`: `emr.outbox` -> `public.fhir_*_emr` |
| DB | `migrations/`, `src/db/migrate.js` | Numbered SQL, applied in order, a changed applied file is refused |
| Vendored | `vendor/` | Copied from Case app with commit + checksum in `vendor-pin.json` (`case-schema.js`, `case-map.js`, `ui-tokens.css`); `vendor/vcf/` = VCF's context resolver, relation converter and matcher, whole files, pinned in `vendor/vcf/pin.json` |
| Contracts | `contracts/` | `coding-rules.json`, `integration.md`, four synthetic patient fixture Bundles |

## Data model (schema `emr`, private)
`emr.resource` (append-only, PK type,id,version), `emr.current` (latest version), `emr.users/sessions/audit_log`, `emr.outbox`, `terminology.concept`, `emr.formulary`, `emr.coding_review`. `emr.form_capture` (which form a stored QuestionnaireResponse came from). No hard delete: mistakes become `entered-in-error`.
Feed: `public.fhir_{patient,encounter,observation,diagnosis,procedure,immunization,medication,allergy,organization}_emr`, batch suffix `emr`, rebuilt with `npm run feed:rebuild`.

## Main flows
1. **Record**: screen -> `/api/patients/:id/<area>` -> permission + validate -> `emr.resource` + audit + outbox.
2. **Feed**: outbox -> `src/feed/project.js` (pseudonym id, allow-listed fields only, birth year only) -> `fhir_*_emr`.
3. **Suggest / prefill / extract**: `src/server/vcf.js` -> `src/vcf/bundle.js` -> `src/vcf/client.js` -> VCF; VCF's answer returned unchanged; outage = HTTP 200 `{status:'unavailable'}`. Nothing is stored by these three routes, nor by `GET .../questionnaire` (the form's items; no patient data sent). `POST /api/patients/:id/forms/save` (doctor only) re-runs extract and writes the response, kept Observations, Provenance and `form_capture` in one transaction.
4. **Coding queue**: `src/server/coding-queue.js` + `src/store/coding-review.js`; doctor decides, then applies (`POST /api/coding/queue/apply`).

## Where to look (task -> files)
| Task about | Open |
|---|---|
| a clinical area (vitals, allergies, meds, notes, problems, complaints, procedures, immunizations, lab orders/results, encounters) | `src/server/<area>.js`, `public/<area>.js`, `test/server-<area>-db.test.js`, `test/browser/<area>.check.py` |
| VCF forms (S5.06, S5.07) | `src/server/vcf.js`, `src/vcf/*.js`, `test/vcf-*.test.js`, `test/helpers/*`, `docs/REVIEW_S5_02.md` |
| coding queue / formulary (S4.07) | `src/server/coding-queue.js`, `src/server/formulary.js`, `src/store/coding*.js`, `public/needs-coding.js`, `public/coding.js`, `docs/DECISIONS_S4_07b.md` |
| feed / analytics (S3) | `src/feed/*`, `test/feed-*.test.js`, `PLAN.md` section 4.2, 5 |
| DB change | `migrations/` (add the next number), `src/db/migrate.js` |
| auth / permissions | `src/auth/*` (sign-in limit: `throttle.js`), `test/auth-db.test.js`, `test/server-auth-db.test.js`, `test/login-throttle.test.js` |
| time / offsets | `src/server/clock.js`, `src/store/validate.js` |
| FHIR export of a whole chart (S8.12a, doctor only, `chart.export`) | `src/server/fhir-export.js`, `test/fhir-export-db.test.js` |
| FHIR read layer and CapabilityStatement (S19.03a to d; read and search of six types, session, permission, audit) | `src/fhir/capability.js`, `src/fhir/search.js`, `src/server/fhir.js`, `test/fhir-capability.test.js`, `test/server-fhir-db.test.js`, `test/fhir-validator-db.test.js` |
| Connector comparison, our EMR and HAPI (S19.05; CI job `hapi`) | `scripts/compare-sources.js`, `test/compare-sources.test.js` |
| VCF reads a HAPI fever patient, same cards as with prefetch (S19.06b; CI job `hapi`) | `scripts/vcf-hapi.js`, `test/vcf-hapi.test.js` |
| Capability tier check (S19.08a; tier 1 read only; CI job `hapi`) | `docs/FHIR_TIERS.md`, `src/interop/tier1.js`, `scripts/tier-check.js`, `test/tier1.test.js`, `test/tier1-emr-db.test.js` (our EMR, S19.08b) |
| FHIR source registry (S27.02; one config per source, closed schema, no credentials) | `registry/`, `src/interop/registry.js`, `test/interop-registry.test.js` |
| Same canonical output from HAPI and our EMR (S27.03d; CI job `hapi`) | `scripts/compare-canonical.js`, `test/compare-canonical.test.js` |
| Source adapter (S27.03a; discovery and canonical patient read, auth passed in by the caller) | `src/interop/adapter.js`, `test/interop-adapter.test.js`, `test/interop-adapter-emr-db.test.js` |
| SMART on FHIR (S19.09a, b; scopes, client registry, discovery body; endpoints come in S19.09c) | `docs/SMART_DESIGN.md`, `src/smart/scopes.js`, `src/smart/clients.js`, `src/smart/discovery.js`, `test/smart-registry.test.js` |
| explorer link (S8.08: problems, vitals, lab results) | `src/server/explorer-link.js`, `public/explorer-link.js`, env `EMR_EXPLORER_URL` |
| staged import (S8.12c: checker, staging store, table) | `src/import/check-bundle.js`, `src/store/import-staging.js`, `src/server/import-stage.js`, `migrations/0009_import_staging.sql`, `test/import-*.test.js` (accept all: `acceptAll` in `import-staging.js`, `test/import-accept-all.test.js`) |
| the whole stack with one command (S8.13) | `scripts/stack.js`, `scripts/loopback-only.js`, `test/stack.test.js`, `test/stack-e2e.test.js` (`npm run stack:e2e`); HTTPS: `scripts/tls-proxy.js`, `test/stack-https.test.js` |
| live smoke test of the EMR + VCF pair (S12.14c) | `scripts/live-smoke.js` (`npm run smoke:live`, env `SMOKE_EMR_URL`, `SMOKE_USER`, `SMOKE_PASSWORD`), `test/live-smoke.test.js` |
| backup and restore (S8.14a) | `scripts/backup.js`, `test/backup-db.test.js` |
| Marketplace routes (S18.03): `GET /api/market/items`, `POST /api/market/sync\|install\|uninstall`, permission `market:admin` (admin only), audited | `src/server/market.js`, `src/auth/guard.js` (`authorizeMarket`), `src/auth/permissions.js` (`canMarketAdmin`), `test/server-market-db.test.js` |
| Marketplace cache (S18.02) | `src/context/market-sync.js`, `src/context/market-install.js`, `vendor/vcc-market/*`, `test/market-sync.test.js`, `test/market-install.test.js` |
| new route | register in `src/server/host.js`; follow the nearest sibling route file |

## Conventions
- File header comment: row id, what it does, PROTOTYPE notice. Tests are `test/<name>.test.js`, `node --test`; DB tests need `EMR_TEST_ADMIN_URL`, VCF contract tests also `EMR_VCF_DIR`; run with `TZ=UTC`.
- Errors: `{ error: { code, message } }`. 403 before any data leaves. No free text in the feed.
- Task order: `program/TRACKER.md` (main). Finished work: `program/TRACKER_ARCHIVE.md` (do not read).
- Design reference: `PLAN.md` (sections: 3 coding rules, 4 data model, 5 privacy, 7 contracts, 9 tasks).
- After adding or moving files, refresh the map: `python3 program/tools/gen_filemap.py . ARCHITECTURE.md`.

## File map (generated)

<!-- FILEMAP:START (generated by program/tools/gen_filemap.py; do not hand-edit) -->

### Root
- `.gitignore` (7 lines)
- `package.json` (26 lines)
- `ARCHITECTURE.md` (472 lines): EMR architecture (read this instead of the repo)
- `CLAUDE.md` (9 lines): Instructions for Claude
- `DECISIONS.md` (54 lines): Decisions
- `NOTICE.md` (9 lines): Notice
- `PLAN.md` (162 lines): VibeRounds EMR (FHIR edition): plan and tracker
- `README.md` (73 lines): VibeRounds EMR (FHIR edition)

### `.github/workflows/`
- `browser.yml` (71 lines)
- `ci.yml` (101 lines)
- `tracker-archive.yml` (39 lines)

### `contracts/`
- `coding-rules.examples.json` (41 lines)
- `coding-rules.json` (40 lines)
- `integration.md` (488 lines): Integration contracts

### `contracts/fixtures/`
- `index.json` (28 lines)
- `pt-dm2-a.json` (228 lines)
- `pt-dm2htn-c.json` (388 lines)
- `pt-fever-d.json` (228 lines)
- `pt-htn-b.json` (288 lines)
- `vcf-extract-transaction.json` (46 lines)

### `docs/`
- `CONTEXT_ENGINE.md` (59 lines): Context engine in the EMR: design note (S14.01)
- `DECISIONS_S4_07b.md` (31 lines): S4.07b: who may read and review the coding queue and the formulary
- `DECISIONS_S4_08a.md` (9 lines): S4.08a: how a complaint is recorded (PROTOTYPE. Synthetic data only. Not for clinical use.)
- `DECISION_S8_15g.md` (38 lines): S8.15g: decisions for the owner before the `v0.1.0-demo` tags
- `FHIR_CONNECT_ASSESSMENT.md` (40 lines): FHIR connection assessment (S19.01, W01)
- `FHIR_TIERS.md` (38 lines): FHIR capability tiers (S19.08)
- `INTEROP_DESIGN.md` (58 lines): Interoperability layer: design note (S27.01, W156)
- `KNOWN-LIMITS.md` (30 lines): Known limits (EMR, v0.1.0-demo candidate)
- `PACKAGE_V2_DESIGN.md` (120 lines): Package format v2: design note (S28.00 / W95, S25.01 / W72, S25.02 / W73)
- `REVIEW_S5_02.md` (33 lines): S5.02 review sheet: the three demo forms and relationships
- `REVIEW_S7_10c.md` (89 lines): S7.10c review sheet: the diabetes and hypertension slice
- `S12_14d_CHECKLIST.md` (44 lines): S12.14d: connect the live EMR and VCF (owner checklist)
- `SECURITY_REVIEW_S8_14.md` (52 lines): S8.14 security review
- `SMART_DESIGN.md` (81 lines): SMART on FHIR for the EMR: design note (S19.09a, W43)
- `WHY_NO_PATHWAYS_S12_09.md` (34 lines): Why pathways do not show in the chart (S12.09a)

### `migrations/`
- `0001_emr_core.sql` (79 lines): S2.01 (E1.1): schema emr, the resource store table and its append-only rule.
- `0002_users_sessions.sql` (22 lines): S2.02b (E1.2): EMR accounts and sessions. Separate from the analytics apps' public.users (PLAN section 4.1).
- `0003_audit_log.sql` (24 lines): S2.02c (E1.2): the audit log. One row for every allowed and every refused call that goes through the permission check.
- `0004_terminology.sql` (20 lines): S2.06d (E2.2): a loaded terminology release, one table keyed by system, code and release version.
- `0005_outbox.sql` (47 lines): S3.02a (E3.1): emr.outbox, the list of resource versions waiting to be written to the analytics feed.
- `0006_formulary.sql` (28 lines): S4.07a (E4.7): emr.formulary, the local drug (Nepal brand) to RxNorm mapping, reviewed by a named person.
- `0007_coding_review.sql` (28 lines): S4.07e1 (E4.7): emr.coding_review, decisions on the Needs coding queue (a coded element that has text and no code).
- `0008_form_capture.sql` (21 lines): S5.07c (E5.2): emr.form_capture, which VCF form (id and version) a stored QuestionnaireResponse came from.
- `0009_import_staging.sql` (46 lines): S8.12c2 (E7.1): staging for a FHIR Bundle that someone wants to import. PROTOTYPE. Synthetic data only. Not for clinical use.
- `0010_audit_sign_in.sql` (6 lines): S8.15g1 (security finding 3): the audit log also records sign-ins, failed sign-ins, throttled attempts and sign-outs.
- `0011_smart_tokens.sql` (26 lines): S19.09c (W43): SMART on FHIR backend tokens. See docs/SMART_DESIGN.md. PROTOTYPE. Synthetic data only. Not for clinical use.
- `0012_smart_codes.sql` (28 lines): S19.09d (W43): SMART authorization code with PKCE. See docs/SMART_DESIGN.md. PROTOTYPE. Synthetic data only. Not for clinical use.
- `0013_smart_launch.sql` (20 lines): S19.09e (W43): SMART EHR launch. See docs/SMART_DESIGN.md. PROTOTYPE. Synthetic data only. Not for clinical use.

### `program/`
- `ACCEPTANCE.md` (186 lines): Cross-repo acceptance scenarios (skeleton)
- `AUDIT_2026-12-14.md` (28 lines): Tracker audit, 2026-12-14 (all pending rows)
- `CONNECTOME_SLICES.md` (24 lines): Connectome slices: one source of relationships for every app
- `CONTRACTS.md` (20 lines): Contract register (E-14)
- `ECOSYSTEM_PLAN.md` (405 lines): Vibe Rounds ecosystem: consolidated audit, target architecture and re-sequenced tracker proposal
- `FHIR_STACK_PLAN.md` (28 lines): FHIR stack: the whole plan on one page
- `LAST_OPEN_TASKS.md` (36 lines): Last open tasks
- `MASTER_PLAN.md` (78 lines): Master plan: VibeRounds FHIR stack
- `ORDER.md` (31 lines): Work order (E-14)
- `README.md` (68 lines): Programme: VibeRounds FHIR stack
- `STACK_ARCHITECTURE.md` (75 lines): Stack architecture (read first, every session)
- `TRACKER.md` (76 lines): Tracker (small index; read this first)
- `TRACKER_ARCHIVE.md` (1835 lines): Tracker ARCHIVE (finished work, full text; do not read each session)

### `program/logs/`
- `PARKED.md` (28 lines): Build log for tracker/PARKED.md (do not read unless a row needs it)
- `S0.md` (5 lines): Build log for tracker/S0.md (do not read unless a row needs it)
- `S12.md` (7 lines): Build log for tracker/S12.md (do not read unless a row needs it)
- `S17.md` (4 lines): Build log for tracker/S17.md (do not read unless a row needs it)
- `S19.md` (4 lines): Build log for tracker/S19.md (do not read unless a row needs it)
- `S20.md` (18 lines): Build log for tracker/S20.md (do not read unless a row needs it)
- `S21.md` (4 lines): Build log for tracker/S21.md (do not read unless a row needs it)
- `S34.md` (144 lines): Build log for tracker/S34.md (do not read unless a row needs it)
- `S5.md` (4 lines): Build log for tracker/S5.md (do not read unless a row needs it)
- `S8.md` (11 lines): Build log for tracker/S8.md (do not read unless a row needs it)

### `program/plan/`
- `M0.md` (14 lines): M0: Reconcile: one repo map, one contract register, one order
- `M1.md` (12 lines): M1: Trusted base and Marketplace tab
- `M10.md` (8 lines): M10: Package format v2 and trust core
- `M11.md` (22 lines): M11: Interoperability v0 and Demo 1: one package, two FHIR systems
- `M12.md` (12 lines): M12: Signals and deterministic rules (Scenario A)
- `M13.md` (16 lines): M13: EMR submission inbox and CIP minimum viable
- `M14.md` (12 lines): M14: PHR minimum viable
- `M15.md` (19 lines): M15: App-to-app flows
- `M16.md` (13 lines): M16: CIO, read only
- `M17.md` (14 lines): M17: Agentic and hybrid packages, cross-app validation
- `M18.md` (21 lines): M18: Owner priority 2026-12-15: Case patterns, browser-only LLM, Data Quality Engine
- `M2.md` (12 lines): M2: Connect any FHIR EMR
- `M3.md` (16 lines): M3: Standard shapes: SDC, CDS Hooks, one recommender
- `M4.md` (22 lines): M4: FHIR Studio: elements, forms, pathways, rules
- `M5.md` (17 lines): M5: Studio analytics
- `M6.md` (18 lines): M6: Profile packs and EMR features
- `M7.md` (15 lines): M7: Content review, Connectome and owner checks
- `M8.md` (11 lines): M8: Release
- `M9.md` (25 lines): M9: Product: publishers, trust, standard library
- `STAGES.md` (39 lines): Stage index (read only when asked)

### `program/stages/`
- `S0-baseline.md` (22 lines): Stage S0: Baseline: prove what exists, decide what is open
- `S1-contracts.md` (19 lines): Stage S1: Shared contracts and scaffold
- `S10-real-terminology.md` (15 lines): Stage S10: Real terminology across the whole ecosystem
- `S11-user-guide.md` (13 lines): Stage S11: User guide
- `S12-disease-packs.md` (33 lines): Stage S12: Disease packs, pathways in the EMR, demo toggle, two connected apps
- `S13-ckd-installable-diseases.md` (36 lines): Stage S13: CKD everywhere, installable diseases, a generator with every disease
- `S14-context-engine.md` (50 lines): Stage S14: Context engine in the EMR (contextual elements and pathways build the encounter)
- `S15-contextual-emr-core.md` (35 lines): Stage S15: EMR core as contextual elements and pathways
- `S16-S17-followup-authoring.md` (28 lines): Stages S16 (intelligent follow-up) and S17 (authoring)
- `S18-marketplace-tab.md` (12 lines): Stage S18: Marketplace tab in the EMR (sync, install, uninstall)
- `S19-S21-fhir-native.md` (23 lines): S19 to S21: connect any FHIR EMR (owner 2026-12-14)
- `S2-emr-core.md` (18 lines): Stage S2: EMR core and terminology
- `S22-studio.md` (47 lines): S22: FHIR Studio (inside VCF): elements, forms, pathways, rules
- `S23-S24-analytics-release.md` (18 lines): S23 and S24: analytics from the Studio, and release
- `S25-product-library.md` (15 lines): Stage S25: Product: publishers, trust, standard library
- `S26-S33-ecosystem.md` (34 lines): Stages S26 to S33: ecosystem consolidation (CIP, PHR, interoperability layer, rules and agentic packages, CIO)
- `S3-feed-analytics.md` (23 lines): Stage S3: Feed to the two analytics apps
- `S34-case-cohort-rows.md` (13 lines): Stage S34: Case app and Cohort app open rows, tracked here
- `S4-emr-screens.md` (20 lines): Stage S4: EMR clinical screens
- `S5-vcf.md` (32 lines): Stage S5: Forms from VCF
- `S6-vcc.md` (32 lines): Stage S6: Signals from VCC-FHIR
- `S7-marketplace.md` (24 lines): Stage S7: Marketplace: pathways, encyclopedia, analytics modules
- `S8-release.md` (27 lines): Stage S8: Visual Connectome explorer, interoperability, hardening, release
- `S9-emr-ease-profiles.md` (14 lines): Stage S9: EMR ease of use and FHIR profiles

### `program/tools/`
- `archive.py` (203 lines)
- `gen_filemap.py` (63 lines)

### `program/tracker/`
- `LATER.md` (11 lines): Tracker: later, not scheduled (read only when asked)
- `PARKED.md` (13 lines): Parked rows (not deleted)
- `S0.md` (10 lines): Tracker S0 (open rows only)
- `S12.md` (18 lines): Tracker S12 (open rows only)
- `S13.md` (12 lines): Tracker S13 (open rows only)
- `S14.md` (10 lines): Tracker S14 (open rows only)
- `S15.md` (16 lines): Tracker S15 (open rows only)
- `S16.md` (14 lines): Tracker S16 (open rows only)
- `S17.md` (9 lines): Tracker S17 (open rows only)
- `S18.md` (4 lines): Tracker S18 (open rows only)
- `S19.md` (11 lines): Tracker S19 (open rows only)
- `S20.md` (17 lines): Tracker S20 (open rows only)
- `S21.md` (14 lines): Tracker S21 (open rows only)
- `S22.md` (19 lines): Tracker S22 (open rows only)
- `S23.md` (15 lines): Tracker S23 (open rows only)
- `S24.md` (10 lines): Tracker S24 (open rows only)
- `S25.md` (17 lines): Tracker S25 (open rows only)
- `S26.md` (7 lines): Tracker S26 (open rows only)
- `S27.md` (16 lines): Tracker S27 (open rows only)
- `S28.md` (13 lines): Tracker S28 (open rows only)
- `S29.md` (14 lines): Tracker S29 (open rows only)
- `S3.md` (5 lines): Tracker S3 (open rows only)
- `S30.md` (15 lines): Tracker S30 (open rows only)
- `S31.md` (14 lines): Tracker S31 (open rows only)
- `S32.md` (12 lines): Tracker S32 (open rows only)
- `S33.md` (13 lines): Tracker S33 (open rows only)
- `S34.md` (21 lines): Tracker S34 (open rows only)
- `S4.md` (5 lines): Tracker S4 (open rows only)
- `S5.md` (11 lines): Tracker S5 (open rows only)
- `S6.md` (6 lines): Tracker S6 (open rows only)
- `S7.md` (9 lines): Tracker S7 (open rows only)
- `S8.md` (17 lines): Tracker S8 (open rows only)

### `public/`
- `app.css` (80 lines): S4.01c: shell layout, in the case app's look. Colours come from ui-tokens.css.
- `smart.css` (10 lines): S19.09d: the sign-in and consent pages of SMART on FHIR. No script, no outside file. PROTOTYPE. Synthetic data only.
- `index.html` (573 lines): VibeRounds EMR
- `allergies.js` (125 lines): S4.03b: allergy list, add and correct. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
- `app.js` (37 lines): S4.01c: sign in, show the shell, sign out. Server text goes in with textContent only. PROTOTYPE. Synthetic data only.
- `chart-export.js` (45 lines): S8.12b (E7.1): "Download chart (FHIR)" button on an opened chart, doctor only. Saves exactly what GET /api/patients/:id/fhir-export returns. PROTOTYPE. Synthetic data onl
- `coding.js` (66 lines): S4.07g2: Coding screen shell: tab switching and terminology release status. $, api, show come from app.js.
- `complaints.js` (105 lines): S4.08b: complaints in the chart, above Problems: list, add, correct. $, api, show come from app.js; charted from patients.js.
- `context-view.js` (70 lines): S14.08b: what the encounter workspace says, as plain data (no DOM, so test/context-view.test.js can run it). Server text is never HTML.
- `context.js` (115 lines): S14.08b: encounter workspace: the elements to capture and the pathways suggested for one open encounter, save one element at a time.
- `encounters.js` (94 lines): S4.04c: encounter list, start, finish, cancel, entered in error. $, api, show, charted come from app.js and patients.js.
- `explorer-link.js` (21 lines): S8.08a: "Explore" link to the VCC visual explorer at one concept. Only the code is in the address. PROTOTYPE. Synthetic data only.
- `forms.js` (221 lines): S5.07e1: form suggestions from VCF in the chart. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
- `formulary.js` (147 lines): S4.07h1: formulary list, read only (Coding tab). $, api, show come from app.js. Server text goes in with textContent only.
- `immunizations.js` (106 lines): S4.06d1: immunization list. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
- `import-view.js` (39 lines): S12.17c: the wording of the Import screen for a converted file, as plain text (no DOM, so test/import-view.test.js can run it).
- `import.js` (178 lines): S8.12e: Import screen. Doctor only (the server enforces it; hiding the tab is only tidiness). $, api, show come from app.js; selectTab from coding.js.
- `lab-orders.js` (104 lines): S4.05d: lab orders list, order, cancel, entered in error. $, api, show, charted come from app.js and patients.js.
- `lab-results.js` (121 lines): S4.05e1 to e3: lab results list, enter, entered in error, acknowledge. $, api, show, charted come from app.js and patients.js.
- `market-view.js` (56 lines): S18.04: the wording of the Marketplace tab as plain data (no DOM, so test/market-view.test.js can run it). PROTOTYPE. Synthetic data only. Not for clinical use.
- `market.js` (93 lines): S18.04: Marketplace tab (admin only; the server enforces it, hiding the tab is only tidiness). $, api, show come from app.js; selectTab from coding.js.
- `medications.js` (110 lines): S4.03d: medication list, add and correct. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
- `needs-coding.js` (206 lines): S4.07i1: Needs coding queue (Coding tab). S4.07i2b: only a doctor sees Decide (propose, save a new code, reject; coding.review). S4.07i2c: Approve on a proposed element, 
- `notes.js` (91 lines): S4.06f1: note list only. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only, never as HTML.
- `open-app.js` (28 lines): S19.09e (W43): "Open app" on an opened chart (SMART EHR launch). The server makes a one-time launch id for this person, app and patient and returns the app's address;
- `pathway-fill.js` (151 lines): S12.10c: fill a suggested pathway in the chart, review, save, and show the saved answers. $, api, show, charted come from app.js and patients.js.
- `pathways.js` (56 lines): S12.09c: what one suggested pathway says, as plain text lines (no DOM, so test/pathway-view.test.js can run it). Server text is never HTML.
- `patients.js` (104 lines): S4.01d, S4.02c: search, register, open the chart with its problem list. $, api and show come from app.js. Server text goes in with textContent only. PROTOTYPE. Synthetic 
- `problems.js` (86 lines): S4.02d: add and correct problems. $, api, show come from app.js; charted and loadProblems from patients.js. PROTOTYPE. Synthetic data only.
- `procedures.js` (111 lines): S4.06b: procedure list, record and correct. $, api, show, charted come from app.js and patients.js. Server text goes in with textContent only.
- `vitals.js` (105 lines): S4.04d: vital signs list, record, entered in error. $, api, show, charted come from app.js and patients.js.

### `registry/`
- `hapi.json` (49 lines)
- `vibe-emr.json` (54 lines)
- `README.md` (16 lines): FHIR source registry (S27.02)

### `scripts/`
- `backup.js` (59 lines): S8.14a (E7.3): back up and restore the stack's database with pg_dump and pg_restore. PROTOTYPE. Synthetic data only. Not for clinical use.
- `compare-canonical.js` (59 lines): S27.03d (W158): the source adapter gives the same canonical output from a running HAPI and from our EMR. PROTOTYPE. Synthetic data only. Not for clinical use.
- `compare-sources.js` (101 lines): S19.05 (W11): do the existing Case and Cohort FHIR connectors read the same records from our EMR and from HAPI? PROTOTYPE. Synthetic data only. Not for clinical use.
- `feed-rebuild.js` (17 lines): npm run feed:rebuild (S3.04c) Empties the analytics feed tables and projects every current resource again. PROTOTYPE. Synthetic data only.
- `hapi.js` (133 lines): S19.04 (W10): a stock HAPI FHIR test server, started with one command and loaded with synthetic patients. PROTOTYPE. Synthetic data only. Not for clinical use.
- `install-content.js` (17 lines): S14.02: npm run content:install -- <Marketplace folder> [target folder]. PROTOTYPE. Synthetic data only. Not for clinical use.
- `live-smoke.js` (85 lines): S12.14c: smoke test for the live EMR + VCF pair. PROTOTYPE. Synthetic data only. Not for clinical use.
- `loopback-only.js` (9 lines): S8.13b: preloaded (node -r) by the stack for the two analytics apps, which listen on every network address when no host is given.
- `serve.js` (78 lines): Start the EMR, on loopback unless HOST says otherwise. PROTOTYPE. Synthetic data only. Not for clinical use.
- `smart-test-app.js` (76 lines): S19.09f (W43): a small SMART test app. It is launched from the EMR ("Open app" in a chart), takes the patient from the launch, and then tries four reads, two inside and t
- `stack.js` (216 lines): S8.13a, b: one command (npm run stack) starts VCF, the VCC explorer, the EMR and the Case and Cohort analytics apps on this machine,
- `tier-check.js` (39 lines): S19.08a (W14): run a tier check against any FHIR server. PROTOTYPE. Synthetic data only. Not for clinical use.
- `tls-proxy.js` (30 lines): S8.14b (E7.3): HTTPS in front of one app of the stack. Listens on this machine only and passes each request to the app's loopback port.
- `vcf-hapi.js` (169 lines): S19.06b (W12): does VCF give a HAPI fever patient the same suggestion as our EMR? PROTOTYPE. Synthetic data only. Not for clinical use.
- `s13-e2e.py` (43 lines)
- `browser-checks.sh` (55 lines)

### `smart-clients/`
- `test-app.json` (10 lines)
- `README.md` (6 lines): SMART client files (S19.09c)

### `src/auth/`
- `accounts.js` (62 lines): S2.02b: create a user, log in, check a session, log out. Each function takes a connected `pg` client.
- `guard.js` (146 lines): S2.02c: the one place that asks the permission matrix and writes the audit row. Every call goes through here.
- `password.js` (36 lines): S2.02b: password hashing with scrypt from node:crypto (no dependency).
- `permissions.js` (112 lines): S2.02a (E1.2): who may do what. Pure data and one function, no database, no network.
- `throttle.js` (27 lines): Security finding 2 (docs/SECURITY_REVIEW_S8_14.md): limit on failed sign-ins, in memory, per address and user name.

### `src/context/`
- `builder.js` (14 lines): S14.05: the patient's current resources -> the facts the engine reads. Pure. PROTOTYPE. Synthetic data only. Not for clinical use.
- `content.js` (120 lines): S14.02: reads elements, relation sets, trajectories and packs from a Marketplace folder. PROTOTYPE. Synthetic data only. Not for clinical use.
- `engine.js` (111 lines): S14.06: what to capture and which pathway to suggest. Pure: content and context are given. PROTOTYPE. Synthetic data only. Not for clinical use.
- `extract-writer.js` (53 lines): S20.04d2 (W19): write one Observation that VCF `$extract` made (already passed through src/fhir/extract-transaction.js) as a real record. PROTOTYPE. Synthetic data only. 
- `field.js` (66 lines): S14.03: element -> input field, and typed input -> FHIR value. Pure. PROTOTYPE. Synthetic data only. Not for clinical use.
- `market-capabilities.js` (16 lines): S28.02 (W100): what this EMR can run, and why it cannot install something that needs more. PROTOTYPE. Synthetic data only. Not for clinical use.
- `market-install.js` (89 lines): S18.01: install or uninstall ONE item of the Marketplace content in the EMR's installed folder. PROTOTYPE. Synthetic data only. Not for clinical use.
- `market-policy.js` (24 lines): S25.06a: which Marketplace content this EMR may install (D-25e). PROTOTYPE. Synthetic data only. Not for clinical use.
- `market-signature.js` (45 lines): S25.05c: what the release signature of a Marketplace source says. PROTOTYPE. Synthetic data only. Not for clinical use.
- `market-sync.js` (91 lines): S18.02: bring the Marketplace into a verified cache. PROTOTYPE. Synthetic data only. Not for clinical use.
- `writer.js` (64 lines): S14.04: one captured element value -> Observation (measurement or complaint) with its Encounter, plus one Provenance, all or none.

### `src/db/`
- `migrate.js` (41 lines): Applies the numbered .sql files in migrations/ in order, each in one transaction, and records each file's sha256

### `src/feed/`
- `deidentify.js` (97 lines): S3.03a (E3.2, part a): the de-identifier. PURE: no database, no clock. A resource goes in, a new de-identified resource comes out.
- `grants.js` (37 lines): S3.04b (E3.3, part b): read access to the nine feed tables. PROTOTYPE. Synthetic data only. Not for clinical use.
- `project.js` (92 lines): S3.02c (E3.1): the projector. Reads the waiting rows of emr.outbox, takes the LATEST stored version of each resource, maps it with the
- `rebuild.js` (40 lines): S3.04c (E3.3, part c): rebuild the analytics feed from the private record. PROTOTYPE. Synthetic data only. Not for clinical use.
- `schema.js` (22 lines): S3.02b (E3.1): create the analytics feed tables public.fhir_{patient,encounter,observation,diagnosis,procedure,immunization,

### `src/fhir/`
- `capability.js` (50 lines): S19.03a (W09): the CapabilityStatement of our EMR as a FHIR R4 server. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
- `extract-transaction.js` (60 lines): S20.04d1 (W19): checks the transaction Bundle that VCF `$extract` returns (VCF S20.04c) before our EMR writes anything. Pure: no database, no network, nothing stored.
- `search.js` (44 lines): S19.03c (W09): FHIR search parameters for the read layer. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.

### `src/import/`
- `check-bundle.js` (58 lines): S8.12c1 (E7.1): checks a FHIR Bundle that someone wants to import. Pure: no database, no network, nothing stored. PROTOTYPE. Synthetic data only. Not for clinical use.
- `convert-bundle.js` (144 lines): S12.17a: turns a Bundle from outside (a Synthea or HAPI file: transaction, batch or searchset; or a collection) into the `collection` Bundle that
- `left-out.js` (37 lines): S12.18: what an import leaves out, reported and never dropped silently. Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
- `limits.js` (7 lines): S12.16: the size limit of one file on the Import tab, in bytes. Only POST /api/import/stage may carry a body this large; every other

### `src/interop/`
- `adapter.js` (89 lines): S27.03a (W158): the source adapter: capability discovery and one canonical read of one patient from any source described in registry/. PROTOTYPE. Synthetic data only. Not
- `registry.js` (89 lines): S27.02 (W157): the registry of FHIR sources: one version-controlled JSON config per source in a folder (registry/). Pure apart from reading that folder.
- `tier1.js` (52 lines): S19.08a (W14): tier 1 check, read only: can a FHIR server feed recommendations and analytics? PROTOTYPE. Synthetic data only. Not for clinical use.
- `tier2.js` (83 lines): S20.04d4a (W14 / S19.08c): tier 2 check: tier 1 plus SDC forms through VCF. PROTOTYPE. Synthetic data only. Not for clinical use.
- `tier3.js` (71 lines): S19.08d1 (W14): tier 3 check: tier 2 plus write-back by any client, not only through VCF. PROTOTYPE. Synthetic data only. Not for clinical use.

### `src/pathways/`
- `engine-steps.js` (17 lines): S14.09a: an engine pathway (one entry of `evaluate(...).pathways`) in the shape the pathway form already takes (S12.10a), so the same
- `questionnaire.js` (81 lines): S12.10a: a suggested pathway as an SDC Questionnaire, and a filled one as a QuestionnaireResponse. PROTOTYPE. Synthetic data only. Not for clinical use.

### `src/seed/`
- `synthetic.js` (71 lines): S3.01 (E3.0): seeded SYNTHETIC diabetes and hypertension patients, written through the resource store.

### `src/server/`
- `allergies.js` (109 lines): S4.03a (E4.3): allergy list and writes, and the substance search. PROTOTYPE. Synthetic data only. Not for clinical use.
- `app.js` (134 lines): S4.01a (E4.1): the HTTP app: sign in, who am I, sign out, and the gate for every later /api route. PROTOTYPE. Synthetic data only. Not for clinical use.
- `catalog.js` (12 lines): One terminology source per code system, for the search and save routes. PROTOTYPE. Synthetic data only. Not for clinical use.
- `clock.js` (32 lines): S5.04b2a: the clinic's time zone offset. A browser date-time field sends "2026-12-01T09:00" with no zone, which is not
- `coding-queue.js` (152 lines): S4.07d (E4.7): the Needs coding queue, read only. PROTOTYPE. Synthetic data only. Not for clinical use.
- `complaints.js` (72 lines): S4.08a: complaints (what the patient reports). PROTOTYPE. Synthetic data only. Not for clinical use.
- `context.js` (89 lines): S14.07: GET /api/encounters/:id/context -> what to capture and which pathway to suggest. Writes nothing. PROTOTYPE. Synthetic data only.
- `encounter-pathway-forms.js` (154 lines): S14.09b: fill a pathway the engine suggests, inside an open encounter, and save the answers. PROTOTYPE. Synthetic data only. Not for clinical use.
- `encounters.js` (96 lines): S4.04a (E4.4): encounters (visits and admissions). PROTOTYPE. Synthetic data only. Not for clinical use.
- `explorer-link.js` (21 lines): S8.08a: tells the page where the VCC visual explorer is. PROTOTYPE. Synthetic data only. Not for clinical use.
- `fhir-export.js` (26 lines): S8.12a (E7.1): FHIR export of one patient's whole chart. PROTOTYPE. Synthetic data only. Not for clinical use.
- `fhir.js` (103 lines): S19.03a, S19.03b (W09): the FHIR read layer over the resource store. PROTOTYPE. Synthetic data only. Not for clinical use.
- `formulary.js` (47 lines): S4.07c (E4.7): formulary routes. PROTOTYPE. Synthetic data only. Not for clinical use.
- `host.js` (13 lines): Which address the server listens on. PROTOTYPE. Synthetic data only. Not for clinical use.
- `immunizations.js` (101 lines): S4.06c (E4.6): vaccine search and Immunization routes. PROTOTYPE. Synthetic data only. Not for clinical use.
- `import-stage.js` (73 lines): S8.12c3 (E7.1): POST /api/import/stage. PROTOTYPE. Synthetic data only. Not for clinical use.
- `lab-orders.js` (93 lines): S4.05a (E4.5): laboratory test search and lab orders (ServiceRequest). PROTOTYPE. Synthetic data only. Not for clinical use.
- `lab-results.js` (155 lines): S4.05b (E4.5): laboratory results (Observation, category laboratory, basedOn an order). PROTOTYPE. Synthetic data only. Not for clinical use.
- `market.js` (80 lines): S18.03: the Marketplace routes of the EMR. PROTOTYPE. Synthetic data only. Not for clinical use.
- `medications.js` (94 lines): S4.03c (E4.3): medication list and writes (MedicationStatement), and the RxNorm search. PROTOTYPE. Synthetic data only. Not for clinical use.
- `notes.js` (97 lines): S4.06e (E4.6): clinical notes as DocumentReference: list, add, replace, entered in error. PROTOTYPE. Synthetic data only. Not for clinical use.
- `pathway-forms.js` (117 lines): S12.10b: fill a suggested pathway as a form and save the answers. PROTOTYPE. Synthetic data only. Not for clinical use.
- `patients.js` (86 lines): S4.01b (E4.1): search and register patients. PROTOTYPE. Synthetic data only. Not for clinical use.
- `problems.js` (83 lines): S4.02b (E4.2): SNOMED CT search and problem list writes. PROTOTYPE. Synthetic data only. Not for clinical use.
- `procedures.js` (105 lines): S4.06a (E4.6): procedure search and Procedure routes. PROTOTYPE. Synthetic data only. Not for clinical use.
- `terminology-releases.js` (40 lines): S4.07g1 (E4.7): which terminology each code system answers from. PROTOTYPE. Synthetic data only. Not for clinical use.
- `vcf.js` (150 lines): S5.06c (E5.1): ask VCF for form suggestions and prefilled forms for one patient. PROTOTYPE. Synthetic data only. Not for clinical use.
- `vitals.js` (136 lines): S4.04b (E4.4): vital signs (Observation, category vital-signs). PROTOTYPE. Synthetic data only. Not for clinical use.

### `src/smart/`
- `authorize.js` (228 lines): S19.09d (W43): the SMART authorization endpoint (authorization code with PKCE S256, standalone launch): checks the request, signs the person in to the EMR,
- `clients.js` (94 lines): S19.09b (W43): the registry of SMART clients: one version-controlled JSON file per client in a folder. Pure apart from reading that folder.
- `discovery.js` (31 lines): S19.09b (W43): the body of /.well-known/smart-configuration. Pure. PROTOTYPE. Synthetic data only. Not for clinical use.
- `jwt.js` (52 lines): S19.09c (W43): checks a SMART Backend Services client assertion (private_key_jwt). No network; Node's own crypto only.
- `scopes.js` (50 lines): S19.09b (W43): SMART on FHIR scopes (SMART App Launch 2.x, "permission-v2" syntax). Pure: no database, no network. PROTOTYPE. Synthetic data only. Not for clinical use.
- `token.js` (166 lines): S19.09c (W43): SMART on FHIR, backend side: the discovery document, the token endpoint (client_credentials with a signed JWT), and the check of a bearer token on /api/fhi

### `src/store/`
- `coding-review.js` (163 lines): S4.07e1 (E4.7): decisions on the Needs coding queue. Table emr.coding_review (migration 0007) is append only: a decision is a new version.
- `coding.js` (88 lines): S2.05a: coding-rule validator (E2.3). PROTOTYPE. Synthetic data only. Not for clinical use.
- `form-capture.js` (58 lines): S5.07c (E5.2): which VCF form a stored QuestionnaireResponse came from (table emr.form_capture, migration 0008, append only).
- `formulary.js` (106 lines): S4.07a (E4.7): the formulary store. A local product (for example a Nepal brand) is mapped to an RxNorm ingredient or clinical drug,
- `import-staging.js` (149 lines): S8.12c2 (E7.1): holds a checked FHIR Bundle as staged items (emr.import_batch and emr.import_item, migration 0009). PROTOTYPE. Synthetic data only. Not for clinical use.
- `resources.js` (179 lines): S2.03a (E1.3): the versioned resource store. create, amend (a new version), mark entered-in-error, get, history.
- `validate.js` (118 lines): S2.03b (E1.3): checks of a resource's own content before it is stored. Pure: no database, no network.

### `src/terminology/`
- `index.js` (93 lines): S2.04b: lookup and ranked text search over the terminology demo subset (terminology/demo-subset.json).
- `loinc.js` (83 lines): S2.06b: loader for a LOINC release (Loinc.csv) (E2.2). PROTOTYPE. Not for clinical use.
- `rf2.js` (72 lines): S2.06a: loader for a SNOMED CT RF2 Snapshot release (E2.2). PROTOTYPE. Not for clinical use.
- `rxnorm.js` (63 lines): S2.06c: loader for an RxNorm release (rrf/RXNCONSO.RRF) (E2.2). PROTOTYPE. Not for clinical use.
- `store.js` (111 lines): S2.06d: keep a loaded terminology release in PostgreSQL (schema terminology, migration 0004) and search it there.

### `src/vcf/`
- `bundle.js` (38 lines): S5.06a (E5.1): the request body for VCF's /suggest and /prefill (contracts/integration.md section 2).
- `client.js` (205 lines): S5.06b (E5.1) and S5.07a (E5.2): the EMR's client for VCF's /suggest, /prefill and /extract (contracts/integration.md sections 1 and 2).

### `terminology/`
- `demo-subset.json` (30 lines)

### `test/`
- 139 `.js` files (tests, one per module or route): `audit-db.test.js`, `auth-audit-db.test.js`, `auth-db.test.js`, `backup-db.test.js`, `case-export-real-vcf.test.js`, `clock.test.js`, `coding-guard-db.test.js`, `coding-review-db.test.js`, `coding-rules.test.js`, `coding-store-db.test.js`, `coding-validator.test.js`, `compare-canonical.test.js`, `compare-sources.test.js`, `complaints-bundle-feed-db.test.js`, `context-builder.test.js`, `context-content.test.js`, `context-engine.test.js`, `context-field.test.js`, `context-view.test.js`, `context-writer-db.test.js`, `deidentify.test.js`, `emr-core-db.test.js`, `encounter-pathway-forms-db.test.js`, `explorer-link.test.js`, `extract-transaction.test.js`, `extract-writer-db.test.js`, `feed-bp-db.test.js`, `feed-grants-db.test.js`, `feed-project-db.test.js`, `feed-rebuild-db.test.js`, `feed-schema-db.test.js`, `fhir-capability.test.js`, `fhir-export-db.test.js`, `fhir-questionnaire-response-db.test.js`, `fhir-transaction-db.test.js`, `fhir-validator-db.test.js`, `fixtures.test.js`, `form-capture-db.test.js`, `forms-e2e-real-vcf.test.js`, `formulary-db.test.js` ...

### `test/browser/`
- `chart-export.check.py` (66 lines)
- `complaints.check.py` (84 lines)
- `context.check.py` (98 lines)
- `encounter-pathway-fill.check.py` (108 lines)
- `forms.check.py` (89 lines)
- `market-tab.check.py` (97 lines)
- `pathway-fill.check.py` (102 lines)
- `pathways.check.py` (85 lines)
- `smart-launch.check.py` (65 lines)

### `test/browser/__pycache__/`
- `chart-export.check.cpython-312.pyc` (34 lines)
- `context.check.cpython-312.pyc` (38 lines)

### `test/fixtures/import-outside/`
- `bad-hand-edited.json` (12 lines)
- `hapi-style-searchset.json` (16 lines)
- `synthea-transaction-armand155-mcglynn426.json` (65319 lines)
- `README.md` (17 lines): Outside sample files for the import (S12.19)

### `test/helpers/`
- `fixture-store.js` (48 lines): S5.06d2a: a throwaway PostgreSQL database holding the four S1.05 fixtures, stored through the resource store.
- `real-vcf.js` (82 lines): S5.06d1: start a real VCF (a clone named by env EMR_VCF_DIR) in demo mode on a free loopback port, and stop it again.
- `smart-client.js` (38 lines): S19.09c: a throwaway SMART backend client for tests: makes a key pair, the client file content, and signed assertions. PROTOTYPE. Synthetic data only.

### `vendor/`
- `ui-tokens.css` (10 lines): VENDORED. Do not edit between the BEGIN and END lines; test/vendor-tokens.test.js fails if the block changes. Source: https://github.com/avi33tbtt/VibeRounds-Case-Based-C
- `case-map.js` (75 lines): VENDORED. Do not edit between the BEGIN and END lines; test/vendor-map.test.js fails if the block changes.
- `case-schema.js` (46 lines): VENDORED. Do not edit between the BEGIN and END lines; a test (test/vendor-schema.test.js) fails if the block changes.
- `vendor-pin.json` (40 lines)

### `vendor/vcc-market/`
- `reader.js` (275 lines): VCC-FHIR Marketplace reader (T-040). Read-only. No dependencies (Node >= 18).
- `sync.js` (232 lines): VCC-FHIR Marketplace sync, the "Update" engine (T-044). No dependencies (Node >= 18).

### `vendor/vcf/`
- `pin.json` (17 lines)

### `vendor/vcf/mappings/`
- `item-kind-system.json` (11 lines)

### `vendor/vcf/src/forms/`
- `schema.js` (323 lines): VCF contracts (T-010): vcf/concept/1, vcf/form/1, vcf/package/1. Pure, no dependencies, no clock, no randomness.

### `vendor/vcf/src/market/`
- `install.js` (113 lines): S5.16a: what the Marketplace offers VCF, and installing one item. PROTOTYPE. Synthetic data only.
- `to-slice.js` (183 lines): S5.16c1: turns an installed Marketplace relation set (vibe-encyclopedia-relation-set/1) into a connectome slice (connectome-slice/1)

### `vendor/vcf/src/runtime/`
- `context.js` (412 lines): VCF context resolver (T-061): FHIR Bundle -> the facts the suggestion runtime (T-062) needs. Pure: no clock, no randomness, input never mutated.

### `vendor/vcf/src/terminology/`
- `triggers.js` (80 lines): VCF trigger normaliser (T-021, F-023): FHIR Condition -> trigger set of concept ids.

### `vendor/vcf/vendor/vcc/`
- `matcher.js` (316 lines): VENDORED FILE. DO NOT EDIT BY HAND.
- `slice.js` (310 lines): VENDORED FILE. DO NOT EDIT BY HAND.
- `when.js` (210 lines): VENDORED FILE. DO NOT EDIT BY HAND.

<!-- FILEMAP:END -->
