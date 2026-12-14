# Master plan: VibeRounds FHIR stack
> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

## 1. Goal
The EMR records coded FHIR data, gets form suggestions from VCF and signals from VCC-FHIR, and feeds both analytics apps. The Marketplace holds pathways, encyclopedia and analytics modules.

**Required end result:** the user can browse the Connectome (VCC) visually in a UI: a graph of concepts, relationships, pathways and analytics (stage S8, rows S8.01 to S8.09).

## 2. Repositories
| Short | Repo | Role |
|---|---|---|
| EMR | https://github.com/avi33tbtt/Vibe-Rounds---EMR | System of record; hosts this programme |
| VCF | https://github.com/avi33tbtt/VibeRounds-Context-Forms---VCF | Context forms |
| VCC | https://github.com/avi33tbtt/VibeRounds-Clinical-Connectome-VCC-FHIR | Knowledge and signals |
| Case | https://github.com/avi33tbtt/VibeRounds-Case-Based-Clinical-Analytics-App | Case analytics; schema and UI standard |
| Cohort | https://github.com/avi33tbtt/VibeRounds-Clinical-Analytics-App | Cohort analytics |
| Market | https://github.com/avi33tbtt/Vibe-Rounds---Marketplace | Shared knowledge content |
| CIP | https://github.com/avi33tbtt/Vibe-Rounds-Contextual-Interaction-Platform | Chat and channel collection into structured submissions. Scaffold only (docs, 3 draft schemas); own roadmap; plan S29 |
| PHR | https://github.com/avi33tbtt/Vibe-Rounds---PHR | Separate patient app. Empty (LICENSE only); plan S30 |
| CIO | not created yet | Orchestrator, read only first; created at S32.01 |

Legacy or upstream, read only: `Vibe-Rounds---CCIS`, `Vibe-Rounds---Clinical-Intelligence-Studio`, `Vibe-Rounds---EMR-Enhancer-App` (D-26a). Each repo keeps its own detailed tracker; this programme tracks cross-repo contracts, integration and end-to-end acceptance. Consolidated plan: `ECOSYSTEM_PLAN.md`.

## 3. Data flow
```
             Marketplace (pathways, encyclopedia, analytics modules)
               |              |                    |
               v              v                    v
 user --> EMR --context--> VCF (forms)      Case + Cohort analytics
           |  <--answers--                         ^
           |  --context--> VCC (signals)           |
           +------ de-identified feed fhir_*_emr --+
```
Only the EMR writes clinical records. VCF and VCC suggest. If any service is down, the EMR still records.

## 4. Decisions (row S0.09: all seven Confirmed by the owner on 2026-12-08)
| ID | Decision | EMR PLAN id | Status |
|---|---|---|---|
| D-01 | EMR is a new app, not a converted EMR Enhancer | E-01 | Confirmed |
| D-02 | Vitals: LOINC first, SNOMED CT second | E-04 | Confirmed |
| D-03 | Drug allergy RxNorm; other allergies SNOMED CT | E-05 | Confirmed |
| D-04 | One database: private `emr` schema plus de-identified feed | E-07, E-08 | Confirmed |
| D-05 | The EMR uses VCF SDC forms although Encyclopedia D2 says external EMRs get none | Open question 5 | Confirmed |
| D-06 | VCC order changes: signals (S6) before the visual explorer (S8). This reverses VCC V-017 | new | Confirmed |
| D-07 | No ICD data entry; add a reviewed export crosswalk only if national reporting needs it | E-06 | Confirmed |
| D-08 | Roles of the parts (owner, 2026-12-10): EMR records; Case and Cohort analyse and can install extra items from the Marketplace; the connectome explorer browses the Marketplace; CCIS builds analytics; the Marketplace publishes analytics and relations; VCC lets each installation choose which relations and slices drive its EMR signals (choosing, not authoring). Details of where the choice is stored and who changes it are settled in D-09 | new | Confirmed |
| D-09 | Installation setup (owner, 2026-12-10): it only chooses among published relations and slices, never authoring; stored in VCC, one record per installation, and the EMR asks VCC for signals under it; only an admin changes it, audited; the Case and Cohort install lists stay separate; nothing is on until chosen | new | Confirmed |
| D-10 | Relation conditions (owner, 2026-12-10, S5.09a, option 1): the Market relation format and the slice carry the `when` conditions of a `signals` relation (recency, form-completed; VCF's closed grammar restated). The trigger code is the anchor code of the `from` element. One matcher judges them; VCF keeps no relationship content. Chosen as Claude recommended | S5.09a | Confirmed |
| D-11 | VCF relationships (owner, 2026-12-10, S5.09d4b, option 1): VCF's screens and routes for writing and reviewing relationships are removed; relations are written and reviewed only in the Marketplace | D-08, D-10 | Confirmed |

Coding rule: SNOMED CT for everything except LOINC for labs and RxNorm for drugs.

## 5. Stages
| Stage | What | Needs |
|---|---|---|
| S0 | Baseline: prove what exists, decide what is open | nothing |
| S1 | Shared contracts and scaffold | S0 |
| S2 | EMR core and terminology | S1 |
| S3 | Feed to the two analytics apps | S2 |
| S4 | EMR clinical screens | S3 |
| S5 | Forms from VCF | S1, S4 |
| S6 | Signals from VCC-FHIR | S1, S4 |
| S7 | Marketplace: pathways, encyclopedia, analytics modules | S5, S6 |
| S8 | Visual Connectome explorer, interoperability, hardening, release | S7 |

S5 and S6 do not depend on each other. S7 content work (S7.01 to S7.04) may start after S1 if you want a second track.

**Milestones:** M1 (end of S4) EMR to analytics. M2 (end of S6) recommendations back into the EMR. M3 (end of S8) visual Connectome browsing and released demo.

## 6. Risks
| Risk | Response |
|---|---|
| Built-but-untested work hides failures | S0 comes first |
| SNOMED CT licence | Demo subsets only until resolved; never commit releases |
| No clinical reviewer, so nothing is `reviewed` | S5.02 and S6.08 need a named person; otherwise demo mode, labelled |
| Three suggestion engines (VCF, VCC, Encyclopedia) | Decide at S7.08 |
| Re-identification through the feed | Allow-list; synthetic data only |
| VCF and VCC have no authentication | Loopback only until S8.07 |
