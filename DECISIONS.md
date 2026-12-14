# Decisions

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

Source: `PLAN.md` section 2. Status words: **Owner** (set by the owner), **Assumed** (working assumption, not yet confirmed), **Confirmed**. Confirmation is row S0.09 (task E0.2). The owner confirmed D-01 to D-07 of `program/MASTER_PLAN.md` on 2026-12-08, which confirms E-01, E-04, E-05, E-06, E-07 and E-08 below.

| ID | Decision | Status |
|---|---|---|
| E-01 | New repo, separate from the EMR Enhancer | Confirmed |
| E-02 | Node 22, Express, `pg`, PostgreSQL 16, plain JavaScript, no build step | Assumed |
| E-03 | SNOMED CT for everything except LOINC for labs and RxNorm for drugs | Owner |
| E-04 | Vital signs: LOINC first, SNOMED CT as a second coding | Confirmed |
| E-05 | Drug allergies use RxNorm ingredient; food and environmental allergies use SNOMED CT | Confirmed |
| E-06 | ICD is never entered or stored by the EMR | Confirmed (D-07) |
| E-07 | One database: private schema `emr` plus the analytics `fhir_*` tables as a derived feed | Confirmed; stays until D-19c (S19.02) decides the feed's fate |
| E-08 | The feed is de-identified | Confirmed |
| E-09 | UI follows the case and cohort apps | Owner |
| E-10 | The EMR is the only writer of clinical records; VCF and VCC return suggestions and files | Assumed |
| E-11 | Shared PostgreSQL with FHIR resources for EMR, Case and Cohort | Withdrawn 2026-12-14, replaced by E-12 |
| E-12 | Connect any FHIR EMR: the EMR keeps its own storage (it already stores FHIR R4 resources, versioned, in PostgreSQL); VCF, Case, Cohort, Marketplace and Connectome work against any FHIR source (FHIR, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART); our EMR is one source and the reference; proof is a stock HAPI server (S19.04). Details: D-19a to f below | Owner |
| E-13 | Productization: the Marketplace is open (anyone publishes: person, lab, hospital, government); each EMR admin chooses what to trust; AI fills the Marketplace with drafts, clinicians review, the reviewed set becomes the Vibe Rounds standard library; items can be linked (pathway to its Case and Cohort analytics); the Connectome shows one, several or all publishers. Plan: `program/plan/M9.md`, proposed D-25a to h in `program/stages/S25-product-library.md` | Owner |
| D-19a | Capability tiers: 1 read-only (recommendations, analytics); 2 adds SDC forms; 3 adds write-back | Owner 2026-12-14 |
| D-19b | FHIR R4; every connected EMR serves at least Patient, Encounter, Condition, Observation, MedicationRequest, AllergyIntolerance | Owner 2026-12-14 |
| D-19c | The `fhir_*` feed stays until S19.05 passes against our EMR and HAPI; then decide (S19.07) | Owner 2026-12-14 |
| D-19d | Case and Cohort keep their own databases and ingest | Owner 2026-12-14 |
| D-19e | Login: full SMART on FHIR now, including app launch, plus SMART Backend Services for server-to-server (S19.09) | Owner 2026-12-14 |
| D-19f | Stock HAPI R4, run in CI, is the reference test server | Owner 2026-12-14 |
| D-19g | SMART open points (docs/SMART_DESIGN.md section 7) accepted as proposed: app access token 15 minutes and no refresh tokens in v0; the consent screen is never skipped, even for a client the owner marks trusted, until a clinician and the owner say otherwise; SMART needs `EMR_PUBLIC_URL` on any non-loopback host and is switched off (EMR still starts) without it | Accepted as recommended on owner instruction 2026-12-14 |
| D-19h | The `fhir_*` feed stays for now (option 2, owner 2026-12-14): retire it only after the Case and Cohort suites pass on FHIR ingest only (S19.07) | Owner 2026-12-14 |
| D-19i | Accepted by the owner's "accept recommended answers" 2026-12-15 (Claude's recommendation): `QuestionnaireResponse` is served read and search only, beyond the six types of D-19b, because VCF `$populate` always reads it. Tier 1 stays the six (`FHIR_TYPES`, the adapter and the tier 1 check are unchanged); `SERVED_TYPES` (route, scopes, CapabilityStatement, registry) adds it. The wildcard scope `system/*.rs` now covers it too; the role still decides | Owner 2026-12-15 (recommendation accepted) |
| D-19j | What tier 3 adds to tier 2 (D-19a says only "write-back"; tier 2 already writes through VCF `$extract`): the server accepts a write made directly by a client, safely. Checks: the CapabilityStatement states `transaction`; a transaction with one Observation PUT under its own id is accepted and read back; a resend leaves one unchanged copy; a transaction with a good and a broken entry is refused whole (all or none). Claude's recommendation, accepted by the blanket "accept recommended answers" 2026-12-15, not a separate owner choice: say so if you want another definition | Owner 2026-12-15 (blanket acceptance) |
| E-14 | Ecosystem consolidation: eight repos plus a CIO; three flows kept apart (intelligence, execution, app to app); one package contract (Marketplace format v2) for rules, agentic and hybrid packages; an interoperability layer of registry, adapters, conformance engine and mapping engine; PHR and CIP built to a minimum viable foundation before any "integrated" claim. Plan: `program/ECOSYSTEM_PLAN.md`, order `program/ORDER.md`, details D-26a to m in `program/stages/S26-S33-ecosystem.md` | Owner go-ahead 2026-12-14 |
| D-26a | Status of other repos: `Vibe-Rounds---CCIS`, `Vibe-Rounds---Clinical-Intelligence-Studio`, `Vibe-Rounds---EMR-Enhancer-App` are legacy/upstream (read only, documented); `Clinical-Intelligence-Lab` is out of scope. The programme is the eight repos plus the CIO (new) | Adopted on owner go-ahead 2026-12-14 |
| D-26b | Tracker hierarchy: the EMR `program/` is the hub for cross-repo contracts, integration and end-to-end acceptance; each repo keeps its own detailed tracker (CIP roadmap, Case, Cohort, CIO) | Adopted on owner go-ahead 2026-12-14 |
| D-26c | One package contract: extend the Marketplace format to v2 (S25.02) with the new types and blocks; no parallel schema | Adopted on owner go-ahead 2026-12-14 (confirmed at S28.00) |
| D-26d | Alert rules (monitor a value, raise an alert) are evaluated in the EMR with a pinned matcher; the definition and `when` grammar come from Marketplace and VCF; suggesting forms and pathways stays VCF only (E-12). If rejected, alerts go through VCF CDS Hooks and the EMR keeps no engine | Adopted on owner go-ahead 2026-12-14 (confirmed at S28.00) |
| D-26e | CIO is a new standalone repo created at S32.01 (after M15), read only first; "Infrastructure Better" (software evolution) is not scheduled | Adopted on owner go-ahead 2026-12-14 |
| D-26f | Interop layer home: registry content is versioned and signed as Marketplace artefact types; engines are small shared modules vendored with a pin (the existing pattern); no new service until a second consumer needs one | Adopted on owner go-ahead 2026-12-14 (confirmed at S27.01) |
| D-26g | Mapping scope: configured and reviewed mappings only; validation reports are automatic; nothing is learned automatically (fits E-12) | Adopted on owner go-ahead 2026-12-14 |
| D-26h | PHR is a separate app and a SMART patient-scope client of the EMR FHIR API; its stack is chosen at S30.00 | Open |
| D-26i | First CIP channel: none; a test chat connector and web chat; no commercial provider until the owner chooses | Adopted on owner go-ahead 2026-12-14 |
| D-26j | Terminology: demo subsets now; real releases stay behind S10 (after 2027-01-01) and the SNOMED CT licence | Adopted on owner go-ahead 2026-12-14 |
| D-26k | Clinical reviewers: at least one named reviewer is needed for anything to become `reviewed` (S5.02, S7.10c, S25.14); until then all content stays draft and S25.15 cannot release | Open |
| D-26l | LLM and agents are advisory only; no patient data goes to an external LLM without the consent step of the Case app policy CD-11, extended to the new apps | Adopted on owner go-ahead 2026-12-14 |
| D-26m | Agent workflows run only in the CIO and are advisory; apps run deterministic packages; Marketplace distributes agent packages but only a runtime declaring `agent-exec` may run them | Adopted on owner go-ahead 2026-12-14 |
| D-26n | An `ai-draft` item goes above `draft` only after named clinicians review it under a governance policy (refines D-25d). Who counts as a clinician and how many are needed is not planned yet, so `governance-policy.json` stays at 0 = unclear and every ai-draft stays draft until the plan (task G1 in `program/LAST_OPEN_TASKS.md`) is decided and the file is set | Adopted on owner instruction 2026-12-14; G1 open |

D-05 (the EMR uses VCF SDC forms although Encyclopedia D2 says external EMRs get none) and D-06 (VCC signals S6 before the visual explorer S8, reversing VCC V-017) are programme decisions, also Confirmed; they have no E- number.

Owner 2026-12-10: only VCF suggests to the EMR. This replaces the VCC signals parts above and in PLAN.md (rows S6.21, S6.22).

Owner 2026-12-13: the EMR also works out what to ask (D-14a to D-14f, `program/stages/S14-context-engine.md`; answers in `docs/CONTEXT_ENGINE.md` section 6). This changes "only VCF suggests to the EMR"; the setting `engine=vcf` is the way back. The EMR is still the only writer (E-10).

Owner 2026-12-14 (E-12): one recommender, VCF; the EMR is a client of it through the standard contract (CDS Hooks, `$apply`). This replaces D-14a and D-14e: the EMR's own engine is removed after parity (S20.07). The core EMR stands on its own; Marketplace content (S15) is an optional layer.
