# SMART on FHIR for the EMR: design note (S19.09a, W43)

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-14. Decision D-19e: bearer token now, SMART Backend Services for server to server, SMART launch because the owner kept it in S19.09. Standard: SMART App Launch 2.x (permission-v2 scopes) with the Backend Services profile. No certification is claimed.

## 1. What is built and what this adds
Today the FHIR read layer (`/api/fhir`, S19.03) sits behind the EMR's own session cookie (`SameSite=Strict`). Nothing outside a signed-in browser can call it. SMART adds two doors to the same layer, with the same permission and audit rules:
1. **Backend client** (a server, no person): `client_credentials` with a signed JWT (private key). Gets `system/` scopes.
2. **App** (a person in front of it): authorization code with PKCE S256, started from the EMR (EHR launch) or by the app (standalone launch). Gets `patient/` or `user/` scopes.

## 2. Rules (they decide every later row)
- **Never more than the person or the role.** Effective access = the client's registered `role` ceiling, and for an app also the signed-in user's own role, and the granted scopes, and the patient context. The least of these wins. A scope never adds a permission the role lacks (a lab client with `system/Condition.rs` still reads no Condition).
- **Read only.** Scopes are `r` and `s` only. `c`, `u`, `d`, SMART v1 scopes, granular scopes, `offline_access` are refused with a reason (`invalid_scope`), never dropped silently. See `src/smart/scopes.js`.
- **Clients exist only as reviewed files** in a folder (one JSON per client, public keys only, `enabled` false until reviewed, `reviewed_by` named). No dynamic registration, no client secret stored, no key URL fetched (the server makes no outbound call). See `src/smart/clients.js`.
- **Tokens are opaque.** 32 random bytes; only the SHA-256 is stored (the pattern of sessions). Backend access token 5 minutes; app access token 15 minutes; authorization code 60 seconds, single use, bound to client, redirect URI and PKCE challenge. No refresh tokens in v0.
- **Backend authentication:** `private_key_jwt`, algorithms RS384 and ES384 only. Checks: `iss` = `sub` = client_id, `aud` = the token endpoint URL, `exp` within 5 minutes, `jti` never seen before (stored until expiry), `kid` in the client's keys. Any failure is `invalid_client` with no detail.
- **PKCE S256 is required** for every app, public or confidential. `plain` is refused. Redirect URIs match exactly.
- **`aud` must be the FHIR base** of this server (`EMR_PUBLIC_URL` plus `/api/fhir`), so a token for another server is not accepted and ours is not usable elsewhere.
- **Patient context:** a `patient/` token carries one patient id. Read of another patient's record, or a search without or with another `patient`, is refused. Chosen by the EHR launch, or by the user in a picker (standalone, `launch/patient`).
- **Audit:** every token issued or refused, and every read or search by a client, is written with the client id (`client:<id>`) as the actor, and the user id when there is one. The audit row is written before the answer (fail closed), as today.
- **Bearer is accepted on `/api/fhir` only.** Every other `/api` route keeps the session cookie alone. A bearer token cannot sign in, change a record, or reach the admin routes.
- **Throttle** on the token endpoint (the existing throttle, keyed by client and address).

## 3. Flows
**Backend:** client signs a JWT, `POST /api/fhir/auth/token` (`grant_type=client_credentials`, `client_assertion_type=...jwt-bearer`, `scope=system/Observation.rs`) gives `{access_token, token_type: Bearer, expires_in, scope}`; then `GET /api/fhir/Observation?patient=...` with `Authorization: Bearer`.

**Standalone app:** the app reads `/.well-known/smart-configuration`, redirects the browser to `authorize` with `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`, `aud`, `code_challenge`, `code_challenge_method=S256`. The EMR needs a user. Because the session cookie is `SameSite=Strict` it is **not sent** on a navigation from another site, so the authorize page shows the EMR sign-in first (a same-site step), then the consent screen (client name, scopes in words, patient chosen), then redirects with `code` and `state`. The app swaps the code at the token endpoint.

**EHR launch:** in an opened chart the doctor presses "Open app". The EMR makes a one-time `launch` id bound to user, patient and client (valid 5 minutes), and opens the app's registered `launch_uri` with `iss` and `launch`. The app sends the browser to `authorize` with that `launch` (scope `launch`); the patient is taken from it, not asked.

## 4. Where the well-known file lives
The FHIR base is `/api/fhir`, so the document is `/api/fhir/.well-known/smart-configuration`. It, the token endpoint and the authorize page are the only routes served without a session; `createApp` gets an `openRoutes` hook that runs before the session gate. The document lists only what is built (`src/smart/discovery.js`), so it never points at a missing endpoint.

## 5. Row split
| Row | Content | Needs |
|---|---|---|
| S19.09a | This note | none |
| S19.09b | Scope parser, client registry, discovery body (pure modules, tests) | S19.09a |
| S19.09c | Token store (migration), backend client token endpoint, bearer on `/api/fhir`, scope and role enforcement, audit, well-known route, CapabilityStatement `security` | S19.09b |
| S19.09d | Authorization code with PKCE, standalone launch, consent screen, patient context, `patient/` and `user/` enforcement | S19.09c |
| S19.09e | EHR launch: "Open app" in a chart, launch id, `iss` and `launch` | S19.09d |
| S19.09f | Test app (a small page and script) that launches from the EMR and reads only within its scopes; a backend client reads and is refused outside its scopes. Done-when of S19.09 | S19.09e |

## 6. Not claimed
No ONC or other certification. No dynamic client registration, no UDAP, no refresh or offline tokens, no `id_token` and OpenID Connect profile (`openid` and `fhirUser` are accepted only when S19.09d adds them, today they parse but nothing issues an id token), no granular scopes, no write scopes, no token introspection or revocation endpoints (a short life is the control), no jwks_uri. Real deployments need HTTPS (`EMR_PUBLIC_URL` with `https`); over plain http only loopback addresses are accepted by the client registry.

## 7. Open points for the owner: answered 2026-12-14 (D-19g, the proposed answers accepted)
1. App access token life: 15 minutes proposed; longer needs refresh tokens (not built).
2. Whether the consent screen may be skipped for a client the owner marks `trusted`: proposed **no** (every launch shows consent) until a clinician and the owner say otherwise.
3. `EMR_PUBLIC_URL` must be set for any non-loopback host; the server refuses to start SMART without it (S19.09c: SMART is switched off and the EMR starts, with a warning naming the setting).

## 8. What S19.09c built (2026-12-14)
- `POST /api/fhir/auth/token` (form encoded, `client_credentials`, `private_key_jwt`) and `GET /api/fhir/.well-known/smart-configuration`, both served without a session through `openRoutes`; the discovery body lists only `client_credentials`.
- Checks on an assertion (`src/smart/jwt.js`): RS384 or ES384 only, `kid` registered with the same algorithm, signature, `iss` = `sub` = client id, `aud` = the token endpoint, `exp` within 5 minutes (30 s skew), `jti` never used before (`emr.smart_jti`). Every failure is a bare `invalid_client`; the reason goes to the server log only.
- Scope: the request may only ask for what the client file registered (wildcards cover the six types), `system/` only; anything else is `invalid_scope` in words. A token lives 300 s; only its SHA-256 is stored (`emr.smart_token`).
- Bearer is honoured on `/api/fhir` only and a bad bearer is never replaced by a cookie. The client file is read at every call, so switching a client off or lowering its role acts at once (a token is not a copy of the rights).
- `guard.authorize`: role first, then scope; `r` for a read, `s` for a search; read only. Every other `authorize*` function treats a SMART client as not signed in. Audit actor is `client:<id>` with the client's role; reasons `scope-not-granted`, `bad-client`, `bad-scope`, `bad-request`, `bad-token`, `throttled`.
- Token endpoint throttle: 8 attempts per 15 minutes per address and client id (in memory, cleared by a success).
- Not yet at S19.09c: authorization code, launch, consent, patient context (built in S19.09d, section 9), EHR launch (e), the test app (f).

## 9. What S19.09d built (2026-12-14)
- `GET /api/fhir/auth/authorize` is served without a session (the cookie is `SameSite=Strict`, so a visit from another site has none). The app and return address are checked first: a fault there is a page, never a redirect. Every other fault goes back to the app as `error` and `state`. `state`, PKCE `S256` and `aud` (our FHIR base) are required. `patient/` scopes need `launch/patient`; `launch`, `openid`, `fhirUser`, `offline_access`, system scopes and anything the client file did not register are refused in words.
- The page asks the person to sign in (the same sign-in as the EMR: throttle, audit, cookie), then shows consent: the app, the person, the scopes in words, and a patient picker (a read of Patient, audited). Consent is never skipped (D-19g). The two posts accept the EMR's own origin only; the pages hold no script. An admin, or a client whose role reads nothing, gets no code.
- The code lives 60 seconds, is used once (atomic update), and is bound to app, return address, PKCE challenge, person and patient. A wrong verifier, address or app, an expired code or a switched-off account is a bare `invalid_grant`. A used code seen again takes back the token it made.
- App token: 15 minutes, no refresh token, bound to the person and, with `launch/patient`, to one patient (`patient` in the answer). A confidential app also signs an assertion; a public app must not.
- Enforcement (`guard.authorize`): the person's role AND the app's role ceiling AND the scopes; `patient/` scopes reach only the chosen patient (a record of another patient, a search without or with another `patient`, and a missing id all give the same 403); `user/` scopes reach what the roles allow for any patient. The person's role is read at every call, and a switched-off account ends its tokens at once. Audit actor is `client:<id>` with the person's user id.
- Not claimed: id tokens (`openid`, `fhirUser`), refresh, introspection and revocation endpoints. (EHR launch: section 10.)

## 10. What S19.09e built (2026-12-14)
- **Open app:** on an opened chart the page shows an app list (`GET /api/fhir/auth/launch-apps`: enabled apps with a `launch_uri` whose client file lists the `launch` scope, and only for a person whose role reads a clinical record) and an "Open app" button. The button calls `POST /api/fhir/auth/launch` with `client_id` and `patient`. The call needs the session cookie, the EMR's own origin and JSON; a bearer token is not a way to launch. The person's read of that patient is checked and audited.
- **Launch id:** 32 random bytes, 5 minutes, used once, only its SHA-256 stored (`emr.smart_launch`, migration 0013), bound to app, person and patient. The answer is the app's `launch_uri` with `iss` (our FHIR base) and `launch`.
- **authorize with `launch`:** the scope `launch` needs a `launch` id (and the app a `launch_uri`); `launch` with `launch/patient` is refused (the patient comes from one place); a `launch` id without the scope is refused. The consent page checks the id is open, for this app and made by the person now signed in, then shows the patient (no picker; a patient field sent by the browser is ignored). The id is used up at the decision, atomically, and also on Deny. A wrong person, wrong app, used, expired or unknown id goes back to the app as `invalid_request` and is audited as `bad-launch`.
- **Token:** the code carries the launch's patient, so the token is bound to that patient exactly as in the standalone flow (section 9). Consent is still never skipped (D-19g).
- Not claimed: the test app (f), id tokens, refresh. Apps must be given a `launch_uri` in their client file (https, or http on loopback).

## 11. What S19.09f built (2026-12-14)
- **Test app:** `scripts/smart-test-app.js` (`npm run smart:test-app`, needs `EMR_FHIR_BASE`) is a separate small site. It accepts `iss` only for the one EMR it is set up for, reads the discovery document, starts PKCE S256 with the `launch` id, and on return exchanges the code and tries four reads: the open patient and that patient's observations (expected 200), Condition and a search with no patient (expected 403). A `state` is good once. Its client file `smart-clients/test-app.json` ships switched off; its README line says how to switch it on.
- **Discovery** now lists `launch-ehr`, `context-ehr-patient` and the `launch` scope.
- **Two faults found only by a real browser** (`test/browser/smart-launch.check.py`): (1) the pages send `Referrer-Policy: no-referrer`, so a browser sends `Origin: null` on the consent form post; the same-origin check now accepts `null` only when `Sec-Fetch-Site` says same-origin (a cross-site form, or `null` with no fetch metadata, is still refused). (2) A browser holds a redirect after a form post to the page's `form-action`; the consent page (and only it) now names the registered return origin of the app, so the code can reach the app. Both also affected the standalone flow of S19.09d.
- **S19.09 done-when met:** a test app launches from the EMR and reads only what its scopes allow; a backend client gets a token and reads, and is refused outside its scopes.
- Not claimed: id tokens, refresh, introspection and revocation, dynamic registration, a certified SMART server.

