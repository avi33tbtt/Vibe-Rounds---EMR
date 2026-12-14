# Stage S18: Marketplace tab in the EMR (sync, install, uninstall)
> **PROTOTYPE. Synthetic data only. Not for clinical use.** Added 2026-12-14 (owner request: "add marketplace tab, sync marketplace, install, uninstall elements, pathways").

**What it is.** An admin opens a Marketplace tab, syncs the Marketplace, sees every element, relation set, pathway (trajectory) and pack it offers, and installs or uninstalls them one at a time. The engine already reads the installed folder on every request, so a change shows in the workspace with no restart. The Case app has the same idea (S3.10: `market-install.js`, `market-routes.js`, `market-ui.js`, permission `market:admin`); the EMR follows its shape but keeps its own record (`installed.json`, format `emr-installed-content/1`), so S14.02's CLI install keeps working.

**Decisions taken while planning (owner can change)**
- D-18a: install is per item; a pack brings its parts; a part of an installed pack stays until the pack is uninstalled. A newer version of the same id replaces the older one.
- D-18b: an element or pathway that other content still names may be uninstalled; the engine shows the gap (D-14f), it never hides it.
- D-18c: admin only (a new permission `market:admin`, as in the Case app); every install, uninstall and sync is audited and kept in the record's `history`.
- D-18d: everything is verified (sha256) before anything is written; one rename swaps the folder, so a fault changes nothing, and an altered installed folder is refused, not repaired.
- D-18e: which items come installed on first start (S13: DM2, HTN and CKD yes; heart failure and COPD no) is **an owner decision**, S18.05.
- Open: the Marketplace `fhir/` snapshot of VCC's reader may not hold `encyclopedia/` and `install-list.json`, which the EMR reads. S18.02 checks this first and says so; it does not guess.
