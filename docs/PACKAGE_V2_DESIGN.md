# Package format v2: design note (S28.00 / W95, S25.01 / W72, S25.02 / W73)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14. **Docs only: no code in any repo was changed for this note.**
> Status: **OWNER ANSWERS RECORDED 2026-12-14 (section 7).** Q1 to Q9 taken as the recommendations (owner said "do next"); Q10 only partly answered, so W95 and W72 stay `[ ]` for D-26k. W73 (the format change itself) may start; it is built in the Marketplace repo.

## 1. What this note is for

Three rows depend on one set of answers, so they are answered together (`ORDER.md`: S28.00 gates M10):

| Row | Needs |
|---|---|
| W95 / S28.00 | new types and blocks, permission classes, technical review apart from clinical review; confirm D-26c and D-26d |
| W72 / S25.01 | publisher identity, signing scheme, review record, namespace, companions, trust policy; confirm D-25a to h |
| W73 / S25.02 | the format change itself: `publisher`, `review`, `origin`, `companions` and the S28.00 types and blocks, in **one** schema, old items still read |

Section 2 is what was measured. Section 3 is the proposal. Section 4 is what only the owner can decide. Section 5 is the work that follows, row by row.

## 2. Evidence (measured, not assumed)

Method: a copy of the Marketplace (`06ead6c`) was changed in `/tmp`, then read by the **real** readers: the EMR (`e961104`: `syncMarket`, `offered`, `installOne`) and VCC (`31c2b5c`: `loadMarketplace`, `readEncyclopedia`). VCF, Case and Cohort readers were **not** tested (see section 6).

| # | Change made to the copy | EMR | VCC | Meaning |
|---|---|---|---|---|
| E1 | extra fields `publisher`, `review`, `origin`, `companions` on every entry of the three lists | reads (50 items) | reads | new fields can be added **without** breaking today's readers |
| E2 | `format` of `index.json` changed to `ccis-market/2` | **refuses the whole Marketplace** (`bad-format index.json`) | **refuses** | never change a `format` string before every reader accepts both |
| E3 | `format` of `install-list.json` changed to `.../2` | **refuses** (`expected format ...install-list/1`) | reads (does not read that file) | same |
| E4 | a top-level `schemaRev: 2` added to the three lists, `format` untouched | reads | reads | a new marker can be added safely |
| E5 | an `encyclopedia/index.json` entry given the new type `clinical-rule` | the item is **not offered** (left out, without a message) | `readEncyclopedia` **refuses** (`unknown type`), unless the type is in `OTHER_TYPES` | every new type needs a small VCC change (the same kind of row as W98) and the EMR should say why in words |
| E6 | a pack with id `viberounds/ckd` | offered as `pack|viberounds/ckd|0.1.0` | reads | the EMR route pattern `KEY` (`src/server/market.js`) **refuses** that key: `/` is not allowed. An id is also used as a folder name, so a `/` inside an id is the wrong place for the publisher |

Facts about the live Marketplace that the design must respect:

- **F1. Nothing is signed today.** There is no `index.sig.json` in the repo. `trusted-keys.json` holds one active Ed25519 key. `check-market.js --signature require` is the release check.
- **F2. The signature would not cover what the EMR installs.** `index.json` lists 28 files, all under `artefacts/`. The EMR installs from `install-list.json` and `encyclopedia/index.json`, which point to `packs/`, `encyclopedia/` and `fhir/` files (54 and 49 entries). Neither list file is listed in `index.json` or in `fhir/manifest.json`, so a signature over `index.json` does not protect them. S25.05 ("tampered or unsigned flagged") cannot pass with the present scheme.
- **F3. Three lists, three vocabularies.** `index.json` and `encyclopedia/index.json` use `type`; `install-list.json` uses `kind`. Status values: `index.json` all `draft` (28); `encyclopedia/index.json` all `draft` (49); `install-list.json` has `draft` 37, `demo` 6, `starter` 8, `reviewed` 3.
- **F4. The 3 `reviewed` items are not clinically reviewed.** They are VCF forms (`blood-pressure`, `body-temperature`, `hba1c`) whose own file says `released`, with no reviewer recorded. In the install list "reviewed" means "released by VCF". Under D-25b and D-26k they must not be shown as reviewed.
- **F5. A review record already exists.** `scripts/check-governance.js` applies to all types: a `governance` block with `provenance` and `license`, a status in `draft | reviewed | published | deprecated`, a named reviewer for `reviewed` and `published`, no reviewer on a draft. A new `review` object beside it would be a second schema, which D-26c forbids.
- **F6. Nothing can be `reviewed` yet.** D-26k (a named clinical reviewer) is still open, so all content stays `draft`. In "regular" mode (D-25e: only `reviewed` or better) the EMR would offer **nothing** today. This decides what W08 (first-start items) can mean.

## 3. Proposal (additive; one schema)

**P1. Compatibility rule.** Keep every `format` string as it is. Add `schemaRev: 2` at the top of each list (E4). All new fields are optional. An entry without them reads exactly as today: `publisher: unknown`, `origin: human`, level `draft`, unsigned (E1). A `format` bump is a later, separate step, only after every reader accepts both (E2, E3).

**P2. Fields on an entry** (all three lists, and inside the item file where it already carries `governance`):

| Field | Values | Notes |
|---|---|---|
| `publisher` | `^[a-z0-9][a-z0-9-]{1,31}$`; absent = `unknown` | a separate field, **not** part of `id` (E6). Display form `publisher/id@version` (D-25c) is built from the fields |
| `origin` | `human` \| `ai-draft` \| `imported` | `ai-draft` can never be above `draft` until a named clinician reviews it (D-25d) |
| `companions` | `[{ type, id, version, publisher?, checksum? }]` | a link only; nothing installs another item without asking (D-25f) |
| review | **extend the existing `governance` block** (F5): `reviewer { name, role, body? }`, `reviewedOn`, `scope`, and for endorsed items `endorsedBy [{ name, body }]` | no parallel `review` object |
| `technicalCheck` | `{ tool, version, result, at }` | automatic checker result. It **never** raises the clinical level (S28.00: technical and clinical review kept apart). Synthetic `testCases` passing is a technical fact only |
| `runtime` | `{ requires: [capability] }` | capabilities come from one closed list kept in the Marketplace (`rule-eval`, `agent-exec` to start). The checker refuses an undefined capability (S28.01) |
| `compatibleApps` | `[{ app, min? }]` | |

**P3. New types and blocks (S28.00).** Types `clinical-rule`, `agentic-workflow`, `hybrid`. Blocks, only on those types: `runtime`, `interop`, `humanReview`, `safety`, `testCases`. `safety` carries the `permissionClass` the package asks for.

**P4. Permission classes**, lowest to highest: `read`, `evaluate`, `alert`, `task`, `patient-message`, `record-write`, `order`. **Default deny above `alert`.** No app in this programme grants `task` or above, and none ever writes the record silently. A package that asks for more is refused in words, not skipped.

**P5. Signing (fixes F2).** One signed file `release.json` per release, listing the sha256 of `index.json`, `install-list.json`, `encyclopedia/index.json`, `fhir/manifest.json` and `refresh.json`. The signature (`release.sig.json`, Ed25519, the same CCIS tool and `trusted-keys.json` as today) covers `release.json`. The chain is: signature, then `release.json`, then the four lists, then every file by its own checksum. Tampering with any list or file is then flagged. A signature proves who published the bytes, not that the content is safe or reviewed.

**P6. Trust in the EMR.** Two modes (D-25e). Regular: installs only items that are (a) from a publisher the admin trusts (publisher id to key id, kept by the EMR admin, not by the publisher), (b) verified by signature, (c) at or above the level the admin set. Demo/testing: installs everything, drafts included, with a visible banner. Both modes always check checksums and capabilities.

**P7. Identity and install key.** Identity is `(publisher, id, version)`. A newer version replaces an older one of the **same** publisher only (D-25c). The install key stays `type|id|version` for `unknown` and gains a fourth part `|publisher` otherwise; `KEY`, `sameId` and `installed.json` change in S25.06, with a test for two publishers offering the same id.

## 4. Questions for the owner

Each has a recommendation. Reply with the number and "yes", or the change.

| Q | Question | Recommendation | If different |
|---|---|---|---|
| **Q1** | Keep the `format` strings and add `schemaRev: 2` (P1)? | Yes (E2, E3, E4) | A `format` bump first needs every repo's reader changed to accept both; more work, and a window where an old reader refuses everything |
| **Q2** | Publisher as a separate field, not inside `id` (P2, P7)? | Yes (E6) | `publisher/id` inside `id` would need `KEY`, folder layout and every reader changed together |
| **Q3** | One source (repo or URL) per publisher, or one Marketplace repo with many publishers? | One source per publisher: own lists, own signature, own keys; no path collisions | Many publishers in one repo needs the publisher in every path and one signing authority |
| **Q4** | Sign `release.json` over the four lists (P5)? Who holds the Vibe Rounds private key, and is `trusted-keys.json` still owner-only? | Yes; the owner holds the key; `trusted-keys.json` stays owner-only | Without it, F2 stays: lists are unprotected |
| **Q5** | Extend `governance` for review (F5) instead of a new `review` object? And is `published` an alias of `reviewed`, or a separate step? Is `endorsed` (D-25b) an extra level above `reviewed`? | Extend `governance`. Levels shown to the user: `draft`, `reviewed`, `endorsed`. `published` is kept for old files and read as `reviewed` | A new object breaks D-26c |
| **Q6** | Make the install-list statuses `demo`, `starter`, `reviewed` (F3, F4) mean "not clinically reviewed" until a named reviewer exists? | Yes: a VCF `released` form shows as `draft` in the clinical sense and carries a technical "released" mark | Otherwise the tab (S25.07) would show 3 forms as reviewed with no reviewer |
| **Q7** | Capability list closed and kept in the Marketplace (P2)? EMR declares only what it has (today: none; S28.06 adds `rule-eval`)? | Yes | |
| **Q8** | Confirm the permission ladder and "no app grants `task` or above in this programme" (P4)? | Yes | Each higher class needs its own design note and review before any app grants it |
| **Q9** | Confirm **D-26c** (extend the Marketplace format, no parallel schema) and **D-26d** (the EMR evaluates alert rules with a pinned matcher; suggesting pathways and forms stays VCF only)? | Confirm both | If D-26d is rejected, alerts go through VCF CDS Hooks and S28.06 and S28.07 change |
| **Q10** | D-26k (F6): who is the first named clinical reviewer? Until then, accept that regular mode offers nothing and the prototype runs in demo/testing mode? | Name a reviewer, or accept the empty regular mode explicitly | This also answers W08 (first-start items): in regular mode with no reviewed content, "installed on first start" can only mean "nothing" |

W72 also has D-25a, D-25b, D-25c, D-25d, D-25e, D-25f, D-25g and D-25h to confirm. P1 to P7 follow them as written; Q2 and Q5 are the only places where this note adds detail to them.

## 5. Work after the answers (rows already in the tracker)

| Order | Row | Repo | Done when | Note |
|---|---|---|---|---|
| 1 | W73 / S25.02 | Marketplace | checker passes old and new items | P1 to P3; add `schemaRev`, the optional fields, the types and blocks to one schema |
| 2 | VCC small row (new, like W98) | VCC | selftests pass with a Marketplace clone | `OTHER_TYPES` gets the three new types (E5). **Propose a new row; not in the tracker yet** |
| 3 | W74 / S25.03 | Marketplace, EMR | test with two publishers | P7; `KEY`, `sameId`, `installed.json` |
| 4 | W75 / S25.04 | Marketplace | planted faults fail | extends `check-governance.js` (F5) |
| 5 | W76 / S25.05 | Marketplace, EMR | tampered or unsigned flagged | P5 |
| 6 | W77 / S25.06 | EMR | trusted, untrusted, draft, tampered | P6; the tab (S18.04) keeps working as is and gains marks in S25.07 |
| 7 | W99 / S28.01, W100 / S28.02, W101 / S28.03 | Marketplace, EMR, VCF | as in `tracker/S28.md` | S28.02 must say in words why an item of an unknown type or capability is not installed (E5) |

Old items must keep reading at every step: the `test/market-sync.test.js`, `test/market-install.test.js`, `test/server-market-db.test.js` suites and the VCC selftests are the guard, and each step above is run against both the old Marketplace and a v2 copy.

## 6. Not verified (so nothing here is assumed)

- VCF, Case and Cohort readers and the VCF installer were not run against a v2 copy. S28.03 and W73 must do this before the change is merged.
- No signature was created or checked: `ccis-sign` was not run, and `release.json` is a proposal only.
- E5 shows an unknown-type entry is not offered by the EMR; it was not tested whether every other path (for example a pack naming such a part) also leaves it out.
- The count of items per status is from the Marketplace at `06ead6c`.

## 7. Owner answers (recorded 2026-12-14)

The owner replied "do next and push. name - Vibe Rounds". Read as follows; correct any line that is wrong.

| Q | Recorded answer | Source |
|---|---|---|
| Q1 to Q9 | **Yes, as recommended** in section 4 | "do next" after the note was presented with a recommendation per question |
| Q3 / Q4 | The first publisher is named **Vibe Rounds**, publisher id `vibe-rounds` (fits `^[a-z0-9][a-z0-9-]{1,31}$`). Own source, own lists, own signature. The owner holds the private key; `trusted-keys.json` stays owner-only | "name - Vibe Rounds" |
| Q10 | **Not answered.** "Vibe Rounds" is a publisher (an organisation), not a named clinical reviewer, so it does not satisfy D-26k. No item can be `reviewed`, regular mode offers nothing, and the prototype runs in demo/testing mode. W08 (first-start items) can only mean "nothing" in regular mode | D-26k |

What stays open: a **named clinical reviewer** (person, role, body) for D-26k, and then W08. If "Vibe Rounds" was meant as the reviewer name, say so; a person's name and role are still needed.

Next: W73 / S25.02 in the Marketplace repo (P1 to P3, old items still read), then the small VCC row for the three new types (E5).

**Added 2026-12-14 (owner):** an `ai-draft` goes above draft only when clinicians review it; who counts as a clinician and how many is not yet planned, so the policy number is 0 = unclear and every ai-draft stays draft until that plan is decided. Recorded as D-26n; the plan is task G1 in `program/LAST_OPEN_TASKS.md`.
