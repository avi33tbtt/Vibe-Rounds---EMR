# S8.14 security review

> **PROTOTYPE. Synthetic data only. Not for clinical use.** This is a limited review by Claude on 2026-12-11, not a penetration test or an independent audit.

## Part 1 (S8.14c): EMR, VCF, VCC
Method: read the sign-in, permission, audit and request handling code; probed a running stack; `npm audit` (EMR: 0 known vulnerabilities); searched for committed secrets (none found: EMR history, VCF and VCC current files).

| # | Severity | Where | Finding | Seen how | Suggested fix |
|---|---|---|---|---|---|
| 1 | High, **fixed 2026-12-11** | Stack | Case and Cohort are given the same database login as the EMR (`scripts/stack.js`, since S8.13b), so those processes can read and change the identified record in schema `emr`. Only their user-written SQL runs as `vibe_readonly`. | code | Done: login `vibe_analytics` with no rights on `emr` or `terminology`; EMR settings no longer passed to other apps. Tested. The processes still share one operating system user |
| 2 | High | EMR | No limit or lockout on failed sign-ins | 30 wrong passwords, all 401, then the right one worked | Throttle by account and address |
| 3 | Medium | EMR | Sign-ins, failed sign-ins and sign-outs are not audited | 0 audit rows after 31 attempts | Write an audit row for each (the `reason` check in migration 0003 needs a new migration) |
| 4 | Medium | EMR | The app connects as the owner of its tables (a superuser in the test set-up), which can switch off the append-only triggers on records and audit log | code, probe | A separate owner for migrations and a restricted login for running |
| 5 | Medium | EMR | No way in the app to change a password or switch an account off | no route calls it | Admin routes under `users.manage` |
| 6 | Medium | VCF | Admin and authoring routes have no sign-in: with `--allow-admin` any program or user on this machine can change which relations drive suggestions. Off by default; the stack opens it only with `STACK_VCF_ADMIN=true` | code | Keep off except while setting up; add sign-in before any shared machine |
| 7 | Low | VCC | Started on its own without `--allow-refresh` it listens on every network address, with no sign-in. The stack avoids this. It serves knowledge content, not patient data | code | Default to 127.0.0.1 |
| 8 | Low | EMR, VCC | No Host header check (VCF has one), so a DNS rebinding page can reach them. EMR cookies would not go with it; sign-in guessing (finding 2) would | foreign Host answered 200 | Accept only expected host names |
| 9 | Low | EMR | `scripts/backup.js` writes an unencrypted file (S8.14a) | code | Encrypt, or keep on an encrypted disk |
| 10 | Low | EMR, VCC | No `Strict-Transport-Security`; VCC pages have no Content-Security-Policy | response headers | Add both |

## Checked, no problem found
- EMR passwords hashed with scrypt; session tokens random and only their hash stored; 8 hour expiry; cookie HttpOnly and SameSite=Strict.
- EMR refuses non-JSON writes; permission is checked and audited before data leaves.
- EMR SQL: values are parameters; the text built into SQL is constants or validated role names. EMR pages use no `innerHTML`.
- VCF: refuses a foreign Host, limits body size, refuses cross-origin admin and authoring calls (read in code).
- VCC: read-only apart from the opt-in refresh, which checks caller, Host, Origin and content type; static files cannot leave `ui/`.

## Not looked at
VCF's and VCC's browser scripts for injection (VCF uses `innerHTML` with an escaping helper; every use was not checked), the browser-side LLM key handling, the terminology loaders, import of hostile files, and the operating system and PostgreSQL configuration.

## Part 2 (S8.14d): Case, Cohort, Marketplace
Not done yet.
