# Cross-repo acceptance scenarios (skeleton)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Created 2026-12-14 (S26.05, W93). Part of `TRACKER.md`. Plan only: **no scenario has been run, no scenario is marked passed.** Read only when a row names a scenario.

**How to use.** Each scenario lists steps, pass criteria and the rows it needs. A scenario row (S33.xx, S27.11) is ticked `[x]` only when a recorded run meets every pass criterion, on synthetic data, with the repo commits written in the log line. A scenario that passes on synthetic data proves the plumbing. It never proves clinical validity.

**Result field** (filled by the run, not by planning): `Result: not run`.

**Rules for every scenario** (from `stages/S26-S33-ecosystem.md`)
- No silent record write; no autonomous diagnosis, order or prescription.
- Patient-entered and AI-extracted data stay unverified until a clinician accepts them in the EMR.
- A package that is unsigned, tampered, or needs a capability the app lacks is refused, with the reason in words.
- Every run names the package and version and the input provenance. Duplicate events do not duplicate effects.

---

## Scenario A: HbA1c alert (deterministic rule) | row S33.01 (milestone M12)

**Steps**
1. Author a rule package (HbA1c above a configured limit, with unit) in format v2 with test cases (S28.05).
2. Publish it signed to the Marketplace; review state shown apart from technical checks.
3. The EMR admin installs it from the Marketplace tab; the install checks runtime compatibility (S28.02).
4. A new HbA1c result arrives for a synthetic patient.
5. The EMR evaluates the rule (S28.06) and raises one alert.
6. A clinician views the evidence, acknowledges the alert (S28.07).
7. The execution history is read back.

**Pass criteria**
- The package installs only if the EMR declares `rule-eval`; before S28.06 exists the install is refused with a reason.
- Below the limit: no alert. Above it: exactly one alert. A replayed result: no second alert.
- A wrong unit is refused, not converted silently.
- The alert is not a record write. A viewer cannot acknowledge; each action has one audit row.
- The history shows package id and version, trigger, data read, rule evaluated, who acknowledged and when.
- An unsigned or tampered copy of the package is refused at install.

**Needs:** W06, W07 (S18.03, S18.04); W16 (S20.04b); W73 to W77; S28.01 to S28.07.

---

## Scenario B: Missing data collection | rows S33.02 (manual route, M15) and S33.05 (with CIO, M17)

**Steps**
1. An installed pathway declares a required element; the EMR finds it missing or stale for a synthetic patient.
2. A collection request is created (S33.02: by a person; S33.05: proposed by the CIO and approved by a human, S32.05).
3. The request goes through CIP chat or PHR to the patient, with consent captured.
4. The response is validated (code, unit, range, time) and submitted to the EMR inbox (S29.07 or S30.06) with channel, source, consent and package version.
5. A clinician accepts or rejects it in the EMR inbox (S31.01).

**Pass criteria**
- Nothing is sent to the patient without approval; an ambiguous identity sends nothing.
- The submission is held and shown as patient-reported until accepted; it never appears as verified earlier.
- A replayed submission is a no-op (idempotency key). A failed delivery is retried, then dead-lettered and visible.
- Source, channel, consent and timestamp survive to the accepted record.
- S33.05 gives the same outcome as S33.02 plus a CIO trace; the CIO has no path that writes to the record.

**Needs:** S31.01; S29.02 to S29.08; S30.01 to S30.04, S30.06; S32.05 for S33.05.

---

## Scenario C: Hybrid workflow | row S33.03 (milestone M17)

**Steps**
1. A deterministic signal fires (as in Scenario A).
2. The CIO picks the matching agentic workflow package it is allowed to run (S28.09).
3. The CIO reads authorised longitudinal context through the EMR FHIR API (S32.02).
4. It invokes an installed Case Analytics module and receives structured findings (S31.04).
5. It prepares a summary with sources, limits and uncertainty (S32.04).
6. A clinician reviews it and accepts, rejects or defers; the decision is recorded (S32.06).

**Pass criteria**
- A runtime without `agent-exec` refuses the package. The CIO runs it only advisory.
- Every statement in the summary points to a source or analytic result; what is not known is said.
- The summary is labelled as a recommendation, not a verified fact; no order, prescription or record write happens.
- The decision log shows package version, data read, tools called, findings, uncertainty and the human decision.

**Needs:** Scenario A; S28.08, S28.09; S32.01 to S32.06; S31.04.

---

## Scenario D: Population monitoring | row S33.04 (milestone M17)

**Steps**
1. A cohort package is published and installed in Cohort Analytics (companion install, S25.11, or the Cohort install list).
2. Permitted synthetic cohort data is analysed.
3. A population-level signal is produced (S31.06).
4. A report is prepared for authorised users.
5. The Connectome shows the package, analytics and evidence links (S31.07).

**Pass criteria**
- The population signal carries no patient identifier and is stored apart from patient-level alerts.
- The report names package version, cohort definition, data window and limits.
- The Connectome shows the same package version and its review state.

**Needs:** W82 (S25.11); W64 (S23.07); S31.06, S31.07; W83 (S25.12).

---

## Demo 1: one package, two FHIR systems | row S27.11 (milestone M11)

**Steps**
1. Two sources run at once: our EMR with the ABDM pack installed, and stock HAPI with the US Core pack. Each has a source config in the registry (S27.02).
2. Both are read through the adapter interface (S27.03) into the canonical contract (S27.05).
3. The same compatible package (a form plus a recommendation) is installed once and runs against both.
4. Inbound data is checked per source (S27.04); mapping runs (S27.06).
5. Outbound data (a form extract) is checked against each target's pack.
6. One provider's config is replaced by another server (S27.12).

**Pass criteria**
- Both systems feed the same canonical contract; the same package produces the same suggestion for equivalent synthetic patients.
- Original coding and source provenance are kept beside the normalised data.
- A lossy, ambiguous or unsupported mapping appears in the report; nothing is guessed.
- Outbound data that fails a target's profile is refused with the reason.
- A package needing an unconfigured profile cannot install silently (S27.10).
- Replacing a source needs a config change only, no code change.
- No claim of universal compatibility: unsupported profiles and resources are listed.

**Needs:** W09, W43, W10 to W14 (M2); W20 (S20.05); W22 to W25 (S21.01 to S21.04); S27.01 to S27.10, S27.12.

---

## Scenario E: CIP chat to accepted record | rows S29.07 (M13), S33.02 (M15)

**Steps**
1. A pathway authored in VCF is published and installed (CIP reads it from the package cache, S29.03).
2. CIP starts the task in the test chat connector, captures consent, links identity.
3. Multi-turn answers are collected; free text becomes structured values only with confidence, else CIP asks again.
4. A QuestionnaireResponse with Provenance goes to the EMR inbox.
5. A clinician reviews and accepts it.

**Pass criteria**
- Skipped, partial, conflicting and invalid answers are handled, not guessed.
- Low-confidence parsing asks for clarification; an invalid value is refused.
- The inbox holds it unverified; acceptance is a clinician action with audit.
- CIP never reads or writes the EMR database directly.

**Needs:** S29.01 to S29.08; S31.01; W19 (S20.04).

---

## Scenario F: Sleep monitoring example | rows S30.08, S31.03 (milestone M15)

**Steps**
1. A sleep journal package (bedtime, wake time, duration, perceived quality) is authored in VCF and published.
2. The PHR installs it and shows the daily task and reminders (S30.05, S30.07).
3. The patient enters data in the PHR, or completes the task through CIP chat (S31.03).
4. With consent, the submission goes to the EMR inbox (S30.06); a clinician reviews and accepts.
5. Case Analytics reads accepted data only (S31.05); Cohort uses permitted aggregates only.

**Pass criteria**
- No sleep-specific code in the PHR core; a second journal needs no PHR code change.
- Patient-entered data is labelled patient-reported; selective sharing is honoured.
- Unaccepted data is not analysed unless explicitly chosen.
- One patient cannot read another's journal.

**Needs:** S30.01 to S30.08; S31.01, S31.03, S31.05; S28.03.

---

## Failure suite | row S33.06 (milestone M17)

Each case must fail safe and say why in words.

| Case | Expected result |
|---|---|
| Package needs a capability the app lacks | install refused or marked unsupported |
| Unsigned, tampered or checksum-failed package | not installed, not run |
| Package needs an unconfigured profile or terminology | blocked, nothing installed silently |
| Duplicate or replayed event or submission | one effect only |
| Out-of-order events where order matters | handled by the documented ordering rule |
| Required data missing | no alert or answer is invented; the gap is shown |
| Source or runtime unavailable | retry, then visible failure; the EMR keeps recording |
| Time zone offset (for example +05:45) | same result as UTC; dates compared with offsets |
| Permission denied (viewer, wrong patient scope) | refused before any data is read |
| Package used outside its declared intended use | refused or flagged for governance |

---

## Security and privacy suite | row S33.07 (milestone M17)

- Per-patient isolation in the PHR and the inbox; wrong-scope reads refused.
- Consent checked before collection and before sharing; revoked consent stops sharing.
- Data minimisation: signals and CIO reads carry references, not more data than needed.
- No patient data to an external LLM without the consent step; agent output stays advisory.
- Audit rows for collect, access, transmit, accept, acknowledge.
- Open findings 3 to 19 of `docs/SECURITY_REVIEW_S8_14.md` that touch the new surfaces are each answered (fixed, or accepted with a reason).
- Clinical status is displayed apart from technical test status; nothing reads "clinically validated" without a named reviewer and evidence.
