# Programme: VibeRounds FHIR stack
> **PROTOTYPE. Synthetic data only. Not for clinical use.** Written 2026-12-08.

Read in this order: `MASTER_PLAN.md` once, then `TRACKER.md` every time.

## "do next"
Start a new chat and say: *"Read program/README.md and program/TRACKER.md in https://github.com/avi33tbtt/Vibe-Rounds---EMR and do next."*

**Commands:** `do next`, `do next small`, `do S2.03`, `run tests`, `split S6.06`, `status`.

## Save the session limit (free plan)
- One task per chat. Start a new chat for the next one.
- Clone shallow (`git clone --depth 1`), only this repo and the repo named in the row.
- Read only `TRACKER.md`, the one stage file and the part of the repo plan for that row. Never read a large file whole: use `grep -n`, then read the lines needed.
- Keep replies short. Do not repeat file contents in chat.

## Split before building
Size every row before writing code:
| Size | Meaning | Action |
|---|---|---|
| S | about 150 changed source lines and 80 test lines at most, one module or screen | build it |
| M or bigger | over that, or more than one module, or the row names several tasks (for example "T-062, T-063, T-064") | **split first** |

To split: add sub-rows (`S6.10a`, `S6.10b`) in `TRACKER.md`, each size S with its own "done when". Then build only the first one. If splitting used much of the session, deliver just the updated tracker and stop. Tick the parent row only when all its sub-rows are done.
If a task turns out bigger while building, stop, deliver what is complete, and add the rest as a sub-row.

## `do next`
1. Clone as above. If a clone fails, stop and say so. If the last delivered change is not in the repo, say so and stop.
2. Take the first `[ ]` row, or the row you name. `[~]` rows are waiting for tests: mention them, do not rebuild them. Rows that are themselves test rows (stage S0) are done with `run tests`.
3. Apply the split rule.
4. Build the one task. Do not run the full test suite (saves the limit); a quick syntax check or the changed module's selftest is fine.
5. **Give the changed and new files only, as a zip**, one zip per repo, paths relative to that repo's root, including the updated `TRACKER.md` (in the EMR zip). Say which repo each zip goes to. List files to delete separately.
6. Mark the row `[~]` (built, not tested). Mark `[x]` only if its "done when" check was really run and passed.
7. **Ask exactly: "Run tests, or do next?"** and stop.

## `run tests`
1. Clone the latest main. If the last zip is not pushed yet, ask for it.
2. Run the checks for the `[~]` rows (or the current S0 row), report honestly, fix failures.
3. Deliver a zip of any changed files with the updated tracker, mark passed rows `[x]`.
4. Ask: "Do next?"

Pull the latest main just before zipping, so newer work is not overwritten.
Rows marked [Owner] are yours; Claude prepares the material and waits.

For programme rows, these rules override the protocol written in any repo's own plan.
