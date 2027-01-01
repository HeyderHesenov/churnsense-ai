# V2 Preview runtime (M6)

How to start, build, check and stop the V2 Preview on your own machine. What the
preview is and how its pages work is in
[V2_PREVIEW_WORKSPACE.md](V2_PREVIEW_WORKSPACE.md).

**This is a local preview.** It is ready to be run and looked at on one machine. It
is not a production release and not a commercial service; see
[Limitations](#limitations).

| Command | What it starts | Stop with |
|---|---|---|
| `make v2-preview` | The API and the Vite dev server | Ctrl+C |
| `make v2-preview-build` | Nothing. It builds the V2 Preview into `build/v2-preview` | - |
| `make v2-preview-api` | The API alone, for the built preview | Ctrl+C |
| `make v2-preview-serve` | The server of the built preview alone | Ctrl+C |
| `make v2-preview-reset` | Nothing. Shows the local workflow file; with `CONFIRM=<that file's path>` keeps a copy of it, then resets it to the demo scenario | - |
| `make v2-preview-backup` | Nothing. Keeps a checked copy of the local workflow file in `backups/` beside it | - |
| `make v2-preview-restore` | Nothing. Lists the kept copies; with `COPY=<a copy> CONFIRM=<the file's path>` keeps a copy of the file, then puts that copy back | - |

## Normal local preview

### Prerequisites

Once, from the repository's root:

```bash
make setup             # .venv (Python 3.12 or newer)
make frontend-install  # frontend/node_modules (Node 22.12 or newer 22.x)
```

The preview needs no dataset and no trained model. Without a model the dashboard's
own pages (V1) say that none is loaded; the V2 pages work the same.

### Start

```bash
make v2-preview
```

One terminal, and no setting to export. The command:

1. checks `.venv`, Node, the installed front end, the configuration and both ports;
2. starts the API with its V2 routes and the local workflow on, and waits until both
   answer correctly;
3. starts the Vite dev server with the V2 pages on, and checks it as well;
4. prints the addresses and keeps both running.

It installs nothing and changes no file of the project (Vite keeps its own cache in
`frontend/node_modules`).

### How to recognize a successful startup

The start has succeeded when, and only when, this is printed:

```text
The V2 Preview is ready.

  Mode       local Preview, development (Vite dev server)
  Front end  http://127.0.0.1:5180/v2
  API        http://127.0.0.1:8010 (deployment.mode local, CHURNSENSE_V2_DATA_HUB_PREVIEW=1, CHURNSENSE_V2_WORKFLOW_PREVIEW=1)
  Dataset    synthetic demo data, 500 generated accounts, snapshot 31 October 2026
  Workflow   .local/v2-workflow/workflow.sqlite3 (local SQLite; to reset, run make v2-preview-reset and confirm its path)
  Stop       Ctrl+C
```

- **Browser:** <http://127.0.0.1:5180/v2>
- **API:** <http://127.0.0.1:8010>

The lines before it are the API's and Vite's own. If the start fails, the last line
says why and what to do, everything already started is stopped, and the command ends
with a non-zero status.

### Stop

Press **Ctrl+C** in that terminal. Both servers end and `Stopped.` is printed. Then
`make` may add a line of its own saying that it was interrupted, which is normal.
Closing the terminal window, or `kill <pid>` of the command, stops both servers too.

Only `kill -9` of the command itself leaves the two servers running, because nothing
can react to it. To find them, use the command in the next section; then stop each
with `kill <pid>`.

### If a port is in use

```text
V2 Preview: port 8010, for the API, is already in use; nothing was stopped.
```

The command never stops another program. Either see what holds the port and stop
it yourself:

```bash
lsof -nP -iTCP:8010 -sTCP:LISTEN
```

or use another port:

```bash
make v2-preview V2_API_PORT=8011 V2_WEB_PORT=5181
```

The default ports (8010 and 5180) differ from those of `make api` (8000) and
`npm run dev` (5173), so the preview can run beside them.

### Other messages

| Message | What to do |
|---|---|
| `No .venv in this folder: run make setup first …` | `make setup` |
| `node is not on PATH` / `Node is v…, and the front end needs ^22.12.0` | Install Node 22 (`frontend/.nvmrc`) |
| `the front end is not installed` / `package-lock.json is newer than the installed packages` | `make frontend-install` |
| `… sets deployment.mode to public_demo` | `unset CHURNSENSE_CONFIG` |
| `the API ended by itself` / `the front end ended by itself` | Read the server's own lines above the message |
| `the V2 Preview is not built` / `is not a V2 Preview build` | `make v2-preview-build` |
| `no API answers on port 8010` | Start `make v2-preview-api` in another terminal |

## Built local preview

The same pages from a built bundle instead of the dev server.

### Build

```bash
make v2-preview-build
```

It writes `build/v2-preview`. Git ignores that folder, and it is outside the Docker
build context. The default build (`make frontend`) writes `frontend/dist`, and the two
never mix: `frontend/vite.config.ts` refuses, before writing anything, a build with the
V2 switch on into any folder but `build/v2-preview`, and a build with it off into that
one. So a switch left exported in the shell, or in an `.env` file, makes the default
build fail instead of putting V2 in it. The public demo's build (`build/public-v2`) is a
third, kept apart the same way; it cannot be made with this one's switch on
([V2_PUBLIC_DEMO_FRONTEND.md](V2_PUBLIC_DEMO_FRONTEND.md)).

Build again after changing the front end: the serve command prints when the build it
serves was made.

### Serve

The built preview needs the API running as a separate process.

```bash
# terminal 1: the API with its V2 routes on
make v2-preview-api

# terminal 2, once terminal 1 says "The V2 Preview is ready."
make v2-preview-serve
```

Then open <http://127.0.0.1:5180/v2>. Every V2 address can be opened and reloaded
directly: `/v2`, `/v2/data-hub`, `/v2/portfolio`, `/v2/accounts`, `/v2/account?id=…`,
`/v2/actions`, `/v2/measure`, and `/v2/actions/task?id=…` in a build that opens release 1 of
V2.5. `/v2/cohorts` is one more, in a build that opens release 2 with an API that shows the
generated history ([V2_SITE_DATA.md](V2_SITE_DATA.md)).

The server is `vite preview`. It answers those addresses with the app's page and
forwards `/api` to the API (`preview.proxy` in `frontend/vite.config.ts`). The API sees
the browser's own Host and Origin, so its host and origin checks apply as they do
everywhere else.

With other ports, give both commands the same API port:

```bash
make v2-preview-api V2_API_PORT=8011
make v2-preview-serve V2_API_PORT=8011 V2_WEB_PORT=5181
```

### Stop

Ctrl+C in terminal 2, then in terminal 1. The serve command never stops the API: it did
not start it.

## Configuration

Three independent switches, and one condition:

| | Where it is read | What it does |
|---|---|---|
| `CHURNSENSE_V2_DATA_HUB_PREVIEW=1` | the API, when it starts | Adds the V2 routes (M1, M2) |
| `CHURNSENSE_V2_WORKFLOW_PREVIEW=1` | the API, when it starts | Adds the local workflow routes (M3, M4) under `/api/v2/workflow`; only together with the switch above |
| `deployment.mode: local` | the API's configuration | Required for every V2 route; `public_demo` never has them, whatever the environment says |
| `VITE_CHURNSENSE_V2_PREVIEW=1` | Vite, when it builds or serves the source | Adds the V2 pages, Actions and Measure included |
| `CHURNSENSE_V2_WORKFLOW_DB` | the API, when the workflow is on | The workflow's SQLite file; default `.local/v2-workflow/workflow.sqlite3` |

The commands above set each switch in the environment of the one process it belongs to,
whatever the shell holds, and set it nowhere else. The front end's switch alone does not
open the API: its pages then say that the local server does not serve the preview. With
the V2 routes on and the workflow off, the M1 and M2 pages work as before, the account
page shows no task card, and Actions and Measure say that the workflow is not available.

The configuration is `configs/config.yaml`, or the file `CHURNSENSE_CONFIG` names. The
command refuses to start when its `deployment.mode` is not `local`, and it changes no
configuration.

### What is checked before "ready"

- The API process is running, and `/health` is this API's own.
- `GET /api/v2/portfolio/summary` is a valid portfolio summary of exactly the documented
  synthetic dataset. An API without the V2 routes, or another program on the port, is an
  error and not a success.
- The front end answers every V2 address with the app's page.
- Development: the dev server's modules see the V2 switch on. Built: what is served is,
  byte for byte, the page and the scripts of `build/v2-preview`.
- The same portfolio summary is reached through the front end.
- `GET /api/v2/workflow/status` answers 200 as a `local_preview`. A 404 means the
  workflow switch is off; a 503 means the SQLite file cannot be used (see below).

### Processes

Both servers are bound to `127.0.0.1`, and no option or environment variable changes
that (`UVICORN_*` and similar variables are not passed on). Each server runs in a process
group made by the command. Stopping signals those groups and no other process: first
SIGTERM, then, after ten seconds, SIGKILL. The API runs without its reloader, so restart
the command after changing Python code; the dev server picks up front-end changes by
itself.

## The local workflow

The Actions (M3) and Measure (M4) pages keep their state - tasks, audit events,
outcomes, experiments, assignments, links and the simulated date - in one SQLite file
on this machine ([V2_RETENTION_ACTION_CENTER.md](V2_RETENTION_ACTION_CENTER.md),
[V2_RETENTION_IMPACT_EXPERIMENTS.md](V2_RETENTION_IMPACT_EXPERIMENTS.md)).

- **Where.** `.local/v2-workflow/workflow.sqlite3` in the repository by default, in the
  `.local/` folder `.gitignore` excludes (the file with its `-wal` and `-shm` files) and
  the Docker build context never contains; or the file `CHURNSENSE_V2_WORKFLOW_DB` names.
  Tests always use a temporary file.
- **How.** Python's own `sqlite3`: no server, no managed database, no network. Foreign
  keys are on, and each change and its audit event are one transaction (`BEGIN
  IMMEDIATE`). Audit events, outcomes and their corrections, experiment versions,
  assignments and task-outcome links are append-only (database triggers refuse an update or delete).
- **Only its own file.** The file is identified before anything is written to it: it is
  first opened read-only, with no setting applied, and must carry the workflow's
  `PRAGMA application_id` (`0x43535746`, "CSWF") and a schema version this code knows
  (`PRAGMA user_version`). A new, empty file is made one; a version 1 file (made before
  the application ID existed, with exactly the workflow's tables), a version 2 file (made
  before a call had a result), a version 3 file (made before a task could follow a
  talk) and a version 4 file (made before an outcome could be corrected) are migrated,
  their records as they were. The version is now 5, and code from before it refuses the
  file: `make v2-preview-backup`, run before the new code opens the file, keeps a copy the
  old code can still open. Any other
  file - another application's database, a damaged file, one from a newer version - is
  refused and left byte for byte as it was: no write-ahead log is switched on and no
  permission is changed first. Every later connection checks this again on the file it
  opened, so a file put in its place while the preview runs is refused the same way.
- **Private.** The file is `0600`. A missing folder is created `0700`; the default folder
  is narrowed to `0700`; any other folder that other users can open is refused rather
  than changed. SQLite's `-wal` and `-shm` files are kept at `0600` too. A symbolic link
  in the place of the file, its folder or a side file is refused, never followed, and
  permissions are changed through a descriptor opened without following links.
- **First start.** A missing file is created and filled with a fixed demo scenario: sixteen
  tasks across the lifecycle, made from 19 to 30 October on the evidence of 1 October, with
  calls nobody answered, a day a customer named and three talks; synthetic outcomes for
  October (from each account's own 1 October and 31 October snapshots, so they never
  contradict what the Workbench shows) and one declared experiment, on the simulated date
  of **31 October 2026**, the date of the newest account snapshot. An existing file is
  opened as it is and never reset by a start.
- **The simulated date** is kept in the file as a date. It never follows the machine's
  clock: waiting, a reload, a restart or a changed system date leave it where it is. Only
  "Move forward" on Actions or Measure moves it, by 1, 7 or 30 days, each move one
  transaction, so two moves at once both count; it never moves back. With release 1 of V2.5
  open "Skip ahead", at the end of the two pages, takes its place, also with another number of
  days up to 120; it names the day it starts from, so the same step sent twice counts once. Changes on one
  simulated day are stamped from 09:00 UTC, one second apart, so their order is kept.
  A version 1 file, which stored an offset from the machine's clock, is migrated to the
  date it showed at that moment, and the file notes that its date was carried over
  (`GET /api/v2/workflow/status` → `clock_origin: "migrated_from_v1"`). A file migrated
  after 30 November 2026 opens with a date past the 30-day limit, so its evidence is
  stale (below). The date is never
  rewritten and the limit never bypassed: Actions and Measure say once, under the
  workspace bar, that the workspace's evidence has expired, that every record stays
  readable, and that only the confirmed reset (which keeps a whole copy first) brings 31
  October back.
- **Evidence ages.** The M2 rule evidence and baseline snapshots are dated 31 October
  2026. Every page that uses them shows that date and its age on the simulated date.
  Older than **30 days**, they are stale: still readable, but no new task is proposed
  (`422 stale_assessment`) and no account is enrolled on them; the eligibility list
  leaves those accounts out and says how many. Tasks and assignments already recorded
  stay readable and keep working.
- **When the file cannot be used.** A damaged or unrelated file answers `503
  workflow_storage_unavailable`; a file locked by another process, after a two-second
  wait, answers `503 workflow_storage_busy` with `Retry-After: 1`. Neither says the path,
  SQLite's message or a stack trace (the API's log names the SQLite error code), and a
  failed change is rolled back whole. Validation errors, 404 and 409 answers are
  unchanged.
- **Reset.** `make v2-preview-reset` reads the file through a read-only connection and
  says what it holds; it changes nothing, migrates nothing, and reports a damaged or
  unrelated file in one line. It prints the exact command to confirm, which names the
  file: `make v2-preview-reset CONFIRM=<that path>`, quoted for the shell and for
  make, so a path with spaces, quotes or `$` can be pasted as printed; make passes
  it to the script through the environment, never re-split. Only that path resets it, to the
  demo scenario and its date, in one transaction; it is the file the preview uses
  (`CHURNSENSE_V2_WORKFLOW_DB` when set). A missing file or a symbolic link is refused.
  The running preview reads the reset state on its next request.
- **What a reset drops, and the copy it keeps first.** A reset drops every task and its
  audit history, every outcome, experiment version, assignment and task-outcome link,
  and the simulated date; the dry run counts each of them. Before it drops anything it
  keeps a copy of the file, as it stands, in `backups/` beside it
  (`workflow-<UTC time>.sqlite3`): made with SQLite's online backup, so it is one
  consistent state even while the preview writes; owner-only (file 0600, folder 0700;
  a folder that is a link or open to others is refused); and checked on its own
  (SQLite's integrity check, the same identity, the same records), or removed. The copy
  is made inside the reset's own transaction, under its write lock: a running preview
  can still read, but nothing can be written between the copy and the drop, so the copy
  holds exactly what the reset drops. If no whole copy can be kept, nothing is reset. A copy is an ordinary SQLite file, readable
  by any SQLite tool: it is also the export. `make v2-preview-backup` keeps one without
  resetting anything; a version 1 file is copied as version 1, never migrated.
- **Keeping copies, and disk space.** Copies are kept until you delete one: nothing
  removes a copy automatically, not the reset, not the restore, not the preview, and
  there is no age or count limit, so the newest copy, like every other, is always there
  until you remove it yourself. This is deliberate: a copy exists so that no record is
  lost behind your back. The cost is disk space: each copy is a whole file (about
  0.5 MB for the demo scenario, more as records are added), and every reset and every
  restore adds one. Every new copy, and `make v2-preview-restore` without `COPY`, says
  how many copies there are and how much space they take. Delete the ones you no longer
  need with `rm` on the file as listed; a copy is an ordinary file, and deleting one
  touches nothing else.
- **Restore.** `make v2-preview-restore` lists the kept copies, newest first, with how
  many there are and their size. With `COPY=<a copy>` (its path, or its name exactly as
the list prints it, which is looked up in `backups/`) it says what that copy holds and prints the
  command to confirm, which names the preview's file exactly as the reset's does
  (`CONFIRM` without `COPY` is refused). Confirmed, it reads the copy once, in one
  snapshot (integrity check, identity, records), into a staging file beside the
  backups, and migrates and checks that. Then, under one write lock on the file, it
  keeps a copy of the file's current state and writes the staged records over it in
  one transaction, and checks the result against the staged copy. A write the running
  preview makes meanwhile waits for the lock, so none lands between the copy and the
  replacement, and the copy kept is exactly the state replaced. The running preview
  never sees a half-restored or unmigrated file. Every record comes
  back exactly as it was, with its own dates. Nothing is made to look fresh: a copy
  whose evidence had expired is still expired, and the reset is still the only way to
  fresh evidence. A version 1 copy is the one exception to "its own dates", and only for
  the simulated clock: version 1 kept no date of its own (it followed the machine's clock
  plus `clock_offset_seconds`), so it is migrated as on the preview's start and its
  clock is the date it shows on the day of the restore. Exactly three settings are
  written (`simulated_date`, `clock_last_stamp`, and `clock_origin` =
  `migrated_from_v1`, which the page reports), and the version 1 offset is removed.
  Nothing else changes: every task, audit event, outcome, experiment version, assignment
  and link keeps its own dates, and the M2 evidence keeps its own (the snapshot of
  31 October 2026). The evidence's age is counted from that date to the simulated date,
  so a later restore day only ever makes it older; past 30 days it is reported stale,
  exactly as before (`tests/test_v2_workflow_backup.py` checks all of this).
- **What a restore refuses.** A copy that holds no workflow (an empty or zero-byte
  file, or a workspace with no task, outcome or experiment, which the preview would
  fill with the demo scenario on its next start: `make v2-preview-reset` is the way to
  that), is damaged, is another application's or is newer; the workflow file itself (or
  its side files) named as its own copy; and a current file that is not a workflow
  database. In each case nothing is changed. A missing current file has nothing to keep
  and is created from the copy. A damaged current file is left exactly as it is: move it
  aside by hand (it may still be worth keeping), then restore.
- **Why there is no other way to fresh evidence.** The evidence is the synthetic
  snapshot, whose date is fixed (31 October 2026); recalculating the assessments from it
  gives the same date and the same age. Moving the simulated date back would rewrite the
  history the records were made in. So the expired note on Actions and Measure offers the
  reset, says the copy is kept first, and names the backup and restore commands.

## Data boundaries

- **The CSV preview is stateless.** A file is checked in memory and discarded with the
  response. Nothing is written to disk, imported or committed
  ([V2_DATA_HUB_PREVIEW.md](V2_DATA_HUB_PREVIEW.md)).
- **The Workbench is synthetic.** It shows 500 generated accounts, always the same, with
  a fixed snapshot date of **31 October 2026**. Its pages are labelled "Synthetic demo
  data". A checked file never appears in it
  ([V2_RETENTION_WORKBENCH.md](V2_RETENTION_WORKBENCH.md)).
- **There is no authentication and no tenant isolation.** Anyone who can reach the port
  can use the preview, and there is one shared view. That is why it answers this machine
  only. M1 and M2 keep nothing between requests; the local workflow keeps its state in
  the SQLite file above, acted on by one fixed, fictional reviewer.
- **Do not use it for real customer data.** There are no accounts, no access control, no
  audit trail, no retention or deletion rules and no separation between customers. Check
  synthetic or test files only.

The API is the whole local service, V1 included. If the local dataset and model are
there, the V1 pages list that dataset's customers, exactly as `make api` does.

## Limitations

- V2 is not enabled in production. No deployed file sets either switch, and the default
  build has no V2 code.
- `make api` does not serve the V2 pages: the API's page list is fixed to V1
  (`src/churnsense/api/spa.py`), and M6 does not change it.
- The Action Center (M3) and Impact & Experiments (M4) run locally only: one fictional
  reviewer, fictional assignees, a local file, a simulated date. Nothing is sent to a
  customer, no integration exists, and the synthetic outcomes are illustrative only, not
  real customer results. Experiment results are descriptive, never causal.
- Of the workflow's routes, only the six reads of a whole table or of the whole book
  (`/tasks`, `/events`, `/outcomes`, `/outcome-windows`, `/coverage`, `/retention-metrics`) spend
  the API's `query` budget. The writes (tasks, outcomes, experiments, assignments, the
  date) have no per-route budget of their own: they answer only on the loopback, and
  the API's body-size limit and its cap on requests in flight still hold for them.
  This is enough for one local reviewer; a shared deployment would need its own limits.
- `vite preview` and the dev server do not send the API's Content-Security-Policy with
  the page itself; responses under `/api` carry all of the API's headers.
- It runs on macOS and Linux (process groups and POSIX signals).
- This is a local preview, not a commercial SaaS product and not a production release.
  Being ready to run locally says nothing about readiness for production.

## Checks

| What | Where |
|---|---|
| Environment, loopback binding, ports, readiness, clean stop, both builds | `tests/test_v2_preview_runtime.py` |
| The built preview in a browser: V2 addresses, reload, `/api`, the whole journey, axe | Playwright project `v2-built` |
| The dev server in a browser | Playwright project `v2-preview` |
| The default build has no V2 | `tests/test_workspace_workbench_api.py`, `e2e/v2-off.spec.ts` |
| The workflow: service, file, routes and gate, reset | `tests/test_workspace_workflow*.py`, `tests/test_v2_workflow_reset.py` |
| Backup, restore, and the copy the reset keeps first | `tests/test_v2_workflow_backup.py` |
| Every V2 page in English, Azerbaijani and Russian at 1440, 1024, 768, 430, 375 and 320 px: nothing wider than the window, nothing inside it scrolling sideways | `e2e/v2-i18n.spec.ts` (projects `v2-preview` and `v2-built`) |
| The workflow in a browser: Journeys A (Act, with keyboard focus), O (one experiment at a time), B (Measure), C (Connect), T (the date across a reload and a restart) | `e2e/v2-workflow.spec.ts` (project `v2-workflow`, after `v2-preview` and `v2-built`, which read the same API, have finished; a temporary SQLite file, removed after the run unless `E2E_KEEP_WORKFLOW_DB=1`) |
| The public demo and the default server answer 404 for every V2 route | `e2e/global-setup.ts`, `tests/test_workspace_workflow_api.py` |
| The browser tests' own harness: every API request ends in one category of a ledger (body checked; redirect, aborted, failed, or body discarded by a navigation or a closed page, or a request its document left that never ended, all expected; unreadable, timed out, sent by the document still shown and still in flight after the bounded wait, or sent after the checks, each failing the test), the races played on a hand-moved clock; the run's totals and every unchecked request printed by `e2e/audit-reporter.ts`; the run's workflow folder only named when the config loads (`playwright test --list` makes nothing) and removed only by the run that named it | `e2e/response-bodies.spec.ts`, `e2e/workflow-db.spec.ts` (project `chromium`) |

```bash
.venv/bin/python -m pytest tests/test_v2_preview_runtime.py
make e2e   # builds both, then every browser test
```

CI's browser job builds both, checks what each holds, runs the runtime's tests with
none skipped for a missing build, and runs the browser tests. The default build there is
made without the switch, as everywhere.
