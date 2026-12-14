# SMART client files (S19.09c)

One JSON file per client, named `<client_id>.json`, holding **public keys only** (no secret, no key URL). A client starts with `"enabled": false` and is switched on only by the person named in `reviewed_by`.
The rules and the checks are in `docs/SMART_DESIGN.md` section 2 and `src/smart/clients.js`. This folder holds no real client yet, only the switched-off test app. Never put a private key here.

`test-app.json` (S19.09f) is the client file of `scripts/smart-test-app.js` (`npm run smart:test-app`), switched off. To try it: set `enabled` to `true` and `reviewed_by` to your name, start the EMR with `EMR_PUBLIC_URL`, start the app with `EMR_FHIR_BASE=<EMR_PUBLIC_URL>/api/fhir`, open a chart and press "Open app". It is the only client file here and holds no key (a public app uses PKCE only).
