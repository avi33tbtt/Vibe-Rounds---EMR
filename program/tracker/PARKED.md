# Parked rows (not deleted)

> Part of `../TRACKER.md`. Taken out of the stage files on 2026-12-14 (owner: sort the tracker, FHIR-native direction, decision E-11). Full row text kept below. To revive a row, move it back into its stage file. Read only when asked.

Rows are in chunk files. Find one with `grep -rn <id> program/tracker/PARKED/` and open only that file.
New rows go at the end of the last chunk; start a new chunk if it would pass 4,000 bytes.

| Chunk | Holds |
|---|---|
| `PARKED/PARKED-01.md` | S8.12, S8.15 |
| `PARKED/PARKED-02.md` | S12.09, S12.13, S12.14, S12.17, S12.19, S14.11 |
| `PARKED/PARKED-03.md` | S14.12, S16.09, S0.10, Stage S9, S9. EMR ease of use and FHIR profiles, Stage S10, S10. Real terminology across the whole ecosystem, Stage S11 |
| `PARKED/PARKED-04.md` | S11. User guide |
