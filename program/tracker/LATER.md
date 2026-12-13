# Tracker: later, not scheduled (read only when asked)

> Part of `../TRACKER.md`.

- Found 2026-12-12 (S13.02): Marketplace CI fails in `test/slice-e2e.test.js` (263 pass, 1 fail), the same on the commit before S13.02. The test needs the CCIS checkout, so it is skipped in a local run; because CI stops there, the later CI steps (including `check-market.js`) do not run.
- Found 2026-12-11 (S8.14c): finding 1 in `docs/SECURITY_REVIEW_S8_14.md` (analytics apps held the EMR owner login) is fixed (owner asked; stack tests 4/4). Finding 2 (no sign-in lockout) is fixed too (`test/login-throttle.test.js` 2/2). Findings 3 to 19 are open.
- Found 2026-12-11 (S8.02a): with the Marketplace clone beside VCC, `npm test` in VCC fails two selftests, `src/marketplace/encyclopedia.js` and `src/connectome/export-slices.js`: `encyclopedia/analytics-spec/dm.hba1c-recency/0.1.0.json: unknown type`. Market has a new `analytics-spec` type that VCC's encyclopedia reader does not know (all 36 pass without a clone). Needs a small VCC row; fits with S5.12c if the owner extends the format.
- Found 2026-12-12 (run tests, EMR): `test/feed-project-db.test.js` fails when the machine's time zone is not UTC (it compares a database date with a zone-less string, off by the zone offset; seen at +05:45). Passes with `TZ=UTC`, as in CI. Not fixed.
- Found 2026-12-12 (S12.06a): Cohort `disease-e2e-check.js` clears the text helpers, so its two V1 runs fail (passes with the registration order fixed in a scratch copy); `disease-v1-check.js` fails its first assertion (expects exactly four V1 analytics). Both are optional checks outside `npm test`.
- Found 2026-12-11: VCF `scripts/ui-check-shared.py` failed because it ignored slices (nothing activated) and tested the retired `mapper.html`; fixed in the VCF audit 2026-12-11, now passes (fill, builder, llm, preview; 1280 and 390; light and dark); `ui-check-admin.py` also passes. VCF refuses to install a `pathway` list entry (`not-installable`), part of S5.12b. Case DB tests collide if run in parallel on one database (25 files); they pass one at a time.
- Found 2026-12-11: `test/feed-project-db.test.js` (feed rows equal `mapResource`) fails when the machine's time zone is not UTC (here Asia/Katmandu, +05:45: expected 1646006400000, got 1645985700000, the zone offset); passes with `TZ=UTC`. Real VCF tests also needed the helper to activate VCF's shipped relations (S5.11); fixed in `test/helpers/real-vcf.js`. Still not run: S4.07i2b, i2c, i3 browser checks (no script exists), S3.08c and S3.09c (Case and Cohort repos), S5.16d admin screen check, S0.02 (your OpenRouter key).
- Draft codes (owner 2026-12-10): all codes today are draft placeholders; Claude may add draft codes where a row needs them (S3.06b3 vaccine codes; body temperature and the three fixture medicines before S6.09), marked unverified, never verified. Replacing them with real terminology is S10.
- VCF and VCC reading the feed tables directly (integration VCF EMR-3, VCC EMR-4). Needs an owner decision.
- Encyclopedia 6.4, 6.5 (suggestion response log, feedback to authors).
- EMR E7.2 CCIS FHIR Mode mapping.
- Case app IR10b, IR10c.
- CCIS Studio building analytics and publishing them, with their relations, to the Marketplace is the CCIS side; S7.04 and S7.12 only receive and check what arrives.
- The `CCIS_TASK_TRACKER.md` files belong to the CCIS side and are not part of this programme.
