# Stage S25: Product: publishers, trust, standard library
> **PROTOTYPE. Synthetic data only. Not for clinical use.** Added 2026-12-14 (owner: the work is now productization, not only integration).

**Aim.** Anyone can publish to the Marketplace (a person, a lab, a hospital, a government). Anyone running the EMR chooses what they trust and installs it. AI helps fill the Marketplace with a large set of drafts, clinicians review them, and the reviewed set becomes the **Vibe Rounds standard library**. Other publishers add their own beside it. Example of linked items (names are only an example): a snake bite pathway, its Case analytics and its Cohort analytics, each with its own publisher and review. Using the pathway in the EMR offers its linked analytics, and the user can install them straight from there. The Connectome shows content from Vibe Rounds, from one other publisher, from several, or from all.

**Decisions proposed while planning (owner can change; S25.01 confirms them)**
- D-25a: the Marketplace is open: anyone may publish. The EMR admin decides what to trust. Vibe Rounds is one publisher among many.
- D-25b: trust is two separate facts. WHO PUBLISHED (publisher id, proved by a signature) and WHO REVIEWED (named clinician or body, role, date, scope). Levels: `draft` (no reviewer), `reviewed` (named reviewer), `endorsed` (a body such as a ministry, a college or a lab vouches). A checksum alone proves the same bytes, not who made them.
- D-25c: ids carry the publisher (`publisher/id@version`). Two publishers can offer the same topic and neither replaces the other. A newer version replaces an older one of the same publisher only (D-18a keeps working inside one publisher).
- D-25d: AI-made items carry `origin: ai-draft` and stay `draft` until a named clinician reviews them. Drafts never install unless the admin turns on "allow drafts" (off by default; the demo may turn it on).
- D-25e: default EMR policy: install only `reviewed` or better, from publishers the admin trusts. The admin can add publishers and set the lowest level.
- D-25f: linked items: an item may list companions (for example a pathway lists its Case and Cohort analytics), each with its own publisher and review. Nothing installs another item without asking; a companion from another publisher is allowed and shown as such.
- D-25g: the Connectome can be filtered by publisher (one, several, all); every node and edge shows publisher and review level.
- D-25h: the standard library is a released list of reviewed items with versions, with written entry criteria.
- Open: how items are signed (the Marketplace has `trusted-keys.json`; S25.01 picks the scheme). The tab (S18.04) stays on today's format and gains publisher and review marks in S25.07.
