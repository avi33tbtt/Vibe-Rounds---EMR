# Instructions for Claude

1. Read `program/README.md` and `program/TRACKER.md` first. Follow them for every task.
2. **Size every task before writing code. Split anything M or bigger into S sub-rows first** (rules and size table: `program/README.md`, "Split before building"). Build only the first sub-row, deliver changed files as a zip, and stop. This protects the owner's free-plan usage limit.
3. If a task turns out bigger while building, stop, deliver what is complete, and add the rest as a new sub-row.
4. Do not run the full test suite unless the owner says `run tests`.
5. Keep replies short; never read large files whole (use `grep -n`, then read the lines needed); never read `program/TRACKER_ARCHIVE.md` unless asked.
6. Do not archive by hand: mark rows `[x]` and add log lines; `program/tools/archive.py` moves them on push.
7. Never write build notes in `program/tracker/`: append them to `program/logs/Sxx.md`. Do not read `program/logs/` unless a row needs it.
