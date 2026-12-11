# Stage S12: Disease packs, pathways in the EMR, demo toggle, two connected apps

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Added 2026-12-11 at the owner's request.

**Starts after:** nothing blocks S12.01 to S12.03. S12.04 onward need S5.12c and S5.12d (relation format), which are decided (2026-12-11) but not built.

**Exit gate:** A new disease can be added by one repeatable route (a "pack"), comes with synthetic patients that prove it, shows its pathway in the EMR as a form with terminology, and the two Render apps (EMR, VCF) work together on the live URLs.

Status is ticked in `../TRACKER.md`, not here. Do the rows in order. Nothing here marks anything `reviewed`: review stays with the named owner/reviewer.

Live apps: VCF https://viberounds-context-forms-vcf-s2u5.onrender.com/ui/fill.html , EMR https://vibe-rounds-emr.onrender.com/

| Row | Repo | Task | Done when |
|---|---|---|---|
| S12.01 | VCF | 7 demo FHIR bundles in `fixtures/demo/` (one Patient each) with README | done: VCF `21cd0c1`; all 7 pass the EMR import checker |
| S12.02 | EMR | Import tab (doctor only): pick a FHIR Bundle, stage, accept or reject each item | built (EMR `a85d1a8`); needs a browser check on Render with the 7 demo files |
| S12.03 | VCF | Demo mode becomes an on/off switch on the admin page (no restart, no start flag). Default OFF. A visible banner when ON. It only lets **draft** relations speak, labelled demo; reviewed relations work in both states. Keep `--demo` as the initial value if given | with the switch ON the 4 "suggested" demo files give forms; OFF gives none; a reviewed relation gives its form in both states; test added |
| S12.04 | Market | Write `docs/DISEASE_PACK.md`: one folder per disease with a manifest (id, version, review state, depends on) and these parts: relations (signals), forms, pathway, analytics modules (Case, Cohort), synthetic cases. Owner reads it before S12.05 | owner has read it and answered open points; rows below follow it |
| S12.05 | Market | Pack checker: one command validates a pack (manifest, codes exist, forms valid, relations pass `check-relations.js`, synthetic cases pass the EMR import checker) | checker passes on a good pack and names every fault in a broken one |
| S12.06 | Market | Rebuild DM2 as the first pack (relations, form, analytics module, synthetic cases) from what exists | pack checker passes; nothing lost from today's DM2 behaviour |
| S12.07 | Market | Synthetic case generator in the pack tooling: from a pack's rules it writes the standard set (signals and no data; signals and old data; signals and recent data; no rule), dates relative to today | regenerating next month still gives the same four outcomes |
| S12.08 | VCF | Install and activate a pack from the admin page (extends `slices/installed.json`); list packs with their review state | install, activate and deactivate work; a draft pack needs the S12.03 switch |
| S12.09 | EMR | Find why pathways do not show in the chart, and show VCF's pathway suggestion in the chart as a form-like panel (name, why it was suggested, steps) | fever or DM2 patient shows the pathway panel on the live EMR |
| S12.10 | EMR | Decision then build: pathway steps as an SDC Questionnaire (with terminology) filled and saved like other forms. Owner decides Questionnaire only, or PlanDefinition plus Questionnaire | decision logged; one pathway fills and saves from the EMR |
| S12.11 | Market | Hypertension pack (BP form, relation, Cohort module). Needs S5.12d | pack checker passes; HTN demo patient gets the BP form |
| S12.12 | Market | Fever pack including the fever pathway (6-hourly charting). Needs S7.11 | pack checker passes; fever pathway shows in the EMR (S12.09) |
| S12.13 | Market | Snake bite pack as the proof that the route repeats: signal, 20-minute whole blood clotting time form, pathway, synthetic cases | made only by the pack route; no one-off code |
| S12.14 | EMR, VCF | Connect the two Render apps: VCF URL in the EMR settings, host allow-lists, sign-in between them, one smoke test script for the live URLs | script: register patient, open chart, get suggestion, fill form, saved, not re-suggested |
| S12.15 | VCF | Explore and install screen over the pack list (browse, review state, install, activate). Last, after the route is proven | a pack installs from the screen alone |
