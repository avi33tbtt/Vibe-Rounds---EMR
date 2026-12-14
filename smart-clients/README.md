# SMART client files (S19.09c)

One JSON file per client, named `<client_id>.json`, holding **public keys only** (no secret, no key URL). A client starts with `"enabled": false` and is switched on only by the person named in `reviewed_by`.
The rules and the checks are in `docs/SMART_DESIGN.md` section 2 and `src/smart/clients.js`. This folder holds no real client yet. Never put a private key here.
