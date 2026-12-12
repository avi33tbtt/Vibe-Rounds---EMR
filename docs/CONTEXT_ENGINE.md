# Context engine in the EMR: design note (S14.01)
> PROTOTYPE. Synthetic data only. Not for clinical use. Written 2026-12-13. Decisions D-14a to D-14f are in `program/stages/S14-context-engine.md`; this note adds what the code says and what still needs the owner.

## 1. Boundary with VCF
| Job | Who does it (after S14.12, setting `engine=local`) |
|---|---|
| Work out which elements to capture and which pathway to suggest | EMR engine |
| SDC forms: suggest, prefill, extract | VCF, unchanged |
| Write to the record, audit, Provenance | EMR only (E-10 writer rule unchanged) |
| Review and activation of content | Marketplace and admin; the engine marks nothing reviewed |

`engine=vcf` keeps today's behaviour. Draft content shows only in demo mode (D-14d). A suggestion is never an order or a diagnosis; anything missing is shown as "missing", never "normal" (D-14f).

## 2. Data flow
Marketplace folder -> loader (checksums, S14.02) -> relation sets turned into slices -> context builder (patient's current resources, S14.05) -> vendored matcher (S14.06) -> `GET /api/encounters/:id/context` (S14.07) -> screen (S14.08) -> element writer (S14.04) -> feed (S14.11).

The matcher reads items `{ type, concepts: ["system|code"], date }` and completed forms. In VCF these come from `src/runtime/context.js` (active Conditions and complaints as triggers, latest Observation per code, BP components lifted). `vendor/vcc/` (matcher, slice, when, reader) does **not** include that, nor the relation-set-to-slice step (`src/market/to-slice.js`).

## 3. Value type to FHIR
| valueType | FHIR value | Input | Refused when |
|---|---|---|---|
| quantity | `valueQuantity` {value, unit, system UCUM, code} | number with unit shown | not a number; outside `plausibleRange` |
| coded | `valueCodeableConcept` | list of `allowedValues` | not in the list |
| boolean | `valueBoolean` | yes / no, no default | not answered |
| text | `valueString` | text box | empty or too long |
| date-time | `valueDateTime` | date and time, clinic time zone | not a real date |

`coding[0]` is the element's first anchor code; `contracts/coding-rules.json` checks it. An element with no code is shown as missing a code and cannot be saved.

## 4. What the 32 elements really hold (Marketplace, checked 2026-12-13)
| Group | Count | Note |
|---|---|---|
| quantity | 13 | the only value type any element uses; the other four are untested by real content |
| condition, no value | 4 | fever, type 2 diabetes, hypertension, snake bite |
| medication, no value | 3 | metformin, amlodipine, lisinopril; anchored on `MedicationRequest` |
| composite, no value | 11 | groups, not inputs |
| blood pressure | 1 | an observation with no value type and no listed components |

## 5. Which saves carry an Encounter reference today
| Save | Encounter reference |
|---|---|
| Vitals (`encounterId`) | yes |
| Notes (`context.encounter`) | yes |
| Problems, complaints, allergies, medications, procedures, immunizations, lab orders, lab results | no |
| Reviewed VCF forms, pathway forms (S12.10) | no |

The element writer (S14.04) and pathway save (S14.09) add it. Existing records are not changed. The feed's de-identifier keeps no Encounter reference on clinical rows (`src/feed/deidentify.js`), so S14.11 means "tables unchanged"; grouping analytics by encounter would be a new row.

## 6. Open points for the owner (recommended answer first)
| ID | Question | Recommended |
|---|---|---|
| O-1 | D-14a changes your 2026-12-10 rule "only VCF suggests to the EMR". Agreed? | Yes, with `engine=vcf` kept as the way back |
| O-2 | Parity needs more than the four vendored files. Also vendor VCF's context resolver and relation-set converter? | Yes, vendor both with their dependencies; no second copy of the rules |
| O-3 | A symptom element (fever is anchored as `Condition`): what does capturing it write? | A complaint Observation, as the chart does today; a Condition only when a doctor records a diagnosis in Problems |
| O-4 | Medication elements say `MedicationRequest`, S14.04 says `MedicationStatement`. Which? | `MedicationStatement` (what the patient takes); the engine never creates an order |
| O-5 | VCF's context ignores medications, so a medication element would be asked even when recorded. | Keep VCF's behaviour and do not offer medication elements as inputs until a relation needs them |
| O-6 | Blood pressure has no value type. | Use the existing vitals BP entry for this element; add components to the element format later if needed |

Until these are answered, S14.02 and S14.03 can be built without waiting: they do not depend on them.
