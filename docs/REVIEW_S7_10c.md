# S7.10c review sheet: the diabetes and hypertension slice

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Prepared 2026-12-11 for the owner (row S7.10c). Nothing here is reviewed. Read from the Marketplace repo at `3750acc` (`encyclopedia/encyclopedia-element/`, `encyclopedia/relation-set/`).

## What you are asked to do
Be the named clinical reviewer of the slice content. An element or relation becomes `reviewed` only with a **named human reviewer**, not its author, and I will not set that on your behalf. Every code below was **typed from general knowledge and never checked against a LOINC, SNOMED CT or RxNorm release** (S0.10), so the first check is whether each code is the right concept. Nothing in the slice may be called reviewed until you have said so for that item.

## 1. Elements authored for the slice (S7.10a1 to a4): 12 elements, all `draft`
| Element | Name | Kind | Code | Unit (UCUM) | Plausible range | Crosswalks | Authored by |
|---|---|---|---|---|---|---|---|
| `ckd.creatinine` | Serum creatinine | observation | LOINC 2160-0 | mg/dL | 0.1 to 20 | - | S7.10a2 |
| `ckd.egfr` | Estimated glomerular filtration rate | observation | LOINC 62238-1 | mL/min/{1.73_m2} | 0 to 200 | - | S7.10a2 |
| `ckd.urine-albumin-creatinine-ratio` | Urine albumin to creatinine ratio | observation | LOINC 9318-7 | mg/g | 0 to 10000 | - | S7.10a2 |
| `core.body-height` | Body height | observation | LOINC 8302-2 | cm | 20 to 260 | - | S7.10a3 |
| `core.body-weight` | Body weight | observation | LOINC 29463-7 | kg | 0.3 to 400 | - | S7.10a3 |
| `dm.fasting-glucose` | Fasting plasma glucose | observation | LOINC 1558-6 | mg/dL | 20 to 800 | - | S7.10a1 |
| `dm.ldl-cholesterol` | LDL cholesterol | observation | LOINC 13457-7 | mg/dL | 10 to 500 | - | S7.10a3 |
| `dm.metformin` | Metformin | medication | RxNorm 6809 | - | - | - | S7.10a4 |
| `dm.plasma-glucose` | Plasma glucose (any time) | observation | LOINC 2345-7 | mg/dL | 20 to 1000 | - | S7.10a1 |
| `dm.total-cholesterol` | Total cholesterol | observation | LOINC 2093-3 | mg/dL | 50 to 800 | - | S7.10a3 |
| `htn.amlodipine` | Amlodipine | medication | RxNorm 17767 | - | - | - | S7.10a4 |
| `htn.lisinopril` | Lisinopril | medication | RxNorm 29046 | - | - | - | S7.10a4 |

Points to check:
- **Glucose:** is 1558-6 the fasting variant you want, and 2345-7 the "any time" one? Is mg/dL the unit your lab uses (some report mmol/L)?
- **LDL cholesterol 13457-7:** I believe this is the *calculated* LDL; a direct LDL has a different code. Which do you want?
- **eGFR 62238-1:** I believe this is the CKD-EPI formula variant; other formulas have other codes. The unit is written `mL/min/{1.73_m2}` (UCUM annotation form). Is that acceptable?
- **Urine albumin to creatinine ratio 9318-7:** I believe this is the random (spot) urine, mg/g. Many labs report mg/mmol. Which unit?
- **Creatinine 2160-0:** serum or plasma, mg/dL (some labs report umol/L).
- **Weight 29463-7 and height 8302-2:** body weight in kg and height in cm; height or length for small children is not separated.
- **Plausible ranges** are my own typed limits (outside them a value is treated as implausible). Are they sensible, in particular creatinine 0.1 to 20, eGFR 0 to 200, UACR 0 to 10000, LDL 10 to 500, total cholesterol 50 to 800, weight 0.3 to 400, height 20 to 260?
- **Medicines (RxNorm ingredient, no dose, no brand):** metformin 6809, lisinopril 29046, amlodipine 17767. Right ingredient concepts? A Nepal brand or a dose is **not** modelled here (formulary, S4.07).

## 2. Older coded elements (migrated or authored before the slice): 7 elements, all `draft`
| Element | Name | Kind | Code | Unit (UCUM) | Plausible range | Crosswalks | Authored by |
|---|---|---|---|---|---|---|---|
| `core.blood-pressure` | Blood pressure panel | observation | LOINC 85354-9 | - | - | - | S7.04c |
| `core.body-mass-index` | Body mass index | observation | LOINC 39156-5 | kg/m2 | 8 to 100 | - | S7.04c |
| `core.body-temperature` | Body temperature | observation | LOINC 8310-5 | Cel | 25 to 45 | - | S7.04c |
| `core.fever` | Fever | condition | SNOMED CT 386661006 | - | - | icd-10 R50.9 (related) | S7.04c |
| `dm.hba1c` | HbA1c | observation | LOINC 4548-4 | % | 3 to 20 | - | S7.04c |
| `dm.type-2-diabetes` | Type 2 diabetes mellitus | condition | SNOMED CT 44054006 | - | - | icd-10 E11 (broader) | S7.04c |
| `htn.hypertension` | Hypertension | condition | SNOMED CT 38341003 | - | - | icd-10 I10 (narrower), icd-10 I11 (narrower), icd-10 I12 (narrower), icd-10 I13 (narrower), icd-10 I15 (narrower) | S7.04c |

These came from earlier rows. Their ICD-10 crosswalks are draft and use the map type shown (broader or narrower); please check those too.

## 3. Relations written for the slice (`core.slice-relations`): 14 relations, all `draft`
| Relation | Type | From | To |
|---|---|---|---|
| `type-2-diabetes-signals-fasting-glucose` | signals | `dm.type-2-diabetes` | `dm.fasting-glucose` |
| `type-2-diabetes-signals-plasma-glucose` | signals | `dm.type-2-diabetes` | `dm.plasma-glucose` |
| `type-2-diabetes-signals-creatinine` | signals | `dm.type-2-diabetes` | `ckd.creatinine` |
| `hypertension-signals-creatinine` | signals | `htn.hypertension` | `ckd.creatinine` |
| `type-2-diabetes-signals-egfr` | signals | `dm.type-2-diabetes` | `ckd.egfr` |
| `hypertension-signals-egfr` | signals | `htn.hypertension` | `ckd.egfr` |
| `type-2-diabetes-signals-urine-albumin-creatinine-ratio` | signals | `dm.type-2-diabetes` | `ckd.urine-albumin-creatinine-ratio` |
| `hypertension-signals-urine-albumin-creatinine-ratio` | signals | `htn.hypertension` | `ckd.urine-albumin-creatinine-ratio` |
| `type-2-diabetes-signals-ldl-cholesterol` | signals | `dm.type-2-diabetes` | `dm.ldl-cholesterol` |
| `hypertension-signals-ldl-cholesterol` | signals | `htn.hypertension` | `dm.ldl-cholesterol` |
| `type-2-diabetes-signals-total-cholesterol` | signals | `dm.type-2-diabetes` | `dm.total-cholesterol` |
| `hypertension-signals-total-cholesterol` | signals | `htn.hypertension` | `dm.total-cholesterol` |
| `body-mass-index-requires-body-weight` | requires | `core.body-mass-index` | `core.body-weight` |
| `body-mass-index-requires-body-height` | requires | `core.body-mass-index` | `core.body-height` |

A `signals` relation only says "this may call for a look at that"; it is a prompt to measure, not a diagnosis, and has no time window yet. Questions: Is each signal reasonable for a type 2 diabetes or hypertension chart? Should any have a window (as the HbA1c one has 90 days)? Is it right that BMI *requires* weight and height?

**Deliberately left out:** no relation to the three medicines, because a signal from a condition to a medicine would read as a prescribing prompt and the format has no other kind. Do you want a different kind of link for medicines, or none?

## 4. All relation sets in the Marketplace
| Set | Relations | Status |
|---|---|---|
| `core.fever-relations` | 2 | draft |
| `core.metabolic-risk-relations` | 5 | draft |
| `core.slice-relations` | 14 | draft |
| `dm.hba1c-relations` | 2 | draft |
| `dm.pathway-relations` | 1 | draft |

The sets other than `core.slice-relations` are from earlier rows (S5.02 covers the fever and HbA1c ones).

## 5. Questions for you
1. Which codes above are wrong or the wrong variant? (Say the element and the right code, or "check later".)
2. Which units and plausible ranges do you want?
3. Which signals should be kept, dropped or given a window?
4. Evidence: what source do you want recorded (a guideline name and version, or "demo, no clinical claim")?
5. Reviewer name to record (it must not be the author, "Authored by" above).
6. Do you want the slice reviewed as a whole, or element by element over several sessions?

## 6. What I will do with your answers
Fix the codes, units, ranges and relations you name, regenerate the index and packages, and set `reviewed` **only** for items you name together with your reviewer name. Everything else stays draft. Real terminology check is S10, not this row.
