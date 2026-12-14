# S23 and S24: analytics from the Studio, and release

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14.

## S23: analytics without new code
A Studio analytic item is a **composition of what Case and Cohort can already run**:
- Case: an analytics pathway (ordered `analytic` steps and layout) and a disease profile (`authored/case/`).
- Cohort: a disease module, data only (codes, labs, drug classes, targets; `vibe-rounds-disease-module/1`).

A new calculation that needs code stays app work, not Studio work.

**Link:** a relation `signals` from an element or pathway to an analytic, so VCF can say which analytics fit a patient or a pathway.

## S24: release
What must be true before others use it: it deploys from written steps, login guards every writing route, open security findings are closed or accepted, and limits are written down.

## Outside this plan
CCIS, EMR Enhancer, Clinical Intelligence Studio. Real terminology (S10, parked until after 1 January 2027). Clinical review is the owner's work (W36 to W38); until then everything stays draft and demo.
