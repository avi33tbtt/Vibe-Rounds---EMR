# S22: FHIR Studio (inside VCF): elements, forms, pathways, rules

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14.

## Goal
Make content in one place, publish it to the Marketplace, browse it in the Connectome, use it in the EMR (ours or any FHIR EMR). No CCIS needed.

**Exit gate:** one new example (for instance cough, respiratory rate, a small pathway, one rule) is made only with Studio screens, published through a pull request, visible in the Connectome, installed, and suggested in the EMR. No JSON edited by hand.

## Flow
    VCF Studio (drafts) -> bundle file -> Marketplace pull request (check, review)
      -> Connectome (browse)
      -> VCF install and activate -> CDS Hooks / $apply -> EMR

## Built already (reuse, do not rebuild)
| Thing | Where |
|---|---|
| Form builder screen and draft save | VCF `ui/builder.html`, `/authoring/*` |
| Rule grammar: `all`, `any`, `not`; `present`, `absent`, `value`, `age`, `recency`, `form-completed` | VCF `src/relationships/when.js` |
| Element, form, trajectory, relation set schemas | Marketplace `scripts/*-schema.js` |
| Form import | Marketplace `scripts/import-vcf-forms.js` |
| PlanDefinition from a trajectory | Marketplace `scripts/build-fhir-package.js` |
| Install, activate | VCF `/admin/*` |

## Already on the tracker (S22 depends on these)
S20.01 (FHIR shapes), S20.02 (forms from elements), S20.03 (components), S20.04b (value limit with a unit), S20.05 (CDS Hooks and `$apply`), S18 (Marketplace tab).

## Rules of the design
- One meaning, one place: code and unit live in the element. Forms, pathways and rules use element ids.
- Rules are data in the `when` grammar. No free code. CQL is out of scope until a real rule cannot be written.
- The Studio writes drafts only. It never marks anything reviewed or released.
- A published file never changes; a change is a new version.

## Open points for the owner (S22.00)
| ID | Question | Recommendation |
|---|---|---|
| D-22a | D-11 says relations are written and reviewed only in the Marketplace. May the Studio draft them? | Yes: Studio drafts, review and status stay in the Marketplace |
| D-22b | Where does the Studio run? | On your machine first (loopback). Hosted later, only with login (S22.10) |
| D-22c | How does it publish? | Download one bundle, merge script, pull request. Direct GitHub push later |
| D-22d | Pathway format | Today's trajectory definition; PlanDefinition is generated from it |

## Why a hosted VCF shows only Fill
Authoring and admin routes exist only with `--allow-authoring` / `--allow-admin`, and both refuse a public host. To use the builder now:

    node src/server/app.js --demo --allow-authoring

then open `http://127.0.0.1:8080/ui/builder.html`. This needs no code change.
