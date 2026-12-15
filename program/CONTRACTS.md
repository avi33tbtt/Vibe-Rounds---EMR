# Contract register (E-14)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Created 2026-12-14 (S26.03). One row per contract. "Owner" = the repo that holds the schema and decides changes. Do not force every repo into one database schema: contracts, not shared tables. Where unknown, the cell says `unknown`; the row that settles it is named.

| # | Contract | Owner | Today | Producers | Consumers | Settled / extended by |
|---|---|---|---|---|---|---|
| 1 | Clinical data (FHIR R4 subset, coding, provenance) | EMR (`contracts/`, `coding-rules.json`) | partial (`contracts/integration.md`, fixtures) | EMR, HAPI, other EMRs | VCF, Case, Cohort, CIO | S19.03, S27.05 |
| 2 | Contextual element | Marketplace schema; VCF authoring | exists (`ccis-market/1`, element files) | VCF, Studio | EMR, CIP, PHR, Case, Cohort, VCC | S20.03, S25.02 |
| 3 | Pathway / trajectory | Marketplace | exists | VCF, Studio | EMR, PHR, CIP | S20.01 |
| 4 | Interaction (task, session, channel, consent) | CIP | draft schemas in CIP `contracts/` | CIP | EMR inbox, PHR | S29.01, S29.02 |
| 5 | Submission (structured response, source, author, time, validation, confidence, review state) | EMR inbox, with CIP `response-envelope` as the start | unknown | CIP, PHR | EMR | S31.01, S29.07 |
| 6 | Analytics specification | Marketplace | exists (`analytics-spec`; VCC reader lags) | VCF, CCIS | Case, Cohort, VCC | S0.14, S23.* |
| 7 | Recommendation (CDS Hooks card, rationale, evidence, approval need) | VCF | partial (`patient-view` cards with `com.viberounds.recommendation` data) | VCF | EMR, any EMR | S20.05 |
| 8 | Package (publisher, version, deps, runtime, interop, signature, review) | Marketplace | v1 exists; v2 planned | VCF, Studio, other publishers | all apps, VCC | S25.02, S28.00, S28.01 |
| 9 | Feedback / validation record | Marketplace | planned | reviewers | Marketplace, EMR admin | S25.04 |
| 10 | Signal / event (id, type, source, subject, trigger, data refs, package@version, provenance, consent, status; idempotent) | EMR (producer) | none | EMR rule runtime, Cohort | CIO, PHR, VCC | S28.04 |
| 11 | Interop registry entry (source config, profile, terminology, mapping) | Marketplace content; shared engine | none | EMR, admins, publishers | all apps | S27.01, S27.08 |
| 12 | Tool (name, JSON input and output schema, kind read / propose / run / write, mode list; one envelope: `status`, `source` (`llm` or `library`), `result`, `basis`, `unmatched`, `warnings`, `open_in`) | CIO (`src/envelope.js`, `src/tools.js`, `src/tool-catalog.js` in `Vibe-Rounds---CIO`) | draft, built in CIO rows 0.7 and 0.8 (catalog of 18 tools, no handlers yet); no other repo uses it | CIO (calls EMR, Cohort, Case, VCF, Marketplace) | CIO page, CIO orchestrator; an MCP wrapper later | CIO plan rows 1.* to 5.* |

**Version rule (until S27.13 writes the policy):** a released file never changes; a change is a new version; old versions keep reading; a breaking change needs a new major version and a migration note.
