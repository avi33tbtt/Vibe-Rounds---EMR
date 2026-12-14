# FHIR source registry (S27.02)

> **PROTOTYPE. Synthetic data only. Not for clinical use.**

One JSON file per FHIR source, named `<source_id>.json`. The schema and the checks are in `src/interop/registry.js`; a malformed file is refused and named. To add a source, copy a file, change it and run `node --test test/interop-registry.test.js`.

| Field | What it says |
|---|---|
| `source_id`, `name` | Which source this is |
| `fhir_version` | `4.0.1` |
| `base_url` | A URL, or `{ "env": "NAME", "default": "URL" }` when it differs per machine. https, or http on loopback only |
| `profiles` | Canonical profile URLs. Empty: no profile is claimed |
| `terminology` | System keys of `contracts/coding-rules.json` |
| `capabilities.resources` | Per resource type: `read`, `search-type` |
| `auth.type` | `none`, `bearer`, `basic`, `client-secret`, `smart-backend`, `custom-headers`. **Never a credential** |
| `verified` | `true` only after the file was checked against the running server |
