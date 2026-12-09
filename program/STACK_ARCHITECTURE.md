# Stack architecture (read first, every session)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Updated 2026-12-10.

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
All under https://github.com/avi33tbtt/.

## Data flow
```
          Marketplace fhir/ (checksum-verified)
             |            |             |
             v            v             v
 user --> EMR --Bundle--> VCF (/suggest /prefill /extract)      Case + Cohort
          | ^  <-answers-                                          ^
          | +--signals (planned) <-- VCC                           |
          +----- projector: de-identified fhir_*_emr rows ---------+
```
- Only the EMR writes clinical records. VCF and VCC suggest and display.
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
