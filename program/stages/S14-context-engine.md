# Stage S14: Context engine in the EMR (contextual elements and pathways build the encounter)

> **Owner 2026-12-14 (E-12): one recommender, VCF.** D-14a and D-14e below are replaced: the EMR is a client of VCF through CDS Hooks and `$apply` (S20.05) and its own engine is removed after parity (S20.07). Until then the local engine keeps the demo working. Built rows stay; no new engine features. Rows S14.10 and S14.13 remain; S14.11 and S14.12 are parked or moved.

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Planned 2026-12-13 at the owner's request. Status is ticked in `../TRACKER.md`, not here.

**Idea (owner):** the EMR itself holds the engine. From the patient's FHIR record it works out which **contextual elements** to capture and which **pathway** to follow, shows them in the encounter, and writes what is captured as FHIR with SNOMED CT, LOINC and RxNorm codes. The encounter record is built this way.

## What already exists (checked 2026-12-13)
| Piece | Where | State |
|---|---|---|
| Element definition: FHIR resource and path, codes, **value type** (`quantity`, `coded`, `boolean`, `text`, `date-time`), unit, plausible range, context needs, bindings, crosswalks | Market `scripts/element-schema.js`, 32 elements in `encyclopedia/encyclopedia-element/` | built, all draft |
| Relations (`signals`, `measuredBy`, `requires`, with `when` conditions such as "no value in N days") and trajectories (pathways) | Market relation sets and `trajectory-definition` | built, draft |
| The matcher (record in, suggestions out) | VCC `matcher.js`, `slice.js`, `when.js`, `reader.js`, vendored in VCF `vendor/vcc/` | built, in VCF only |
| Forms to suggest, prefill, extract | VCF | built |
| Writing FHIR, coding rules, Provenance, audit, feed | EMR | built |
| Vitals already take an `encounterId` | EMR `src/server/vitals.js` | built; other captures not checked |

## Decisions (recommended, taken on the owner's word "plan it"; tell me to change)
| ID | Decision |
|---|---|
| D-14a | The EMR runs the engine over Marketplace content read from a local folder, checksum-verified, no network at run time. This **changes** the owner's 2026-12-10 note "only VCF suggests to the EMR" and part of E-10: the EMR still is the only writer, and now also the one that works out what to ask |
| D-14b | The matcher is **vendored, not rewritten** (`vendor/`, with repo, path, commit, sha256). A parity test shows the EMR engine and VCF agree on the Marketplace pack cases, so there is one meaning of a relation |
| D-14c | Data types are exactly the five of the element schema. A new type is a Marketplace change first |
| D-14d | Draft content is hidden unless demo mode is on, as in VCF (S12.03); reviewed content works either way. Nothing is marked reviewed by the engine |
| D-14e | VCF stays: it keeps SDC forms (suggest, prefill, extract) and works as a second source. The EMR setting `engine` is `local` (default after S14.12) or `vcf` |
| D-14f | A suggestion is never an order or a diagnosis. If content, engine or a term is missing, the screen says "missing", never "normal" |

## Rows (each size S; in order)
| Row | Repo | Task | Done when |
|---|---|---|---|
| S14.01 | EMR | `docs/CONTEXT_ENGINE.md`: boundary with VCF, data flow, how each element value type becomes FHIR, and a check of which saves already carry an Encounter reference | note written; owner has answered open points |
| S14.02 | EMR | Content loader: read installed elements, relation sets, trajectories and packs from a Marketplace folder, verify every file against `index.json` and `install-list.json`, keep a pinned copy and an installed record | a changed file is refused and nothing is installed |
| S14.03 | EMR | Element field spec (pure): element to a field (`quantity` to `valueQuantity` with UCUM unit and plausible range, `coded` to `valueCodeableConcept` with options, `boolean`, `text` to `valueString`, `date-time`) | each of the five types gives the right field; an implausible value is refused in words |
| S14.04 | EMR | Element writer: a captured value becomes Observation, Condition, Procedure or MedicationStatement by the element's `kind` and `anchor`, `coding[0]` first, Encounter reference, one Provenance, through the resource store and the coding rules | database test: saved, wrong-system code refused, nothing stored on refusal |
| S14.05 | EMR | Context builder (pure): the patient's current resources to the concepts the matcher reads (code, value, date, status) | same record gives the same context; entered-in-error left out |
| S14.06 | EMR | Engine: vendor VCC `matcher.js`, `slice.js`, `when.js`, `reader.js`; `evaluate(context, content, asOf, demo)` gives elements to capture, pathways, why, matched and missing inputs | fever with no temperature gives the temperature element and the fever pathway; a recent temperature gives neither; parity with VCF on the four generated cases of every pack |
| S14.07 | EMR | Route `GET /api/encounters/:id/context` (doctor, nurse; audited); content or engine down gives 200 `unavailable` with a reason | permission matrix and outage test pass |
| S14.08 | EMR | Encounter workspace: checklist of elements with the right input per value type, pathway list, save one element, context refreshes | browser check at 1280 and 390: fever visit shows the temperature field, saving it removes it from the list |
| S14.09 | EMR | Pathway steps that capture elements, on the engine (extends S12.10b to d): a step may be an element to capture; step status uses HL7 event-status; saved with Provenance | fever pathway fills and saves from the encounter |
| S14.10 | EMR | Encounter record view: everything captured in this encounter, each item with what asked for it (element, relation, pathway) | a fever encounter lists its temperature, pathway steps and the relation behind each |
| S14.11 | EMR | Feed parity: encounter-built data reaches the nine feed tables unchanged (de-identified, BP components) | real-PostgreSQL test: rows equal `mapResource`, nothing identified |
| S14.12 | EMR | `engine` setting (`local` or `vcf`), parity check on the live demo, VCF kept for forms | both settings give the same suggestions on the demo patients |
| S14.13 | Owner | Use it: DM2, HTN, fever, snake bite encounters on the live EMR | you have recorded one full encounter by the engine |

## Limits to say out loud
- All 32 elements and all relations are **draft, unreviewed**; the engine shows them only in demo mode. Reviewed content is a Marketplace and owner task (S5.02, S7.10c).
- Five value types do not cover every real form (ranges, several answers, components). Blood pressure is a composite element today; S14.03 must show how, or say it cannot.
- Codes are draft placeholders until S10 (real terminology); the engine never fills a missing code.
- Owner 2026-12-13: S12.10b to d are built first, in order; S14.09 then extends that pathway form (steps that capture elements) and does not replace it.
