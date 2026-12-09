# S4.07b: who may read and review the coding queue and the formulary

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Prepared 2026-12-09. Nothing here is applied: `src/auth/permissions.js` is unchanged until the owner answers.

## Why a decision is needed
The S2.02a matrix works on resource types and has no coding permission. The formulary (`emr.formulary`, S4.07a) is not a FHIR resource, and the Needs coding queue (S4.07d) lists patient ids and the clinical text of coded elements.

## Conflict to know about
The admin role has no access to clinical content (separation of duties, S2.02a). The queue shows patient id, resource type and the clinician's own text, so letting the admin read the queue would break that rule. The formulary holds product names only, no patient data.

## Options
| | Formulary read | Formulary review | Queue read | Queue decide |
|---|---|---|---|---|
| **A (recommended)** | doctor, admin | doctor | doctor | doctor |
| B (original suggestion) | doctor, admin | doctor | doctor, admin | doctor |
| C (wider) | doctor, nurse, admin | doctor | doctor, nurse | doctor |

Nurse, lab and viewer get nothing in A and B. Why A: it keeps the admin out of clinical text, and a named doctor is the reviewer the plan asks for ("reviewed by a named person").

## Prepared change (for A, not applied)
In `src/auth/permissions.js`, new named permissions next to the admin ones (a type-level `can()` cannot express them):
- `coding.formulary.read`: doctor, admin
- `coding.queue.read`: doctor
- `coding.review`: doctor (formulary review and queue decisions)

Plus `canCoding(role, permission)` (deny by default, frozen like the rest), `guard.authorizeCoding` writing the audit row, and a test that compares every cell with a hand-written table, as `permissions.test.js` does. Routes S4.07c, d, e would call it.

## Answer (2026-12-09): option C chosen by the owner, built

## Answer was needed
Reply **A**, **B** or **C** (or your own table). Then S4.07b is ticked, the change above is built, and S4.07c follows.
