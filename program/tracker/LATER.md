# Tracker: later, not scheduled (read only when asked)

> Part of `../TRACKER.md`.

Rows are in chunk files. Find one with `grep -rn <id> program/tracker/LATER/` and open only that file.
New rows go at the end of the last chunk; start a new chunk if it would pass 4,000 bytes.

| Chunk | Holds |
|---|---|
| `LATER/LATER-01.md` | 15 notes, starting: Found 2026-12-12 (S13.02): Marketplace CI fails in `test/s … |
| `LATER/LATER-02.md` | 9 notes, starting: How to run all tests in a sandbox (2026-12-14): `apt-get u … |
