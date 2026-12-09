# S5.02 review sheet: the three demo forms and relationships

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Prepared 2026-12-09 for the owner (row S5.02). Nothing here is reviewed. Facts below were read from the VCF repo at `04659bf` (`forms/drafts/`, `relationships/drafts/`).

## What you are asked to do
Be the named reviewer. A relationship becomes `reviewed` only with a **named human reviewer** (not its author), **evidence** and a **non-empty context** (VCF PLAN T-012, T-050). I will not invent the evidence, so I have left it blank for you. Only `reviewed` relationships produce suggestions.

## Forms (all `draft`, origin `human`)
| Form | Item | LOINC code | Unit (UCUM) | Check |
|---|---|---|---|---|
| `body-temperature` | Body temperature (decimal) | 8310-5 | Cel | right code, unit and wording? |
| `hba1c` | Hemoglobin A1c (decimal) | 4548-4 | % | right code and unit? (some labs report mmol/mol) |
| `blood-pressure` | Systolic (integer), Diastolic (integer) | 8480-6, 8462-4 | mm[Hg] | right codes and unit? |

## Relationships
| Id | Status | Trigger (SNOMED CT) | Form | Rule written in the draft |
|---|---|---|---|---|
| `fever-temperature` | proposed | 386661006 (fever) | `body-temperature` | suggest if no completed form and no LOINC 8310-5 reading in the last **7 days** |
| `dm2-hba1c` | proposed | 44054006 (type 2 diabetes) | `hba1c` | suggest if no completed form and no LOINC 4548-4 result in the last **90 days** |
| HTN to Blood pressure | **no draft file exists** | hypertension (code to be chosen) | `blood-pressure` | not written yet; the fixtures `dm2-htn` and `htn-only` expect it |

Both existing drafts carry `evidence: []`, `reviewedBy: null`, context `setting: outpatient (synthetic demo)`, author `demo-author`.

## Questions for you
1. Are the 7-day and 90-day windows acceptable as demo values?
2. For HTN to Blood pressure: which SNOMED CT code, and what window? Shall I draft it (as `proposed`, no reviewer) for you to review?
3. Evidence: what source do you want recorded for each relationship (a guideline name and version, or "demo, no clinical claim")?
4. Reviewer name to record (it must differ from `demo-author`).
5. Context text beyond "outpatient (synthetic demo)"?

## Limits to keep in mind
- The codes above are from the VCF demo terminology and are **not verified against a SNOMED CT or LOINC release** (S0.10, VCF `docs/KNOWN-LIMITS.md`).
- Marking a relationship `reviewed` is a clinical-governance act and is yours. S5.03 (tag `v0.1.0-demo` and the first released package) needs this row done.
