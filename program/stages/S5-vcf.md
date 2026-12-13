# Stage S5: Forms from VCF

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

**Goal:** Context brings up the right small form; answers come back after review.

**Exit gate:** Fever to temperature works end to end and is not suggested twice. DM2 to HbA1c and HTN to BP also work.

Status is ticked in `../TRACKER.md`, not here.

| Row | Repo | Task | Done when |
|---|---|---|---|
| S5.01 | VCF | T-110 full test run, KNOWN-LIMITS | passes |
| S5.02 | Owner | Review the three demo relationships and forms (named reviewer, evidence) | reviewed status; without this only demo mode suggests |
| S5.03 | VCF | T-111 tag and first released package; integration EMR-4 | release verifies |
| S5.04 | VCF | Integration EMR-2 contract test with the S1.05 Bundles | in `npm test` |
| S5.05 | VCF | Integration EMR-1 shared UI | 1280px and 390px, light and dark |
| S5.06 | EMR | E5.1 suggest and prefill proxy | contract test passes |
| S5.07 | EMR | E5.2 fill, extract, review, save with Provenance | end-to-end passes |
| S5.09 | VCF | Read relationships from connectome slices | same suggestions as before |

## Forms from the element library (S5.18, added 2026-12-14)
| Thing | Holds | Does not hold |
|---|---|---|
| Element (Marketplace) | code, value type, unit, plausible range | layout |
| Form (Marketplace `form`, or a list of ids) | element ids, labels, order, required | codes |
| SDC Questionnaire (VCF) | made from the two above | anything typed by hand |
| Pathway (Marketplace) | steps naming elements or forms | codes of its own for an element |

- One meaning, one place: a wrong code or unit is fixed in the element (new version), never in a form.
- A made form is a draft, whatever its elements say; release stays as today.
- Blood pressure waits for S7.13. Vitals and clinical elements grow with S15.02.
