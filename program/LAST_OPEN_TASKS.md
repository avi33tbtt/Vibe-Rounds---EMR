# Last open tasks

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Created 2026-12-14. Short list of things that are decided later, by a person, and that block or limit other rows. A task leaves this list only when its "Done when" is true. Newest rules first inside a task.

## G1. Governance plan: who is a clinician, how many, which roles

**Status: OPEN. Default: 0 = unclear.**

Why it is here: the owner decided (2026-12-14, D-26n) that an item with `origin: ai-draft` goes above `draft` only after clinicians review it, but who counts as a clinician and how many are needed has not been planned. Until it is planned the number stays **0**, and **0 means unclear, not "none needed"**: an ai-draft stays `draft`, even with a full review record.

Where the number lives: `governance-policy.json` in the Marketplace repo (`clinicalReviewersRequired`, `clinicianRoles`). The checker (`scripts/check-governance.js`, `scripts/package-v2-schema.js`) reads it; a missing or invalid file also means 0. Today the file says 0 and `node scripts/check-governance.js` prints "governance policy: 0 = unclear".

To decide (all in one sitting, then write the answers into `DECISIONS.md` and set the file):
1. Who counts as a clinician: which roles (for example physician, nephrologist, nurse practitioner, pharmacist) and what proof of that (a name and role in the record is all the checker can see).
2. How many distinct named reviewers an item needs to go above draft, and whether it differs by type or by risk (a form, a rule, an agentic workflow, a hybrid) or by permission class (`alert` and below only, today).
3. Whether one clinician is enough for `reviewed` and how many `endorsedBy` bodies make `endorsed` (Q5).
4. Whether a reviewer may review their own work, and what happens when a reviewer leaves (their old reviews stay valid? are re-reviewed?).
5. How long a review stays valid (a date after which it must be repeated) and what a new version needs (a full new review or a change review).
6. Where the review is recorded and who may change the policy file (owner only, like `trusted-keys.json`?).
7. Who is the first named clinician (this is Q10 / D-26k).

Done when: the answers are in `DECISIONS.md`; `governance-policy.json` has a number of 1 or more and a non-empty `clinicianRoles`; the Marketplace tests pass with it; `node scripts/check-governance.js` prints the new policy line. Only then can any ai-draft item be set to `reviewed`, and only with that many named clinicians in its review record.

Rows waiting for G1: W95, W72 (the review levels part), W08 (S18.05, what is installed on first start), S25.14 and S25.15 (first release of content), and every row that would move AI-written content above `draft`.

## Other open points found while building package v2 (2026-12-14)

| # | Point | Where it came from | Done when |
|---|---|---|---|
| G2 | Run the VCF, Case and Cohort readers and the VCF installer against a v2 copy of the Marketplace | W73 | DONE at T11 2026-12-14: VCF, VCC, Case and Cohort suites pass against the current Marketplace; W73 ticked |
| G3 | Server routes now run on PostgreSQL (T11, 543 pass). Still open: browser pages; make `public/pathways.js` and `public/pathway-fill.js` send `publisher` when a result carries one | W74 `[x]` | a two-publisher browser check passes (npm test with a database already passes) |
| G4 | The three VCF forms with install-list status `reviewed` have no reviewer record; show them as draft in the EMR (Q6) | F4 in `docs/PACKAGE_V2_DESIGN.md` | S25.07 shows them as draft with a technical "released" mark |
| G5 | The private signing key and who holds it (Q4); a real `release.json` signature | W76 | the owner generates the key; `trusted-keys.json` updated by the owner |
| G6 | A terminology record's own `publisher` field names the code-system owner, which collides in name with the package `publisher`; rename in a later version if it ever matters | W73 finding | decided, or accepted as it is |
| G7 | Wire the governance policy into every list validation caller once G1 is set (today the default file is read automatically, so nothing to do unless a caller passes its own policy) | S25.04b | checked with the policy set to 1 |
| G8 | Run the HL7 validator test where `packages.fhir.org` is reachable (CI or the owner's machine): download `validator_cli.jar`, then `EMR_FHIR_VALIDATOR_JAR=<path> EMR_TEST_ADMIN_URL=<url> node --test test/fhir-validator-db.test.js`; fix any finding | W09 `[~]` (S19.03d) | the test passes with 0 errors; S19.03d and W09 ticked |
