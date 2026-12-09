# Connectome slices: one source of relationships for every app

> **PROTOTYPE. Synthetic data only. Not for clinical use.** Owner's direction, 2026-12-10. Design proposed by Claude, not yet built.

## Owner's direction
The Marketplace holds pathways (fever -> temperature -> 6 hourly temperature chart) and case and cohort analytics. The connectome sees all the connections, the user browses them, and it recommends in the EMR. VCF and both analytics apps can recommend from the same relationships, including from an uploaded case file. Each app gets relationships only for the modules it installs. The core is the connectome's interrelations.

## Proposed design
1. **Packages declare** what they need and produce, in codes (the fever chart needs temperature readings, and how many at what interval).
2. **VCC builds** the connectome from those declarations (structural edges) and from the clinical relations written in the Marketplace encyclopedia (fever requires temperature). VCC assembles and displays; it has no editing of its own.
3. **A slice** is the part of one released connectome that touches one package: its nodes, edges, requirements, versions and checksum. It holds knowledge only, never patient data.
4. **Published in the Marketplace** next to the package, so installing a module brings its slice. No app needs a running VCC.
5. **An app merges** the slices of its installed modules only, and recommends with one shared matcher (copied with provenance, same answer everywhere): patient codes in, then suggested, not enough data (what is missing) or no match.

## Rules that stay
- A clinical edge needs a named reviewer and evidence. Draft edges show only in demo mode, labelled (V-004, V-013).
- Co-occurrence never creates a relationship. Matching is by code, no LLM.
- Edges keep their ids and versions across slices; two versions of one edge are reported, not merged silently.

## Decided by the owner, 2026-12-10
The connectome is the source of truth for relationships. VCF and all apps fetch them from it and use them.
- Relationships are written and reviewed only in the Marketplace encyclopedia. The connectome is assembled from it.
- VCF's own relationships move into the encyclopedia with their review state unchanged (drafts stay drafts), then VCF reads slices (S6.16, S5.09). Until S5.09 is done VCF works as it does today.
- Forms stay in VCF; only the relationships move.
