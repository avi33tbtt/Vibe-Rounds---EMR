# Stages S26 to S33: ecosystem consolidation (CIP, PHR, interoperability layer, rules and agentic packages, CIO)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Added 2026-12-14. Full plan, audit and reasoning: `../ECOSYSTEM_PLAN.md`. Order: `../ORDER.md`. Contracts: `../CONTRACTS.md`.

**Aim.** One coherent ecosystem: VCF authors, the Marketplace governs and distributes, each app installs and runs what it supports, apps exchange data through separate versioned contracts, an interoperability layer keeps the stack independent of any one FHIR server, and the CIO coordinates read only at first. Humans keep clinical authority.

**Three flows (keep them apart).** (A) Intelligence: VCF to review to Marketplace to app install. (B) Execution: the installed definition runs inside the consuming app. (C) App to app: CIP to EMR, EMR to PHR, PHR to EMR, CIP to PHR, EMR to Case and Cohort, through APIs and FHIR, never through the Marketplace and never by touching another app's database.

**Decisions (owner go-ahead 2026-12-14 on the plan as written; change on request)**
- D-26a: Status of other repos: `Vibe-Rounds---CCIS`, `Vibe-Rounds---Clinical-Intelligence-Studio`, `Vibe-Rounds---EMR-Enhancer-App` are legacy/upstream (read only, documented); `Clinical-Intelligence-Lab` is out of scope. The programme is the eight repos plus the CIO (new). **Adopted.**
- D-26b: Tracker hierarchy: the EMR `program/` is the hub for cross-repo contracts, integration and end-to-end acceptance; each repo keeps its own detailed tracker (CIP roadmap, Case, Cohort, CIO). **Adopted.**
- D-26c: One package contract: extend the Marketplace format to v2 (S25.02) with the new types and blocks; no parallel schema. **Adopted; confirmed at S28.00.**
- D-26d: Alert rules (monitor a value, raise an alert) are evaluated in the EMR with a pinned matcher; the definition and `when` grammar come from Marketplace and VCF; suggesting forms and pathways stays VCF only (E-12). If rejected, alerts go through VCF CDS Hooks and the EMR keeps no engine. **Adopted; confirmed at S28.00.**
- D-26e: CIO is a new standalone repo created at S32.01 (after M15), read only first; "Infrastructure Better" (software evolution) is not scheduled. **Adopted.**
- D-26f: Interop layer home: registry content is versioned and signed as Marketplace artefact types; engines are small shared modules vendored with a pin (the existing pattern); no new service until a second consumer needs one. **Adopted; confirmed at S27.01.**
- D-26g: Mapping scope: configured and reviewed mappings only; validation reports are automatic; nothing is learned automatically (fits E-12). **Adopted.**
- D-26h: PHR is a separate app and a SMART patient-scope client of the EMR FHIR API; its stack is chosen at S30.00. **Open (stack).**
- D-26i: First CIP channel: none; a test chat connector and web chat; no commercial provider until the owner chooses. **Adopted.**
- D-26j: Terminology: demo subsets now; real releases stay behind S10 (after 2027-01-01) and the SNOMED CT licence. **Adopted.**
- D-26k: Clinical reviewers: at least one named reviewer is needed for anything to become `reviewed` (S5.02, S7.10c, S25.14); until then all content stays draft and S25.15 cannot release. **Open (owner must name).**
- D-26l: LLM and agents are advisory only; no patient data goes to an external LLM without the consent step of the Case app policy CD-11, extended to the new apps. **Adopted.**
- D-26m: Agent workflows run only in the CIO and are advisory; apps run deterministic packages; Marketplace distributes agent packages but only a runtime declaring `agent-exec` may run them. **Adopted.**

**Safety rules for every row in S26 to S33**
- No autonomous diagnosis, prescription, order, treatment change or silent record write. An alert, a recommendation and a verified fact are shown as different things.
- Patient-entered and AI-extracted data stay unverified until a clinician accepts them through the EMR.
- No package that is unsigned, integrity-failed, or needs a capability the app lacks is installed or run; refusals say why in words.
- Fail safe when data or a runtime capability is missing. Dedupe events (idempotency key); log every run with package version and input provenance.
- Technical testing, clinical review and clinical validation are three separate facts. Synthetic tests never count as clinical validation.
- PHR and CIP are not marked "integrated" until their own tests pass against the real EMR contract.
- Do not duplicate existing rows: S19 (adapters, tiers), S21 (packs, validation), S20.04b (value rule), S22 (Studio), S25 (trust) are extended, not repeated.

**Rows moved from other milestones (IDs unchanged)**
W15 (S20.01) M3 to M0; W72 (S25.01) M9 to M0; W73 to W77 (S25.02 to S25.06) M9 to M10; W22 to W25 (S21.01 to S21.04) M6 to M11.
