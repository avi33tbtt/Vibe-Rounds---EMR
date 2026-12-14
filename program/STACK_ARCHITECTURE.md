# Stack architecture (read first, every session)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Updated 2026-12-10.

> **Direction 2026-12-14 (E-12):** the ecosystem connects any FHIR EMR through standards (FHIR, SNOMED CT, LOINC, RxNorm, SDC, CDS Hooks, SMART); each repo keeps its own storage; our EMR is one source and the reference. See `stages/S19-S21-fhir-native.md`. The data-flow text below describes today until S19 changes it.

## Token-saving rule
1. Read this file and `program/TRACKER.md` (main). Nothing else yet.
2. The row names a repo tag (EMR, VCF, VCC, Case, Cohort, Market). Fetch **only that repo's `ARCHITECTURE.md`** (one file, no clone):
   `curl -s https://raw.githubusercontent.com/avi33tbtt/<repo>/main/ARCHITECTURE.md` (private repos: add the token header, or sparse-clone).
3. Clone only if code must change, and only the paths needed: `git clone --depth 1 --filter=blob:none --sparse <url>` then `git sparse-checkout set ARCHITECTURE.md <paths from "Where to look">`.
4. Never read `TRACKER_ARCHIVE.md`, a whole `test/` folder, or a big plan file whole (`grep -n`, then read those lines).

## Repos
| Tag | Repo | Role | Stack | Architecture file |
|---|---|---|---|---|
| EMR | Vibe-Rounds---EMR | System of record, hosts this programme | Node 22, Express 5, PostgreSQL | `ARCHITECTURE.md` |
| VCF | VibeRounds-Context-Forms---VCF | SDC forms, relationships, suggest/prefill/extract | Node 18, no deps, no DB | `ARCHITECTURE.md` |
| VCC | VibeRounds-Clinical-Connectome-VCC-FHIR | Knowledge graph, signals, visual explorer (scaffold) | Node 18, no deps yet | `ARCHITECTURE.md` |
| Case | VibeRounds-Case-Based-Clinical-Analytics-App | Case analytics; schema and UI standard | Node 18, Express 5, PostgreSQL | `ARCHITECTURE.md` |
| Cohort | VibeRounds-Clinical-Analytics-App | Cohort analytics, disease modules | Node, Express, PostgreSQL | `ARCHITECTURE.md` |
| Market | Vibe-Rounds---Marketplace | Checksum-pinned shared content (`fhir/`) | JSON + scripts | `ARCHITECTURE.md` |
| CIP | Vibe-Rounds-Contextual-Interaction-Platform | Chat collection to structured submissions (scaffold) | none yet | `docs/01-system-architecture.md` |
| PHR | Vibe-Rounds---PHR | Patient app (empty) | open (D-26h) | none yet |
All under https://github.com/avi33tbtt/.

## Three flows (E-14; keep them apart)
1. **Intelligence:** VCF authors, review and signing, Marketplace publishes, an app installs what its runtime supports.
2. **Execution:** the installed definition runs inside the consuming app (EMR forms and alert rules; CIP collection; PHR monitoring; Case and Cohort analytics; VCC drawing). Never in the Marketplace or VCF.
3. **App to app:** data and events move through versioned APIs and FHIR (QuestionnaireResponse, Observation, Task, CarePlan, Provenance). Held in the EMR inbox until a clinician accepts. Never through the Marketplace; never by reading another app's database.
Contracts: `CONTRACTS.md`. Order: `ORDER.md`.

## Who uses what (owner, 2026-12-10, D-08)
| Part | What the user does with it |
|---|---|
| EMR | Records care; shows forms suggested by VCF |
| Case app | Analyses one case at a time; can install extra pathways and analytics from the Marketplace (S3.10) |
| Cohort app | Analyses groups; can install extra disease modules from the Marketplace (S3.11) |
| Connectome explorer (VCC) | Browses the connectome built from the Marketplace (S8) |
| VCC setup | Chooses which relations and connectome portions drive this installation's EMR signals; choosing only, relations are written and reviewed in the Marketplace (S6.17 to S6.20) |
| CCIS | Builds new analytics (CCIS side, outside this programme) |
| Marketplace | Publishes analytics and the relations between contextual elements |

> Owner 2026-12-10: only VCF suggests to the EMR. The EMR no longer calls VCC (S6.21); VCC side still to retire (S6.22).

> Owner 2026-12-10: VCF recommends (1) contextual elements (fever -> temperature), (2) pathways (fever -> 6 hourly fever charting), (3) case app analytics and (4) cohort app analytics (diabetes or hypertension -> that module). Only what an admin has activated in VCF is recommended. The connectome shows the whole encyclopedia; VCF shows only what is implemented.

## Data flow
```
          Marketplace fhir/ (checksum-verified)
             |            |             |
             v            v             v
 user --> EMR --Bundle--> VCF (/suggest /prefill /extract)      Case + Cohort
          | ^  <-answers-                                          ^
          | +  (no signals from VCC)                               |
          +----- projector: de-identified fhir_*_emr rows ---------+
```
- Only the EMR writes clinical records. VCF suggests; VCC only displays.
- EMR to VCF: server side, loopback, one patient's Bundle, permission checked first.
- EMR to analytics: only through the feed tables (schema in Case `server.js`, vendored in EMR `vendor/`). Suffix `emr` is reserved.
- Marketplace to VCF/VCC/analytics: read `fhir/`, verify `fhir/manifest.json`.
- Failure rule: if VCF, VCC or analytics is down, the EMR still records; missing is shown as missing.

## Cross-repo contracts (where defined)
| Contract | Defined in |
|---|---|
| EMR fixtures, coding rules, integration contracts | EMR `contracts/` |
| VCF API, extract/prefill | VCF `docs/API.md`, `docs/CONTRACTS.md` |
| Feed table DDL and row mapping | Case `server.js` -> EMR `vendor/case-schema.js`, `vendor/case-map.js` |
| UI tokens | Case -> EMR `vendor/ui-tokens.css`, VCF `ui/vcf-ui.css` |
| Marketplace package format | Market `docs/CONVENTIONS.md`, `docs/PUBLISHING.md` |

## Keeping this current
- A row that adds or moves files updates that repo's file map: `python3 program/tools/gen_filemap.py <repo_dir> <repo_dir>/ARCHITECTURE.md` (hand-written part untouched). Hand-edit only "Layers" or "Where to look" when a folder's job changes.
- Decisions: `program/MASTER_PLAN.md` section 4. Task order: `program/TRACKER.md`.
