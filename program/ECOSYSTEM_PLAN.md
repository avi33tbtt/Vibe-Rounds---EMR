# Vibe Rounds ecosystem: consolidated audit, target architecture and re-sequenced tracker proposal

> **STATUS: ADOPTED 2026-12-14 on the owner's go-ahead, with the changes listed in `ORDER.md` ("Deviations"). Applied to the tracker as milestones M0 and M10 to M17 and stages S26 to S33. This file is the reasoning and audit; the live order is `ORDER.md`, the live rows are in `plan/` and `tracker/`. Task IDs in section 9 were renumbered when applied (see the W numbers in the new plan files).**
> Prepared 2026-12-14 from a read-only clone of the live repos (shallow clones, `main`) and the four briefs in this conversation.
> **Synthetic data only. Not for clinical use.**
> Every statement below is tagged: **[V]** verified in the live repo, **[P]** planned in a live tracker/doc, **[N]** newly proposed in this conversation (not approved), **[?]** needs an owner decision.

---

## 0. How to use this file

1. You review sections 1 to 8 and answer the decisions in section 7.
2. After your answers, I apply section 9 (tracker changes) to the real repos, one repo and one task batch at a time, each as a small commit, using the existing `do next` rules in `program/README.md`.
3. Nothing is implemented. Only trackers and docs are touched, and only after you say go.

Inputs treated as architecture input, not as approved instructions:

| Input | Short name here |
|---|---|
| Ecosystem tracker brief (8 repos, CIP, PHR, VCF, contracts, safety) | **Brief-E** |
| CIO build plan (Case Better, Data Better, Infrastructure Better) | **Brief-C** |
| Governed clinical rules and agentic packages proposal | **Brief-R** |
| Interoperability and dependency independence proposal | **Brief-I** |
| Three-flow explanation (intelligence / execution / app-to-app) and ChatGPT review | **Note-F**, **Note-G** |

---

## 1. Audit: what actually exists (repo by repo)

### 1.1 Repository map (all verified to exist)

| # | Repo | URL | Real state |
|---|---|---|---|
| 1 | EMR + **programme hub** | `Vibe-Rounds---EMR` | **[V]** Working prototype (Node 22, Express 5, PostgreSQL). Holds `program/` tracker. |
| 2 | VCF | `VibeRounds-Context-Forms---VCF` | **[V]** 163 files. Demo-feature-complete. SDC forms + suggest/prefill/extract + admin-activated relations. Release blocked on owner clinical review (S5.02, T-111). |
| 3 | CIP | `Vibe-Rounds-Contextual-Interaction-Platform` | **[V]** **Scaffold only.** 7 architecture docs, 3 draft JSON schemas (`collection-specification`, `collection-task`, `response-envelope`). `src/` and `tests/` contain only a README. Its own roadmap Phase 0 is partly done, Phases 1+ unchecked. README says no chatbot, connector, EMR integration or auth exists. |
| 4 | PHR | `Vibe-Rounds---PHR` | **[V]** **Only a `LICENSE` file.** No design, no code. |
| 5 | Case Analytics | `VibeRounds-Case-Based-Clinical-Analytics-App` | **[V]** Working prototype, 471 files. Reads EMR feed tables; installs pathways/analytics from Marketplace (S3.10). Has own `/api/ehr/*` FHIR-server connector (to be proven, S19.05). |
| 6 | Cohort Analytics | `VibeRounds-Clinical-Analytics-App` | **[V]** Working prototype, 193 files. Same feed; module install (S3.11); `knowledge.js` has `fhirConnect`. |
| 7 | VCC | **`VibeRounds-Clinical-Connectome-VCC-FHIR`** | **[V]** Read-only connectome + explorer (list, market view, Cytoscape graph). 38 selftests. EMR no longer calls it (S6.21); VCC-side signal retirement pending (S6.22). |
| 8 | Marketplace | `Vibe-Rounds---Marketplace` | **[V]** 289 files. Format `ccis-market/1` (`index.json`, checksum-pinned `artefacts/`), plus `fhir/` (DM2/HTN/CKD copies with manifest), `packs/`, `encyclopedia/`, `slices`, `trusted-keys.json` (one ed25519 key present). 8-layer validation record per entry. All content `draft`, nothing clinically reviewed. |

**Not in the "eight" but they exist and are referenced in live docs [V]:** `Vibe-Rounds---CCIS`, `Vibe-Rounds---Clinical-Intelligence-Studio`, `Vibe-Rounds---EMR-Enhancer-App` (Marketplace README and CIP README still call these the publisher/consumers), and a private `Clinical-Intelligence-Lab` (course/learning material, unrelated to runtime). **[?] D-N1: label the CCIS trio legacy/upstream.**

**Repo-name error in both briefs:** Brief-E and Brief-C list VCC as `Vibe-Rounds-Clinical-Connectome-VCC-FHIR`. That URL returns 404. The real one is `VibeRounds-Clinical-Connectome-VCC-FHIR` (no hyphen after "Vibe"). The EMR `MASTER_PLAN.md` already has the correct one.

### 1.2 Programme tracker reality (EMR `program/`)

**[V]** The EMR tracker is large, disciplined and mostly self-consistent. Current shape:

| Milestone | Gate | Done/Total | Notes |
|---|---|---|---|
| M1 Trusted base + Marketplace tab | Install/uninstall from EMR tab | 3/9 | **NEXT = W06 (S18.03)**; W04, W05 are `[~]` |
| M2 Connect any FHIR EMR | Our EMR and stock HAPI connect the same way | 0/8 | S19.03 to S19.09 |
| M3 Standard shapes (SDC, CDS Hooks, one recommender) | HAPI and our EMR get same forms and cards | 0/9 | S20 |
| M4 FHIR Studio (inside VCF) | New example shows in EMR | 0/15 | S22 |
| M5 Studio analytics | New disease Studio to EMR to Case/Cohort | 0/11 | S23 |
| M6 Profile packs + EMR features | ABDM / US Core validate; OPD works | 0/16 | S21, S14, S15, S16, S17 |
| M7 Content review, connectome, owner checks | Content reviewed or kept draft | 1/7 | owner-gated |
| M9 Product: publishers, trust, standard library | Anyone publishes; admin trusts | 0/18 | S25, **placed before M8** |
| M8 Release | Others can run it | 0/5 | S24 |

On hold by owner: **S9, S10 (terminology, after 1 Jan 2027), S11**. Decisions E-12 (connect any FHIR EMR, one recommender = VCF, no auto-adapt to uploaded profiles) and E-13 (open Marketplace, publishers, trust) are the current direction.

### 1.3 Tracker drift found (the real "source of truth" problem)

ChatGPT said `TRACKER.md` shows M1-M9/W06 while a separate S0-S25 model exists. On the live repo the two are **intentionally two coordinate systems** (W-rows = work order, S-rows = stage detail). That part is fine. The real drift is smaller but real:

| # | Drift | Evidence | Fix (docs only) |
|---|---|---|---|
| T1 | README says "six repos" and "`plan/M1.md` to `M8.md`"; reality is 8 repos in play and M9 exists | `program/README.md`, `MASTER_PLAN.md` section 2 | Add repo map (Brief-E 1.1); update file list |
| T2 | `AUDIT_2026-12-14.md` says "W01 to W42"; tracker now goes to W88 and the audit's "Suggested order" is superseded | `AUDIT_...md` header | Mark audit as snapshot |
| T3 | `STAGES.md` says "work order is the list above" but no list is above | `plan/STAGES.md` | Replace with a W-to-S mapping table |
| T4 | W numbers are not monotonic in file order (W43 after W10, W44 before W45, W22 after M2) | `plan/M2.md`, `M6.md` | Keep IDs (they are references); add "order" column or an ORDER.md |
| T5 | S25 shows 17 rows, M9 shows 18 (includes test stop T10) | `STAGES.md`, `TRACKER.md` | Note only |
| T6 | `STACK_ARCHITECTURE.md` and `MASTER_PLAN.md` flow diagrams still describe the pre-E-12 feed (`fhir_*_emr`); a banner says so but the text remains | `STACK_ARCHITECTURE.md` top | Rewrite flow section when S19.07 decides the feed |
| T7 | Marketplace README names CCIS / Clinical Intelligence Studio as the publisher; programme says VCF Studio (S22) publishes and relations are written only in the Marketplace (D-11) | Marketplace README vs `MASTER_PLAN.md` D-08, D-11 | Doc fix in Marketplace README |
| T8 | CIP and PHR appear nowhere in the programme tracker. CIP roadmap and PHR (empty) are not linked to W-rows | grep of `program/` | New stages (section 9) |
| T9 | Known failing/flaky items parked in `LATER.md` (Marketplace CI `slice-e2e` fails and blocks later CI steps; VCC selftests fail with a new `analytics-spec` type; timezone-dependent EMR test) | `tracker/LATER.md` | Add a small "trusted base" row group before building on them (see Wave 1) |

**Conclusion:** the tracker does not need to be thrown away. It needs (a) a repo/ownership layer, (b) new stages for work that has no home (CIP, PHR, interoperability layer, rules/agentic packages, CIO, cross-app scenarios), and (c) re-ordering so shared contracts come before the features that would otherwise force rework.

---

## 2. Capability matrix: implemented vs planned vs newly proposed

Legend: **[V]** implemented and in repo (prototype level, mostly `[~]`/synthetic), **[P]** planned in tracker, **[N]** new proposal, **[-]** nothing.

| Capability | State | Where / evidence |
|---|---|---|
| FHIR R4 resource store in EMR, versioned, PostgreSQL | **[V]** | EMR S2, `src/store/` |
| EMR forms from VCF (SDC), prefill/extract | **[V]** | VCF `src/runtime/`, EMR S5/S14 |
| VCF suggests from admin-activated Marketplace relations | **[V]** | VCF README, D-08..D-11 |
| Marketplace checksum-pinned artefacts, 8-layer validation, status field | **[V]** | `index.json`, `scripts/` |
| Marketplace signing / trusted publishers / review record | **[P]** (key file exists, enforcement planned) | S25.04, S25.05, `trusted-keys.json` |
| EMR Marketplace sync (verified cache) | **[V]** `[~]` | S18.02 `market-sync.js` |
| EMR Marketplace tab (install/uninstall) | **[P]** | S18.03 to S18.05 (W06 to W08) |
| Compatibility check before install (runtime capabilities) | **[N]** (only `requires` and `standard` exist) | Brief-R section 5 |
| FHIR read/search + CapabilityStatement in EMR | **[P]** | S19.03 (W09) |
| SMART on FHIR | **[P]** | S19.09 (W43) |
| Stock HAPI as second FHIR source | **[P]** | S19.04 (W10) |
| Capability tiers + vendor test kit | **[P]** | S19.08 (W14) |
| Profile packs (ABDM, US Core) + validation report | **[P]** | S21.01 to S21.04 |
| Terminology service / releases | **[V]** demo subset only; real terminology **on hold** | S10 parked to 2027-01-01 |
| Canonical coding rules | **[V]** | EMR `contracts/coding-rules.json` |
| Value-vs-limit-with-unit rule (e.g. HbA1c threshold) | **[P]** | S20.04b (W16) |
| Rule `when` grammar, one matcher | **[V]** | D-10 |
| CDS Hooks / `$apply` recommender (VCF) | **[P]** | S20.05 (W20) |
| Studio authoring in VCF (elements, pathways, rules) | **[P]** | S22 (M4) |
| Analytics authoring and companions | **[P]** | S23, S25.08 to S25.11 |
| Connectome by publisher, new items | **[P]** | S22.11, S25.12 |
| CIP schemas and docs | **[V]** draft | CIP `contracts/` |
| CIP runtime, connectors, identity, consent | **[-]** | CIP roadmap Phases 1+ unchecked |
| PHR (anything) | **[-]** | LICENSE only |
| EMR inbound submission review queue (from CIP/PHR) | **[-] [N]** | Brief-E 4.1, 4.6 |
| Deterministic clinical-alert engine in EMR (threshold alerts, ack, history) | **[N]** | Brief-R 3.3. **Overlaps E-12 (see 5.1)** |
| Agentic / hybrid packages | **[N]** | Brief-R |
| Signal contract (versioned, idempotent) | **[N]** | Brief-R section 5 |
| Interoperability Registry / Adapters / Conformance / Mapping | **[N]** as a unified layer; **[P]** in pieces (S19, S21, S10, S20.01) | Brief-I |
| CIO (orchestrator, separate repo) | **[N]** | Brief-C (no repo exists yet) |
| CIO "Infrastructure Better" (software/platform evolution) | **[N]**, high risk | Brief-C M7 |
| Contract register (9 contracts, owner, version, tests) | **[N]** | Brief-E section 5 |
| Clinical review names / reviewed status | **[-]** blocked on owner | S5.02, S7.10c, S25.14 |

---

## 3. Consolidated target architecture

### 3.1 One-paragraph statement

**VCF authors reusable clinical intelligence. The Marketplace publishes, governs and distributes it as versioned, signed, reviewed packages. Each application installs only what its runtime can execute and runs it itself. Applications exchange data and workflow events through separate, versioned contracts, mostly standard FHIR/SDC, never through the Marketplace and never by touching each other's databases. An interoperability layer (registry, adapters, conformance engine, mapping engine) keeps the ecosystem standards-enabled but independent of any one hospital, FHIR server, IG or terminology provider. CIO coordinates across applications through authorised APIs. Humans keep clinical authority.**

### 3.2 Answer to your question: install-then-run-in-app, or app-to-app?

**Both, but they are two different flows, and they must stay separate.** (Note-F is correct and consistent with the live architecture.)

| Flow | What moves | Mechanism | Never |
|---|---|---|---|
| **A. Intelligence flow** | definitions: elements, forms, pathways, rules, analytics specs | VCF (author) → review/sign → Marketplace → app installs compatible package | runtime patient data |
| **B. Execution** | nothing moves; the installed definition runs **inside the consuming app** | EMR runs forms/rules; PHR runs monitoring tasks; CIP runs chat collection; Case runs patient analytics; Cohort runs population analytics; VCC draws the graph | execution inside Marketplace or VCF |
| **C. App-to-app** | patient/workflow data and events | versioned APIs/events; FHIR where standard (QuestionnaireResponse, Observation, Task, CarePlan, Provenance) | via Marketplace; direct DB access |

So: **VCF authors and publishes to Marketplace; apps install from Marketplace; each app runs it; and CIP→EMR, EMR→PHR, CIP→PHR, PHR→EMR are flow C** and need their own contracts and review gates.

### 3.3 Layer and ownership table

| Layer | Owns | Does not own |
|---|---|---|
| VCF | authoring, validation, packaging, test cases; recommender (CDS Hooks) | patient record, runtime for other apps, Marketplace |
| Marketplace | publish, discover, version, signing, review state, compatibility metadata, install lists | executing anything, patient data |
| EMR | clinical record, clinician review, acceptance of submissions, alerts, write-back governance | authoring, other apps' storage |
| CIP | channel interaction, collection tasks, consent capture, structured submission | clinical meaning of elements, record acceptance |
| PHR | patient experience, patient-entered data, monitoring, journals | clinician verification |
| Case / Cohort | patient-level / population-level analytics execution | record, authoring |
| VCC | visualisation of relationships and provenance | source of truth, execution |
| Interop layer | source/target capability, conformance, mapping, terminology resolution | clinical logic |
| CIO | plan, retrieve (authorised), coordinate, explain, route to human | duplicating rule engines, bypassing governance, silent write-back |

### 3.4 Package model (one contract, not three)

Brief-R proposes a new JSON contract. The live Marketplace already has a package contract (`ccis-market/1` index entry: `id`, `type`, `version`, `checksum`, `status`, `requires`, `provides`, `references`, `standard`, 8-layer `validation`) and S25.02 already plans a new format version (`publisher`, `review`, `origin`, `companions`). **Recommendation [N]: do not create a parallel schema.** Add to that single v2 format:

- new `type` values: `clinical-rule`, `agentic-workflow`, `hybrid` (alongside existing pathway, contextual-element, analytics-package, analytics-spec, form)
- `runtime` block: required capabilities (`rule-eval`, `event-subscribe`, `scheduled-eval`, `agent-exec`, `analytics-invoke`, `patient-task`, `clinician-alert`, `human-approval`, `audit`)
- `interop` block: required profiles / terminology bindings (ties to Brief-I; lets the installer refuse a package for a system that cannot support it)
- `humanReview` and `safety` blocks (permission class: read / evaluate / alert / task / patient-message / record-write / order; default deny above "alert")
- `testCases` (machine readable) and `intendedUse`
- review state kept **separate** from technical validation (already the design in S25.04)

### 3.5 Interoperability layer: four functional parts (your recommendation, accepted)

| Part | Purpose | What already exists to reuse |
|---|---|---|
| **Registry** | version-controlled declarations of FHIR versions, profiles, IGs, terminologies, ValueSets, mappings, per-source config | S19.08 tiers, S21 pack format, EMR `coding-rules.json`, Marketplace `fhir/manifest.json`, VCF `mappings/`, terminology demo subsets |
| **Adapters** | connect to a source/target (EMR, HAPI, hospital FHIR, partial APIs), auth, capability discovery | S19.03 CapabilityStatement, S19.05 Case/Cohort connectors, S19.09 SMART |
| **Conformance engine** | validate inbound/outbound against the applicable profile; report unsupported | S21.02 validation report (**this is the seed; generalise it**) |
| **Mapping engine** | source-specific to canonical and back; preserve original; report lossy/ambiguous | EMR coding rules, S20.01 standard-shape mapping, `mapResource` in feed |

**Where it lives [?] D-N6 (my recommendation):** *content* (profiles, ValueSets, maps, per-source configs) is versioned and signed as **Marketplace artefact types** (`interop-profile`, `terminology-map`, `source-config`); *engines* are small shared modules **vendored with a pin** into each app (the pattern the programme already uses for `vendor/vcc-market`). No new service until a second consumer demands one. This avoids another repository and reuses trust/signing from S25.

### 3.6 CIO

Brief-C defines a separate repo with M0 to M11. Fit with the programme: CIO is a **client** of authorised APIs. It cannot be built meaningfully before there are stable APIs: EMR FHIR read (S19.03), auth (S19.09), recommender (S20.05), Case invocation, package catalogue (S18/S25). Therefore CIO is **late**. Its read-only phase (Brief-C M1) can start after M2/M3 gates. "Infrastructure Better" (autonomous software/platform change) is deferred and stays advisory-only.

---

## 4. Contract register (needed before most new work)

Brief-E section 5 lists nine contracts. Today most exist only implicitly. Proposed single register `program/CONTRACTS.md` **[N]**, one row each: canonical owner, schema+version, compatibility policy, producers/consumers, examples, contract tests, migration.

| # | Contract | Canonical owner (proposed) | Exists today? |
|---|---|---|---|
| 1 | Clinical data (FHIR R4 subset, coding, provenance) | EMR (`contracts/`) | **[V]** partial (`integration.md`, fixtures) |
| 2 | Contextual element | Marketplace (schema) / VCF (authoring) | **[V]** |
| 3 | Pathway / trajectory | Marketplace | **[V]** |
| 4 | Interaction (task, session, channel, consent) | CIP | **[V]** draft schemas |
| 5 | Submission (structured response + provenance + review state) | **EMR inbound** and CIP envelope | **[N]** (CIP `response-envelope` is the start) |
| 6 | Analytics specification | Marketplace | **[V]** `analytics-spec` type (VCC reader does not know it yet, see LATER) |
| 7 | Recommendation (CDS card, rationale, evidence) | VCF | **[P]** S20.05 |
| 8 | Package (publisher, version, deps, runtime, signature, review) | Marketplace | **[V]** v1, **[P]** v2 (S25.02) |
| 9 | Feedback / validation record | Marketplace | **[P]** S25.04 |
| 10 | **Signal / event** (versioned, idempotent) | EMR (producer) + consumers | **[N]** Brief-R |
| 11 | **Interop registry entry** (profile, terminology, source config) | Marketplace content / shared engine | **[N]** Brief-I |

---

## 5. Overlaps and contradictions (must be resolved, not worked around)

### 5.1 Rules in the EMR vs "one recommender = VCF" (E-12) and "remove the EMR's own engine" (W21)

- Brief-R wants the EMR to be a deterministic rule runtime (threshold alerts, ack, history).
- E-12 and S20.05/S20.07 say VCF is the only recommender and the EMR's engine is **removed**.
- These are **different jobs**: *recommend what to capture or follow* (suggestion; VCF) vs *monitor a measured value and raise an alert* (signal; EMR). But today the "signals" relation (D-10, `when` grammar, one matcher) and S20.04b (value vs limit with unit, the HbA1c case) already cover the rule *syntax*.
- **[?] D-N4:** confirm the split: **definition and grammar = Marketplace/VCF, evaluation of alert rules = EMR (patient-level, with a vendored matcher pinned)**, while form/pathway suggestion stays VCF-only. If you reject it, deterministic alerts must be served by VCF through CDS Hooks instead, and the EMR keeps no engine.

### 5.2 Brief-I "map source to canonical" vs E-12 "automatic adaptation to an uploaded profile is out of scope"

Not a true conflict if the mapping engine is **configured and governed** (a human-reviewed mapping per source), and only a *validation report* is automatic. **[?] D-N7: confirm "configured mappings yes, auto-learned mappings no".**

### 5.3 Brief-I terminology services vs S10 (terminology) on hold until 2027-01-01 and SNOMED licence limits

Terminology resolution cannot be built as a real service now. Plan it with the existing demo subsets and mark real-release loading as blocked by S10. **[?] D-N10.**

### 5.4 Two formats in the Marketplace

`ccis-market/1` (CCIS-published artefacts) and `fhir/` (copied from Case/Cohort) coexist; S20.01 is the design note that decides how items map to SDC/PlanDefinition. The package-contract extension (3.4) must wait for S20.01 or both will be redone. This is the main reason **S20.01 and S25.01 should be answered together, early**.

### 5.5 Publisher identity

Marketplace docs say CCIS/Studio publishes; programme says VCF Studio (S22) publishes. Resolve with D-N1 and fix docs (T7).

### 5.6 CIP and PHR already assume an "EMR Enhancer" and "CCIS" world

CIP docs reference EMR Enhancer and CCIS as the neighbours. Update to the current EMR/VCF/Marketplace names when contracts are reviewed.

### 5.7 Duplication risk

New brief tasks overlap existing rows. They **must be merged, not added**:

| Brief item | Already covered by |
|---|---|
| FHIR profile/IG validation | S21.02 (validation report), S21.03/04 |
| Capability discovery per source | S19.03 CapabilityStatement, S19.08 tiers |
| Multi-source connectors | S19.05, S19.04 (HAPI), S19.06 |
| Threshold rule with unit | S20.04b |
| Authoring rules in screens | S22.06 to S22.08 |
| Publish to Marketplace | S22.09, S25.* |
| Publisher trust, signing, review | S25.04 to S25.07 |
| Linked analytics | S25.08 to S25.11 |
| Audit trail | EMR already audits; SECURITY_REVIEW_S8_14 findings 3 to 19 open |
| Package install gate | S18.03/S18.04 plus S25.06 |

### 5.8 Safety items that cut across everything (Brief-E 6, Brief-R 6, Brief-C 10)

No autonomous diagnosis/order/prescription/silent write-back; no unsigned or integrity-failed package executes; clinical validation never claimed from synthetic tests; fail safe. These become **acceptance criteria on every new row**, not a separate late stage. Security findings 3 to 19 (`SECURITY_REVIEW_S8_14.md`) remain open and gate any non-loopback exposure of new services.

---

## 6. Dependency map

```
                        [Owner decisions D-N1..N13, S20.01, S25.01, S18.05]
                                         |
        +--------------------------------+---------------------------------+
        v                                                                  v
 [Tracker reconcile + CONTRACTS.md]                                 [M1 trusted base W04-W08]
        |                                                                  |
        |                       +------------------------------------------+
        v                       v
 [Package format v2 (S25.02-05)] <--- needs S20.01 design note
        |                       |
        |                       v
        |             [M2 Connect any FHIR: S19.03 read layer, S19.09 SMART, HAPI, tiers]
        |                       |  (= Adapter + CapabilityStatement + 2nd source)
        |                       v
        |             [Interop Registry v0 + Conformance v0 (S21.02) + Mapping v0]
        |                       |
        |                       v
        |             [M3 SDC + CDS Hooks + one recommender (S20)]
        |                       |
        |      >>> DEMO 1: same package, two FHIR systems (EMR + HAPI), different profiles <<<
        |                       |
        v                       v
 [Trust/sign/review (M9 core)]  [Signal contract + deterministic rule runtime in EMR]
        |                       |
        v                       v
 [Studio authoring M4/M5]       [EMR submission inbox (review queue)]
        |                       |            \
        |                       v             v
        |                [CIP MVP -> EMR]  [PHR MVP (SMART app) <-> EMR]
        |                       \             /
        |                        v           v
        |                  [CIP <-> PHR, monitoring framework, sleep as example]
        v                               |
 [Case/Cohort companions]               v
        \                        [CIO read-only M1 (Brief-C)]
         \                              |
          +---------------> [Hybrid/agentic packages, Scenarios A-D, validation] -> [Release M8]
```

**Critical path:** decisions → package format v2 → M2 (FHIR read + SMART + HAPI) → interop v0 → M3 → *Demo 1* → rule/signal runtime → submission inbox → CIP/PHR MVP → CIO read-only → agentic/hybrid → release.

**Key insight:** the flagship demo you want ("same intelligence package on two different hospital systems") is **already the gate of M2 and M3** (our EMR and stock HAPI get the same forms and cards). It only needs two additions to become the Brief-I demo: a second source configured with a *different profile/terminology* (use S21 ABDM vs US Core samples) and the registry/conformance/mapping v0. So Demo 1 can be reached **early and cheaply**, before PHR, CIP, CIO or agents.

---

## 7. Decisions needed from you (batched; my recommendation in each)

| ID | Question | Recommendation |
|---|---|---|
| **D-N1** | Status of `CCIS`, `Clinical-Intelligence-Studio`, `EMR-Enhancer-App`, `Clinical-Intelligence-Lab`? | CCIS/Studio/Enhancer = **legacy/upstream** (read-only, documented). Lab = out of scope. Eight repos + CIO (new) are the programme. |
| **D-N2** | Tracker hierarchy | EMR `program/` = hub for cross-repo contracts, integration, end-to-end acceptance. Each repo keeps its own detailed tracker (CIP roadmap, Case/Cohort trackers). Hub rows use `[repo]` tags as today. |
| **D-N3** | One package contract | Extend Marketplace format to v2 (merge S25.02 with Brief-R fields). No parallel schema. |
| **D-N4** | Where do deterministic alert rules run | EMR (patient-level), grammar/definition from Marketplace/VCF; suggestion stays VCF-only. |
| **D-N5** | CIO repo | New standalone repo, **created only when Wave 7 starts**; read-only first. |
| **D-N6** | Interop layer home | Content = Marketplace artefact types; engines = vendored pinned modules; no new service yet. |
| **D-N7** | Mapping scope | Configured and reviewed mappings only; automatic validation reports; no auto-learning. |
| **D-N8** | PHR scope and stack | Separate app. Natural contract: **PHR is a SMART-on-FHIR patient-scope app** against the EMR FHIR API (S19.03/S19.09). Pick stack (suggest same Node/Express/PostgreSQL for reuse). |
| **D-N9** | First CIP channel | **None** at first: a test chat connector + web chat; no commercial provider until you choose. |
| **D-N10** | Terminology | Use demo subsets now; real releases remain behind S10 (2027). |
| **D-N11** | Clinical reviewers | Name at least one reviewer, or all content stays `draft` and the "standard library" (S25.15) cannot be released. Blocks S5.02, S7.10c, S25.14. |
| **D-N12** | LLM/agent policy | Agents advisory only; no PHI to external LLM without consent step (Case app policy CD-11 extended); provider choice open. |
| **D-N13** | Agentic execution in apps | Agent workflows run only in CIO (advisory); apps run deterministic packages. Agent packages are *distributed* through Marketplace but executed only by a runtime that declares `agent-exec`. |

Existing owner rows that gate this plan and should be answered in the same sitting: **S18.05** (installed-on-first-start), **S20.01** (standard shapes design), **S22.00** (Studio D-22a to d), **S23.00**, **S25.01** (D-25a to h), **S21.01** (pack format), **S15.01/S16.01** (design notes).

---

## 8. Proposed re-sequencing

### 8.1 Principles

1. **Docs, decisions and contracts first** (cheap, unblock everything, prevent rework).
2. **Finish what is in flight** (M1) and make the base trustworthy before building on it.
3. **Format and trust before content producers**: the Marketplace format v2 and signing must precede Studio publishing and any new package type, otherwise content is migrated twice.
4. **Reach Demo 1 (two FHIR systems) early**; it validates the interop layer with almost no new apps.
5. **Foundations before flows**: PHR and CIP get a minimum viable foundation plus contracts and mock counterparts before any "integrated" claim. I will not mark PHR/CIP integrated until a real test passes.
6. **Hard and dependency-heavy last**: agentic/hybrid, CIO, "Infrastructure Better", real terminology, release.
7. **Owner-gated rows batched**, never in the middle of a Claude chain.

### 8.2 Waves (existing W-rows kept; new stages are proposed IDs)

| Wave | Goal | Contents | Gate |
|---|---|---|---|
| **0 Reconcile** (docs only) | one source of truth | S26 rows R.01 to R.05; owner session for D-N1..13 + S20.01 + S25.01 + S18.05 | decisions logged in `DECISIONS.md`; CONTRACTS.md exists |
| **1 Trusted base** | finish M1 | W04, W05 ticks, **W06, W07**, T01, W08; plus small fixes from `LATER.md` that block CI (Marketplace `slice-e2e`, VCC `analytics-spec` reader) | install/uninstall works from the EMR tab; CI fully green |
| **2 Package format and trust core** | no double migration | S25.02 to S25.05 (W73 to W76) merged with Brief-R/I fields (P.02, P.03), runtime-capability check at install (extends S18.03) | old and new items read; tampered/unsigned flagged; incompatible package refused |
| **3 Connect any FHIR (+ interop v0)** | adapters + second source | M2: W09 (S19.03), W43 (S19.09, split), W10, W11, W12, W13, W14, T02; plus I.01 to I.04 (registry v0, adapter interface, conformance v0 = S21.02 pulled forward as W23, source configs) | our EMR and HAPI connect the same way; capability and conformance reported |
| **4 Standard shapes + Demo 1** | one recommender, same package on two systems | M3 (W15 to W21, T03/T04); pull forward S21.01 to S21.04 (W22 to W25: ABDM and US Core packs) to give the two systems *different* profiles; I.05 to I.08 mapping v0, lossy report, demo | **Demo 1:** same package executes on two differently configured FHIR systems with provenance and visible lossy/unsupported reports |
| **5 Signals and rule runtime** | Scenario A | P.04 signal contract, P.05 VCF rule authoring (reuses S20.04b, S22.06 to S22.08), P.06 to P.08 EMR rule runtime, alert store, ack, audit | HbA1c alert end-to-end on synthetic data; every run traceable to package version |
| **6 Studio + analytics + trust UI** | producers and consumers of content | M4 (W44 to W56), M5 (W57 to W66), rest of M9 (W77 to W84), W85 to W88 owner/review items | new disease Studio → Marketplace → EMR → Case/Cohort |
| **7 Inbound channels foundations** | CIP + PHR MVP | EMR submission inbox (E-new); S28 CIP MVP (task lifecycle, mock EMR adapter, test chat connector, submission with provenance, idempotency); S29 PHR MVP (identity, SMART patient app, patient-entered data with provenance, generic monitoring framework) | each app passes its **own** tests against a mock/real EMR contract; only then "integrated" |
| **8 App-to-app flows** | real flows | CIP→EMR review; PHR→EMR review; EMR→PHR approved plans; CIP↔PHR; sleep monitoring as an *example package*; Case/Cohort consuming approved PHR data | Scenario B and sleep example pass end-to-end |
| **9 CIO** | orchestration (read-only first) | new repo; Brief-C M0 to M5 (read-only context, Case Better, Data Better, package discovery) | read-only explanations traceable; no write paths |
| **10 Agentic/hybrid + cross-app validation** | Scenarios C and D | P.09+ agentic/hybrid authoring, execution only in CIO; cohort monitoring; failure/permission/security tests | Scenarios A to D pass; clinical validation shown honestly separate |
| **11 Existing M6/M7 content and EMR features** | can interleave from Wave 4 | W27 to W35 (S14/S15/S16/S17), W36 to W42 | as in tracker |
| **12 Release** | M8 | W67 to W71 plus security findings 3 to 19, deployment, known limits | others can run it |

M6 EMR feature work (W27 to W35) and M7 owner checks do not block the critical path; schedule them in gaps, especially while waiting for owner decisions.

### 8.3 Moves and merges on existing rows

| Existing | Change | Reason |
|---|---|---|
| W73 to W76 (S25.02 to S25.05) | **Move before** M4 (W44+), after W08 | Studio publishes (W53) would otherwise create v1 content |
| W22 to W26 (S21 packs) | **W22 to W25 move forward** into Wave 4; W26 stays later | need two different profiles for Demo 1; W23 is the conformance seed |
| W15 (S20.01) with W72 (S25.01) and W44 (S22.00) | Answer **together**, one owner session | all three change the same package shapes |
| W21 (remove EMR engine) | Annotate: keep a pinned matcher for alert rules **if D-N4 = EMR** | avoids deleting what Wave 5 needs |
| W13 (retire `fhir_*` feed) | Unchanged but note that Case/Cohort companions (W81, W82) assume ingest, not feed | order dependency |
| S25.13 AI draft factory (W84) | Stays late; agentic packages reuse its `origin: ai-draft` rule | consistency |
| W43 (SMART) | **Split now** and schedule right after W09 | PHR, CIP and CIO all need auth |
| W40 (visual graph ticks), W41, W42 | No change | owner/browser |
| `LATER.md` CI failures | Promote two items to real rows in Wave 1 | CI must not stop before `check-market.js` |

---

## 9. Proposed tracker changes, repository by repository

All new rows follow existing conventions: size S, a "Done when" acceptance line, a `[repo]` tag, status `[ ]`. IDs are **tentative**; numbering follows the next free stage numbers (S26+). Every row carries the safety acceptance from 5.8 where relevant. Rows marked **(merge)** extend an existing row instead of adding a duplicate.

### 9.1 EMR programme hub (`program/`)

| ID | Task | Depends | Done when |
|---|---|---|---|
| S26.R.01 | Repo map in `README.md`/`MASTER_PLAN.md` (8 repos + CIO placeholder, roles, owning tracker, legacy trio labelled) | D-N1, D-N2 | map present; VCC URL correct |
| S26.R.02 | Fix drift T1 to T6 (README file list, audit snapshot note, STAGES W-to-S table) | R.01 | `gen_filemap`-style check or manual review passes; no dangling references |
| S26.R.03 | `program/CONTRACTS.md` contract register (section 4) | R.01 | each of 11 contracts has owner/version/policy/consumers; unknown marked `unknown` |
| S26.R.04 | `program/ORDER.md`: the wave plan (section 8) as the single work order, mapping W-rows to waves | owner answers | NEXT in `TRACKER.md` equals first open row of Wave order |
| S26.R.05 | Owner decision batch D-N1..13 recorded in `DECISIONS.md` | owner | all answered or explicitly deferred |
| S26.R.06 | Cross-repo acceptance suite skeleton (Scenario A to D, Demo 1) as test-stop rows | R.03 | scenarios listed with pass criteria; no code |
| (merge) T-rows | Add test stops after each new wave | | follow existing T-row format |

### 9.2 Marketplace

| ID | Task | Depends | Done when |
|---|---|---|---|
| (merge) S25.02 | Format v2: add `type` values `clinical-rule`, `agentic-workflow`, `hybrid`; `runtime`, `interop`, `humanReview`, `safety`, `testCases` blocks; old items still read | D-N3, S20.01 | checker passes old and new; planted fault per new block fails |
| P.03 | Runtime-capability and interop compatibility metadata + declared-apps list | S25.02 | checker refuses a package requiring an undefined capability |
| I.09 | New artefact types `interop-profile`, `terminology-map`, `source-config` (content for the registry) | D-N6 | example for ABDM and US Core validates; signed like other items |
| (merge) S25.04/05 | Review record, signing; **technical review and clinical review as separate fields** | | no item reaches `clinically-reviewed` without named reviewer |
| R.07 | README fix: publisher is VCF Studio; CCIS legacy | D-N1 | docs consistent |
| L.01 | Promote `slice-e2e` CI failure so later CI steps run | | CI reaches `check-market.js` |

### 9.3 VCF

| ID | Task | Depends | Done when |
|---|---|---|---|
| P.05 (merge S22.06 to S22.08, S20.04b) | Author deterministic rule (threshold + unit + temporal) with test cases and expected outcomes | S20.04b | HbA1c example fires/no-fires in test |
| P.10 | Package validate + export in format v2 | S25.02 | bad package refused in words |
| P.11 | Author `agentic-workflow` / `hybrid` spec (instructions, tools, permissions) as **data only** | Wave 9 start | spec validates; no execution in VCF |
| I.10 | Terminology-aware validation using registry profiles (uses demo subsets) | I.02 | wrong binding refused |
| (merge) S22.* | Studio rows unchanged; only order moves after trust core | | |

### 9.4 EMR (runtime)

| ID | Task | Depends | Done when |
|---|---|---|---|
| (merge) S18.03/04 | Install route also checks `runtime` + `interop` compatibility; blocked or marked unsupported | P.03 | incompatible package cannot be silently installed |
| P.04 | **Signal contract** v1 (id, type, source, subject ref, trigger, data refs, package@version, timestamp, provenance, consent, status) with idempotency key and ordering rule | R.03 | schema + examples + duplicate/retry tests |
| P.06 | Deterministic rule evaluation on new result (pinned matcher) | P.04, D-N4 | HbA1c result above configured threshold produces one alert, not two on replay |
| P.07 | Alert history, acknowledgement, clinician action with provenance; never writes to the record silently | P.06 | permission tests: viewer cannot ack; audit row per action |
| E.01 | **Submission inbox**: receive structured submissions (CIP, PHR) as held, unverified, with source, consent, channel, timestamp; accept/reject by clinician | contract 5, S19.09 | patient-entered data never appears as verified until accepted |
| E.02 | Publish approved plans/tasks as FHIR `CarePlan`/`Task` for PHR | S19.03, S19.09 | PHR test client reads only its patient |
| I.04 | Conformance v0 on every inbound/outbound (reuse S21.02) | S21.02 | bad Bundle refused with reason per target |
| (merge) S19.03/09 | CapabilityStatement declares supported packages' runtime capabilities | | |

### 9.5 Case Analytics and Cohort Analytics

| ID | Task | Depends | Done when |
|---|---|---|---|
| (merge) S19.05 | Both prove connectors against HAPI and EMR | | same counts |
| A.01 | Return structured findings with input provenance, package@version, limitations, timestamp (API shape CIO and EMR can consume) | R.03 | schema + test |
| A.02 | Consume approved PHR monitoring data through the canonical contract, not a private path | PHR MVP, E.01 | accepted-only data used; unverified excluded by default |
| (merge) S25.10/11 | Companions install | | |
| A.03 | Cohort: population-signal output kept separate from patient-level alerts | P.04 | no patient identifiers in population signal |

### 9.6 VCC

| ID | Task | Depends | Done when |
|---|---|---|---|
| L.02 | Teach reader the `analytics-spec` type (from LATER) | | 38 selftests pass with Marketplace clone |
| (merge) S22.11, S25.12 | New items, publisher filter | | |
| V.01 | Show rule/agent/hybrid packages, runtime capabilities, review vs technical status | P.02 | browser check; read-only |
| V.02 | Show interop sources/profiles/mappings and their relationships to packages | I.09 | browser check |

### 9.7 CIP (own tracker; hub tracks contracts and acceptance only)

| ID | Task | Depends | Done when |
|---|---|---|---|
| C.00 | Update docs to current repo names; agree identifiers and versioning with EMR/VCF (CIP roadmap Phase 0 open items) | R.03 | boxes ticked in CIP roadmap |
| C.01 | Task lifecycle state machine + audit events + idempotency (CIP Phase 1) | C.00 | create/progress/cancel/expire tests with synthetic data |
| C.02 | Consume element and pathway definitions from an installed package (read from Marketplace cache, not from EMR DB) | S25.02, C.01 | collection plan from a pathway |
| C.03 | Test chat connector (channel-neutral interface; no vendor) | D-N9 | multi-turn test conversation completes |
| C.04 | Identity linking and consent capture, uncertain matches fail safe | C.03 | wrong/ambiguous identity does not submit |
| C.05 | Free text to structured value with confidence and clarification | C.03 | low confidence asks again |
| C.06 | Submission to EMR inbox as QuestionnaireResponse (+ Provenance) via SDC `$extract` path where possible | E.01, S20.04 | submission arrives held; replay is a no-op |
| C.07 | Retry, dead-letter, delivery status | C.06 | failure and duplicate tests |

### 9.8 PHR (own repo; currently empty)

| ID | Task | Depends | Done when |
|---|---|---|---|
| H.00 | Scope/design note: separate app, identity, auth, access model, stack (D-N8) | owner | note + decision recorded |
| H.01 | Scaffold: app skeleton, auth, patient isolation tests | H.00 | one patient cannot read another |
| H.02 | PHR-EMR identity linkage and safe matching | S19.09, H.01 | unmatched stays unlinked |
| H.03 | Consume installed pathway/elements; render task list | S25.02 | package-driven tasks appear |
| H.04 | Patient-entered data model with source and verification status | H.01 | entered data labelled patient-reported |
| H.05 | Generic monitoring/journal framework (not sleep-specific) | H.03, H.04 | any package defines a journal |
| H.06 | Submission to EMR inbox with consent and selective sharing | E.01 | held until clinician accepts |
| H.07 | Reminders and completion/missing-data handling | H.05 | reminder test |
| H.08 | **Sleep monitoring as an example package** (VCF authored → Marketplace → PHR) | H.05, P.10 | no sleep code in PHR core |

### 9.9 Interoperability layer (cross-repo stage S27; mostly extends S19/S21)

| ID | Task | Owner repo | Depends | Done when |
|---|---|---|---|---|
| I.01 | Design note: registry, adapters, conformance, mapping, canonical contracts, versioning/migration, what is NOT claimed | hub | D-N6, D-N7 | owner reviewed |
| I.02 | Registry v0: source config files (FHIR version, profiles, terminology, capabilities, auth type), version-controlled | EMR/shared | S19.08 | two sources described; schema validated |
| I.03 | Adapter interface and two adapters (our EMR, HAPI), capability discovery | EMR, Case, Cohort | S19.03, S19.04 | same canonical output from both |
| I.04 | Conformance engine v0 (generalise S21.02: per-source, inbound/outbound) | EMR | S21.02 | unsupported/ambiguous reported, not guessed |
| I.05 | Canonical clinical contract + terminology bindings (start from EMR `coding-rules.json`) | hub | R.03 | doc + schema |
| I.06 | Mapping engine v0: source→canonical→target, keeps original coding and provenance, emits lossy report | shared | I.04, I.05 | lossy case visible in output |
| I.07 | Terminology resolution using demo subsets only | shared | D-N10 | known code resolves, unknown reported |
| I.08 | **Demo 1:** two FHIR systems with different profiles/terminology, same package executes on both | hub | Waves 3, 4 | recorded run, source provenance preserved, outbound validated per target |
| I.11 | Versioning and migration policy for mappings, profiles, contracts | hub | I.01 | policy doc |
| I.12 | Provider-switch test: replace HAPI config with another server without code change | hub | I.08 | config-only change passes |

### 9.10 CIO (new repo, Wave 9)

Use Brief-C M0 to M5 as the CIO repo's own tracker. Hub rows only:

| ID | Task | Done when |
|---|---|---|
| O.00 | Create repo `Vibe-Rounds---CIO` and scaffold, only after Wave 8 gate and D-N5 | repo exists with architecture doc |
| O.01 | Read-only context retrieval via authorised EMR FHIR API | traceable read, no write paths |
| O.02 | Package discovery and capability matching from Marketplace | lists compatible packages |
| O.03 | Case Better read-only explanation using Case Analytics findings | provenance and uncertainty shown |
| O.04 | Data Better: route a collection request to CIP or PHR after human approval | no direct DB or EMR write |
| O.05 | Human review points and decision log | every output reviewable |
| Deferred | Brief-C M6/M7 (Infrastructure Better), M9/M10 research workflows | not scheduled; advisory-only if ever |

### 9.11 Cross-repo validation (S33, hub)

| ID | Scenario | Pass criteria |
|---|---|---|
| X.A | HbA1c monitoring (Brief-R A) | author → publish → install → result → alert → ack → audit trail names package version |
| X.B | Missing data (Brief-R B) | EMR detects → CIO (or manual) routes → CIP/PHR collects → inbox → accept; consent and source kept |
| X.C | Hybrid (Brief-R C) | rule signal → CIO workflow → Case module → traceable summary → clinician decision recorded |
| X.D | Population (Brief-R D) | cohort package → population signal → report → VCC shows lineage |
| X.E | Demo 1 two-system | as I.08 |
| X.F | Failure suite | incompatible package blocked; unsigned refused; duplicate event; unavailable data; permission denial |
| X.G | Security/privacy | isolation, consent, minimisation; SECURITY_REVIEW findings 3 to 19 answered |

---

## 10. What I recommend NOT starting yet

- Any CIO code or repo (needs stable APIs first).
- Agentic/hybrid execution anywhere (spec authoring only after the rule runtime proves out).
- "Infrastructure Better" (software/platform evolution).
- Real terminology releases (S10 hold, SNOMED licence).
- Any commercial chat provider.
- Marking PHR or CIP **integrated** before their own tests pass against the EMR inbox contract.
- Any claim of "clinically reviewed/validated": no reviewer is named yet.

---

## 11. Risks and honest limits of this audit

- Clones were shallow (`--depth 1`; EMR depth 50). I read trackers, READMEs, contracts and structure; I did **not** run any test suite or read all source. Statements about code are from docs unless tagged **[V]** with a file.
- Marketplace signing: `trusted-keys.json` exists with one key; I did not verify signing code. S25.05 treats it as planned.
- I have not read all eight `ARCHITECTURE.md` files line by line, nor `PARKED.md` in full (22 KB). Section 9 will be re-checked against each repo's own tracker before any push to avoid duplicates.
- IDs in section 9 are tentative and will be renumbered to the next free S-numbers when applied.

---

## 12. Next step after your review

1. You answer section 7 (even "defer" is fine for some).
2. I apply, in this order and one commit per batch: **hub docs (S26)** → **Marketplace format notes** → **row additions and re-ordering in `program/plan/*.md`, `tracker/*.md`, `TRACKER.md` NEXT/counts/log** → **CIP, PHR, Case, Cohort, VCF, VCC repo tracker additions**.
3. After each batch I stop and ask "Do next?" per the programme protocol.
