# Room in a visitor's workspace (V2.5)

A visitor of the public demo works in a database of their own, kept in memory: at most 384 pages
of 4,096 bytes (1.5 MiB). A change that does not fit is refused whole, with "workspace full".
This page answers one question before the later V2.5 pages are built: **do 100 calls and one
message to 2,150 accounts fit?**

**Yes, with notes of an ordinary length. Not if every note is as long as the form allows.** The
message is small, because it is one row. The calls take the room.

```sh
python scripts/measure_workspace_room.py    # about 10 seconds, writes to a temporary folder only
```

Measured on 2026-12-31 with the application's own code and the public demo's settings. "Journal"
is the largest rollback journal of any one change; it is gone when the change is saved. The ids of
new records are random, so another run may differ by a few pages.

| The workspace holds the starting scenario and … | Pages | File, bytes | Journal | Together | Fits in 384 pages |
|---|---:|---:|---:|---:|---|
| nothing more | 127 | 520,192 | – | 520,192 | yes |
| 25 calls | 173 | 708,608 | 53,864 | 762,472 | yes |
| 100 calls | 304 | 1,245,184 | 70,280 | 1,315,464 | yes |
| 100 calls, longest notes | 400 | 1,638,400 | 66,176 | 1,704,576 | **no** |
| a message to 500 accounts | 133 | 544,768 | 16,928 | 561,696 | yes |
| a message to 1,000 accounts | 137 | 561,152 | 16,928 | 578,080 | yes |
| a message to 2,150 accounts | 148 | 606,208 | 16,928 | 623,136 | yes |
| 100 calls and a message to 2,150 | 320 | 1,310,720 | 66,176 | 1,376,896 | yes |
| the same, longest notes | 414 | 1,695,744 | 62,072 | 1,757,816 | **no** |

Every case stays under 3 MB with its journal. How many calls fit before one is refused:

| | Notes of 120 characters | Notes of 500 letters of two bytes |
|---|---:|---:|
| no message | 145 | 95 |
| beside a message to 2,150 accounts | 136 | 88 |

- **A call** here is a task proposed and assigned, approved, tried once without an answer and
  completed by a talk, with a note on each try: seven events. A person who only plans calls uses
  less.
- **A message** is one row: the list of its accounts, a string of bits for their arms, and later,
  added to the same row, a bit for each enrollment and a letter and two amounts for each outcome.
  No table can hold such a row yet, so the script adds one to the copy it measures. Its experiment
  is declared by the application. The step that builds messages must keep this shape: with a row
  for each assignment and each outcome, as experiments have today, 2,150 accounts would take about
  3.3 MB (about 1.5 KB each, from the starting scenario).
- **The shared limit.** With all 32 workspaces at 384 pages and a full journal for each of the four
  database slots, the memory needed is 56,786,944 bytes of the 128 MiB. A cap of 676 pages would
  stay within 100 MB. Nothing was changed: the cap is still 384.

## With the generated history

A process that shows the [generated history](V2_SITE_DATA.md) keeps the outcomes of its accounts in
the read-only file, so its starting scenario takes 54 pages and not 127. The same script on
2027-01-01, with `CHURNSENSE_CONFIG` naming a configuration that has `v2_accounts: saas_history`:

| The workspace holds the starting scenario and … | Pages | Together with the journal, bytes | Fits in 384 pages |
|---|---:|---:|---|
| nothing more | 54 | 221,184 | yes |
| 100 calls | 254 | 1,106,560 | yes |
| 100 calls, longest notes | 325 | 1,397,376 | yes |
| a message to 2,150 accounts | 75 | 324,128 | yes |
| 100 calls and a message to 2,150 | 271 | 1,176,192 | yes |
| the same, longest notes | 341 | 1,462,912 | yes |

Beside a message to 2,150 accounts, 158 calls fit with notes of 120 characters and 116 with the
longest ones.

Several messages, long notes and many calls together could reach the cap. The visitor then loses
nothing that was saved, and is offered a new session.
