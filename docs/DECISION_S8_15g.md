# S8.15g: decisions for the owner before the `v0.1.0-demo` tags

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Prepared 2026-12-11. Nothing here is decided on your behalf: the "suggested" column is Claude's view, change any of it. Findings are in `docs/SECURITY_REVIEW_S8_14.md` (1 and 2 are fixed). Size S means a change of about 150 source lines or less in one module.

## A. Findings 3 to 19: fix before the tags, or accept

| # | Where | Finding (short) | Fix size | Suggested | Your choice |
|---|---|---|---|---|---|
| 3 | EMR | Sign-ins, failures and sign-outs not audited | S (new migration) | Fix | |
| 4 | EMR | App connects as table owner; could disable append-only triggers | M (separate migration owner and runtime login, stack set-up) | Accept for demo, document | |
| 5 | EMR | No way to change a password or switch an account off | S to M (admin routes) | Accept for demo (users.manage later) | |
| 6 | VCF | Admin routes have no sign-in (off by default) | M | Accept: loopback only, off unless `STACK_VCF_ADMIN=true` | |
| 7 | VCC | Standalone it listens on every address | S (default 127.0.0.1) | Fix | |
| 8 | EMR, VCC | No Host header check | S each | Fix | |
| 9 | EMR | Backup file unencrypted | S to M | Accept: keep on an encrypted disk, documented | |
| 10 | EMR, VCC | No HSTS; VCC has no CSP | S each | Fix | |
| 11 | Cohort | `reviewer` can delete batches without the import password | S to M (own permission) | Fix | |
| 12 | Case, Cohort | Request size up to 512 MB / 10 GB | S (small default, large on import route only) | Fix | |
| 13 | Case, Cohort | Listen on every address standalone | S each (default 127.0.0.1) | Fix | |
| 14 | Market | No signature check in the apps' readers | M to L across apps | Accept for demo; sign the Marketplace release (B below) | |
| 15 | Case, Cohort | DB TLS certificate not verified (remote DB only) | S | Fix, or accept: local stack does not use it | |
| 16 | Case, Cohort | No CSP, frame protection, Host check; `X-Powered-By` | S to M | Fix the headers; accept `innerHTML` use | |
| 17 | Cohort | CORS `*` on every route | S | Fix | |
| 18 | Case, Cohort | FHIR fetch allows private-network addresses | S (set or block) | Fix | |
| 19 | Stack | Case and Cohort share accounts and audit log | decision | Decide if sharing is wanted (S8.13 owner check) | |

If you agree with the suggestions: fix 3, 7, 8, 10, 11, 12, 13, 15 (or accept), 16, 17, 18 as rows S8.15g1 to S8.15g?, grouped per repo (EMR, VCC, Case, Cohort), each size S; accept 4, 5, 6, 9, 14 and 19 (after your answer) into the KNOWN-LIMITS files, which already list them as open.

## B. Sign the Marketplace release (needed for its tag)
CI requires `index.sig.json` on a `v*` tag, and the repo has none. Only you hold the private key (public key id `ed25519:6d025bfb5b258b17` is in `trusted-keys.json`). Steps from `docs/PUBLISHING.md` in the Marketplace repo: on your own machine, offline, from a CCIS checkout run
`node ccis-sign-cli.js sign --market <Marketplace repo> --key <private.pem> --at <UTC time>`, commit `index.sig.json`, then tag. Any later change to `index.json` makes it stale, so sign last. Never put the key in a repo or in this chat.

## C. Also yours before the tags
- S8.09: browse the connectome (DM2 and HTN, four modes, Reviewed only and Show all). The drawn picture was never seen in a browser.
- S5.02 and S7.10c clinical review: without them everything stays draft, which the KNOWN-LIMITS files say plainly. You may tag as a draft demo.
- Tag names: `v0.1.0-demo` in each of the six repos (confirm).

Reply with, for example: "fix 3, 7, 8, 10, 11, 12, 13, 16, 17, 18; accept the rest; tag as draft demo", and Claude splits the fixes into rows.
