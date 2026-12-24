# Performance

Measured on the private production system and on local copies of its data. Nothing here measures the demo in this repository.

## Production: record storage

| Measurement                         | Before                   | After             |
| ----------------------------------- | ------------------------ | ----------------- |
| Database save, median               | 921 ms (27 saves)        | 88 ms (22 saves)  |
| Loading the whole workspace, median | About 376 ms (514 loads) | 515 ms (13 loads) |

- The two groups are ordinary edits from different hours, not a controlled test. The samples are small, but the slowest save after the switch (256 ms) was faster than the fastest before it (430 ms).
- The 22 saves are from December 23 and 24, 2026, before version history was added. An earlier edition gave 123 ms, from the first 7 of them.
- Times cover the database request, not the whole wait in the app.
- The switch moved 956 records in 0.53 seconds.
- The backend returned no server errors in about 1,900 requests over 24 hours. About 190 of them came after the switch.

## Local tests: record storage

Median of seven runs on Postgres 16 with 546 tasks, 1.95 MB in total. Times leave out the network and vary by computer.

| Operation          | One document | One row per record | Data moved         |
| ------------------ | ------------ | ------------------ | ------------------ |
| Read one task      | 52 ms        | 3 ms               | 1.95 MB to 1.5 KB  |
| Find overdue tasks | 54 ms        | 16 ms              | 1.95 MB to 548 KB  |
| Update one task    | 261 ms       | 20 ms              | 3.88 MB to 56 KB   |
| Load everything    | 45 ms        | 64 ms              | 1.95 MB, unchanged |

All 1,403 answers compared between the two storages were the same.

## Production: incremental sync

Released December 24, 2026.

| Measurement                                                                | Result                                          |
| -------------------------------------------------------------------------- | ----------------------------------------------- |
| Check with nothing new                                                     | 227 to 239 bytes, 129 ms median (56 checks)     |
| Check that brings changes                                                  | 7.4 to 8.0 KB, 307 ms median (8 checks)         |
| Full download it replaces                                                  | 784 KB compressed, 372 ms median (22 downloads) |
| Edit made in ChatGPT, until the open website fetched it                    | About 2 seconds, one edit                       |
| Edit made through the Claude connection, until the open website fetched it | About 7 seconds, one edit                       |

Sizes and times come from the backend logs of December 24, 2026, for one website and one owner. They cover every website check logged that day, during short sessions that included the release tests. The full downloads are from the same day, just before the website release. Times cover the backend, not the network. The two delays are single observations.

The website checks every 5 seconds while its page is visible. Traffic over a whole hour has not been measured in production.

## Local tests: incremental sync

551 tasks with an in-memory Postgres. Sizes are before compression, so they cannot be compared with the production sizes above.

| One check or edit               | Before          | After                 |
| ------------------------------- | --------------- | --------------------- |
| Check with nothing new          | 1.95 MB, 300 ms | About 200 bytes, 3 ms |
| Receive one edit made elsewhere | 1.95 MB, 478 ms | 27 KB, 146 ms         |
| Send one edit                   | 1.95 MB, 753 ms | 70 bytes, 156 ms      |

## Local tests: version history

Recording history makes a save slightly slower. Median of 60 saves of the longest note on Postgres 16:

| Save one long note        | Without history | With history |
| ------------------------- | --------------- | ------------ |
| Whole save in the backend | 12.6 ms         | 14.7 ms      |
| Database step only        | 5.7 ms          | 7.4 ms       |

In production, the 16 database saves logged after version history was added had a median of 95 ms, against 88 ms for the 22 before it. The samples are too small to show the effect of history alone.
