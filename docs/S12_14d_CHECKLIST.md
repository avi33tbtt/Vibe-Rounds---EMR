# S12.14d: connect the live EMR and VCF (owner checklist)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Prepared 2026-12-12 for row S12.14d. Nothing here has been run on Render.

Live apps: EMR https://vibe-rounds-emr.onrender.com/ , VCF https://viberounds-context-forms-vcf-s2u5.onrender.com/

## 1. Make one shared token (on your own machine)
```
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```
48 hex characters; the rule is 16 to 200 printable characters, no spaces. Use the **same** value in both apps. Do not paste it into chat or commit it.

## 2. Render environment variables
| App | Name | Value |
|---|---|---|
| VCF | `VCF_API_TOKEN` | the token |
| VCF | `VCF_ALLOWED_HOSTS` | `viberounds-context-forms-vcf-s2u5.onrender.com` (Render's `RENDER_EXTERNAL_HOSTNAME` is added by itself) |
| EMR | `EMR_VCF_URL` | `https://viberounds-context-forms-vcf-s2u5.onrender.com` |
| EMR | `EMR_VCF_ALLOWED_HOSTS` | `viberounds-context-forms-vcf-s2u5.onrender.com` |
| EMR | `EMR_VCF_TOKEN` | the same token |

Host names only, no `https://`, no port, in both allow-lists. Save; Render restarts each app.

## 3. What VCF needs before a suggestion can appear
- On VCF's admin page, activate the relation `core.fever-relations` (fever -> Body temperature) and install it if the list is empty.
- If that relation is still a draft, switch **Demo mode ON** on the admin page (it is kept in memory, so a VCF restart returns it to OFF).

## 4. Run the smoke test (any machine with Node 18 or newer, in the EMR repo)
```
SMOKE_EMR_URL=https://vibe-rounds-emr.onrender.com SMOKE_USER=<a doctor account> SMOKE_PASSWORD=<its password> npm run smoke:live
```
Expected: `ok` for 9 steps, then `PASS`. A failure prints `FAIL at step "<name>": <reason>`.

| Failing step | Likely cause |
|---|---|
| sign in | wrong account, or the EMR is still waking up (free Render apps sleep; retry after a minute) |
| get suggestion, "VCF unavailable" | an EMR variable is missing or misspelt, hosts differ between the URL and the allow-list, or the tokens differ (VCF answers 401) |
| get suggestion, "was not suggested" | relation not activated, or draft and demo OFF |
| save form / not suggested again | tell me the message |

The test leaves one synthetic patient ("Synthetic, Smoke <timestamp>") in the EMR; the EMR has no hard delete.

## 5. Then
Tell me the result. S12.09d (check the live apps and the pathway panel) comes after this. The VCF admin page and `/ui` stay public on Render (see S12.14b); say if you want them behind the token too.
