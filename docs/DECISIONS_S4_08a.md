# S4.08a: how a complaint is recorded (PROTOTYPE. Synthetic data only. Not for clinical use.)
Chosen by Claude on 2026-12-10; the owner may correct.
- A complaint is a FHIR `Observation`, not a `Condition`, so nothing that counts diagnoses counts it. `contracts/coding-rules.json` already codes a symptom as an Observation with SNOMED CT.
- `category`: local `urn:vibe-rounds:local:observation-category|complaint`. `code`: SNOMED CT. `valueBoolean: true`. `status: final`. `issued`: when recorded.
- Onset: `effectivePeriod.start`. Without an onset: `effectiveDateTime` is when it was reported. No separate duration field.
- Permissions follow the problem list: doctor records and corrects; nurse and viewer read; lab and admin have no access. **Open question: should a nurse record complaints?**
- Correction: mark entered in error, then add again.
- Not yet limited to SNOMED findings (the demo subset has no hierarchy).
- Until S4.08c, complaints already travel with other Observations in the case Bundle and the feed (never as diagnoses); the feed drops `effectivePeriod`, so one with an onset has no date there.
