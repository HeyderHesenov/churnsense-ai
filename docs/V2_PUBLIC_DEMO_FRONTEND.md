# V2 public demo: front end

The front end of the anonymous public V2 demo: the same V2 pages as the local
preview ([V2_PREVIEW_WORKSPACE.md](V2_PREVIEW_WORKSPACE.md)), built by a profile of their
own, with their own words, on the public API's anonymous sessions.

**Entry (design v85, `docs/frontend/V85_GAPS.md`).** In this build `/` and `/v2` open the
Portfolio (`/v2/portfolio`), replacing their history entry. What the demo is and how it
works is "About this demo" at `/v2/about`, the sidebar footer's link. The dashboard's
executive overview, whose `/` the demo takes, is at `/overview` and listed in the sidebar;
the server routes `/overview` and `/v2/about` only where the public gate is open
(`churnsense.api.spa`). The local preview keeps its Preview home at `/v2`.

The public V2 gate stays closed: `configs/deploy.yaml` keeps `deployment.v2: off`, and
nothing here is deployed. Serving this build from the production image and opening the
gate are later steps.

## Three builds

| Command | Folder | What it holds |
|---|---|---|
| `npm run build` | `frontend/dist` | The dashboard only. Every deployment serves this one. |
| `npm run build:v2-preview` (`make v2-preview-build`) | `build/v2-preview` | The local preview, as before. Nothing of the public demo. |
| `npm run build:public-v2` | `build/public-v2` | The public demo. Nothing that is true of the local preview only. |

The switches are `VITE_CHURNSENSE_V2_PREVIEW=1` and `VITE_CHURNSENSE_V2_PUBLIC=1`, each set
by its own script only. `frontend/vite.config.ts` refuses, before writing anything:

- both switches together, for a build or a dev server;
- a V2 build into any folder but its own;
- a default build into either V2 folder.

A switch left in the shell therefore makes `npm run build` fail instead of putting V2 in
`frontend/dist`. Git ignores `build/`, and it is outside the Docker build context.

What differs between the profiles is chosen once, at the top of a module, from the build's
constant (`src/v2/profile.ts`, `src/v2/profileMessages.ts`, `src/v2/public/parts.ts`): the
bundler drops the other profile's words and code, and
`tests/test_public_v2_frontend_build.py` checks each build for the other's markers.

## Releases of V2.5

V2.5 is built in releases, each closed until it is opened on purpose.
`VITE_CHURNSENSE_V25_RELEASES` names the open ones for one build, for example `1` or `1,2`;
without it every page is as it was. A value that is no such list stops the build. No script,
image or deployed file sets it.

`src/app/releases.ts` answers whether a release is open. Release 1 gives the V2 workspace the
look of `src/styles/v25.css` (`data-look="v25"` on the shell): the same tokens with other
values, and at the end of a module the few rules a value cannot say.

With release 1 open the workspace has a **menu and a frame** of its own (`src/v2/menu/`): its
five pages in the order of the work, and at the foot the three languages, the menu's width, the
way to the telecom pages and "About this demo". Its pages draw no header: `Header` keeps only the
browser's title there, and on a phone a bar above the page opens the menu. The telecom pages keep
their sidebar and header; instead of the V2 pages they list "Back to SaaS workspace", which opens
the page that `/` opens, and "About this demo". Going from one workspace to the other is a new
page, with focus on it, and Back finds the place that was left. The page about the demo
(`src/v2/public/About.tsx`) says what is made up, what happens to a file and where a visitor's
work is kept, and names the data as the API does. The local preview has the same menu; there `/`
stays the overview and `/v2` its own home.

**Portfolio** has a page of its own (`src/v2/pages/portfolio/`): how many paying accounts the
rules see a signal in, one dot for each account by level, what each currency pays, the renewals
inside the rule's windows, and the six rules with the number of accounts each marks
(`rule_counts` of `GET /api/v2/portfolio/summary`; without that field the page shows no count and
no bar). The currency chosen at the top (`?currency=`) changes the top alone. No two currencies
are ever added; the one share on the page is a currency's own exposed MRR over its own active MRR.

**Accounts** and **Account** have pages of their own (`src/v2/pages/accounts/`,
`src/v2/pages/account/`). Accounts asks for the order of the calls (`sort=call_order`) unless the
address names another; the headings and their counts are the API's `groups`, the counts of the five
views the summary's. The views are combinations of the address's own keys, so every earlier address
opens the same accounts. Account says the strongest signal first, then draws each signal on the
scale of its rule; a rule whose sentence the page does not know gets its words and no scale. Both
pages are read without the workspace: an open task, or the way to plan a call, comes when the
workflow answers and moves nothing. "Plan a call" (`src/v2/workflow/plan/`) is one form for both,
filled in from the start: the first playbook that applies, nobody yet, and the first Friday from
the workspace's date, or the last working day before an earlier renewal.

**Actions** is in the order of the work (`src/v2/pages/actions/`). The open
tasks come first, by due date; the finished ones (completed, dismissed, cancelled) come after
them, on demand. The API orders by due date whatever the status, so the page asks for the two
apart, with the status filter. An open task whose due date is before the workspace's date says
how many days it is overdue. The list can be kept to one assignee and to one currency; the API
counts the tasks of everybody in every currency, so the counts by status are not shown then. "Newest
first" is one list of every status. Within one currency, and only there, the list can be ordered by
MRR (`currency` and `sort=mrr_desc`): amounts of several currencies are never compared. A row names
the account and its MRR on the date of the data, not on the day the task was planned, and the page
says so. "Continue these first" is what is due in every currency, whatever the filter.

**The end of Actions and Measure** (`src/v2/workflow/DemoDay.tsx`) takes the place of the bar at
their top: whose workspace it is, the day of the demo, "Skip ahead" by 1, 7, 30 or another number of
days (at most 120, the API's own limit), and the way to a new session. A step sends the day it starts
from (`from_day`), so a double press, or a second one after an answer was lost, moves the date once.
The line on the data beside a page's title (`src/v2/DataLine.tsx`) says the day of the demo too, once
it is ahead of the data. Segments and industries have one set of names for every page
(`src/v2/segments.ts`); the address, the API and the files keep the API's own value.

A **task** has a page of its own, `/v2/actions/task?id=…` (`src/v2/pages/TaskPage.tsx`): the
account and what the rules see of it, the one step that is next, and the task's record. The
list, an account's page and the links on Measure lead there, and the earlier address,
`/v2/actions?task=…`, is replaced by it. The page's own words are in
`src/v2/pages/task/messages.ts`. On a phone the next step waits at the bottom edge of the screen
until its own place is reached. Closed, the address has no page and a task opens above the list.

**Measure** (`src/v2/pages/MeasureRulesPage.tsx`, `src/v2/pages/measure/`) has three parts:
Retention, Experiments and Outcomes. The address names the part (`tab`); an earlier address without
it opens the part of what it chooses: `trial` or `version` Experiments, else `page` Outcomes, else
Retention with its `window`. Closed, `MeasurePage` is the page of before, in its words.

- **Retention** answers in one sentence and says that the share is of the accounts with a known
  outcome. Each currency has its own customers kept, GRR and NRR, and its unknown MRR beside them.
- **Experiments** says what an experiment can while outcomes are missing: the lowest and the highest
  rate each arm can still have, whether the two ranges meet, and that chance can explain a
  difference either way. An arm has one count of what is not known, whether an outcome was recorded
  as unknown or never recorded. A person completes the unknown outcomes from one list that never
  names the arm; while it is open the arms' figures are hidden, because with nothing unknown in one
  arm every account listed would be of the other. The MRR of an account that stayed is asked for,
  never filled in. The form of a new experiment says which difference would probably not show.
- **Outcomes** lists each record under its account's name. One is corrected with a reason; the first
  record and every correction stay below it, with who wrote it, when, from what to what, and why.

All of it is the API's answer: the page compares and counts nothing but an arm's two counts of what
is not known. While the answers of a new day, window or version are awaited, the last whole ones
stay, with the day they are of (`held.ts`), and nothing moves; `e2e/public-v2-still.spec.ts` keeps
that at four widths, on Actions too.

With the release open the history remembers where a page was left (`src/app/router.tsx`,
`src/lib/arrive.ts`): Back finds a list with its filters, its page and its place, and a task's
page names the page the reader came from.

Release 1 also changes some **words** in Azerbaijani and Russian, for example "Набор" and not
"Включение" for enrollment. English does not change. A dictionary holds both words side by side
(`V25_WORDS`, `src/app/words.ts`); `vite.config.ts` writes the choice into the build, so the files
of a build hold one of the two. `src/test/words.ts` lists what a search must not find.

## What the public demo says

The home page lists how the demo works, in English, Azerbaijani and Russian:

- the portfolio and its accounts are generated synthetic data;
- the Data Hub only validates: a file is checked and discarded, never imported or stored;
  use synthetic or test CSV files only;
- the Data Hub and the portfolio demo are separate;
- Actions and Measure use an anonymous session, with a separate workspace per session;
- that workspace is a temporary SQLite database on memory-backed storage, removed when
  the session ends or the service restarts;
- there is no sign-in, account, organization or tenant.

The API names the workflow's one principal by its local role (`local_demo_principal`,
"Local demo reviewer"). The public pages show "Demo reviewer", chosen by that structured
role (`personName` in `src/v2/workflow/parts.tsx`), never by rewriting the name.

## The session

Only the workflow (`/api/v2/workflow/*`: Actions, Measure and an account's tasks) needs a
session. Home, Data Hub, Portfolio, Accounts and an account's page ask for none; on an
account's page the tasks are shown, and a session asked for, only when the visitor presses
"Show retention tasks". All of it is in `src/v2/public/session.ts`:

- **Bootstrap.** Before the first workflow request of a page load, `POST /api/v2/session`
  once; requests made together share that one request. The server sets the cookie
  (`__Host-churnsense-v2`, `Secure`, `HttpOnly`, `SameSite=Strict`); the token is never in
  a response body, and no code here stores, logs or forwards it. The browser sends the
  cookie by itself (`credentials: 'same-origin'`).
- **Recovery.** A request refused for its session (401 `session_required`,
  `session_invalid`, `session_expired`) asks for a session again and is sent again,
  exactly once. A second refusal is shown; an aborted request is never sent again; a 401
  of any other code is not taken for a session's.
- **A new session** only from the visitor's button, after a confirmation: `DELETE`, then
  `POST`, and every workflow read is dropped and read again from the new workspace.
- **At most four workflow requests at a time.** The server works one request at a time per
  workspace and lets four more wait; past that it answers 409 `workspace_busy` at once.
  The pages read several things together, so the rest wait in the browser instead.

### With release 1 open: reading opens no workspace

`src/v2/public/workspace.ts` takes the place of the bootstrap and the recovery above:

- **A read** without a session carries the header `X-ChurnSense-Workspace: shared` and is
  answered from one read-only copy of the starting scenario, the same for everybody
  (`workflow_store.SharedCopy`: bytes in the server's memory, opened `query_only`). No session
  is made and no cookie is set. The status names whose workspace was read (`workspace`: `own`
  or `shared`). Without the header the same request is refused (401 `session_required`), so
  a page that does not know the copy never shows it.
- **The first change** sends `POST /api/v2/session` and is then made in that workspace. It
  starts as the copy, with the same IDs, so the page stays as it is. Until then Actions says
  "The first plan opens a demo workspace of your own.", where "Start a new demo session" will
  be.
- **No room**: the change is not made, the reason stands at the top of the page, and what was
  read and typed stays.
- **An ended workspace says so**, on a read, a change and a reload, until the visitor presses
  "Start a new demo session". The cookie goes with its four hours, so the browser keeps one
  mark, `churnsense:workspace`, that there was one: no task, no date. A browser that stores
  nothing cannot tell this once the cookie is gone and the page is loaded again: it shows the
  copy, as to a new visitor. The same holds for a workspace opened by a page built before the
  release was open, which leaves no mark: the four hours around the release.
- **"Start a new demo session" opens nothing either.** It ends the workspace (`DELETE
  /api/v2/session`, which takes the cookie away too; a workspace that is still there after a
  confirmation), takes the mark away, and the page shows the shared copy as to a new visitor.
  The next change opens a new workspace. So the button works also when the demo is full, and a
  visitor who comes back only to read takes no place.
- **Two tabs** tell each other of a new workspace, of one that was ended, and of every step of the
  date, so each shows the day of the demo by itself. A change is never sent from a page that
  still shows something else (409 `workspace_opened`): the page reads again first, and until
  all of it is answered it is not changed.
- **A read refused as busy is asked for again by itself.** Two tabs that read one workspace at
  once pass the four that may wait, and some of what they ask is refused (409
  `workspace_busy`). Every read of the workflow, on any page and after any change, is then asked
  for again up to four times, 1 to 1.5 seconds apart, another time for each read, so that the
  two do not come back together (`Scope.tsx`: the `retry` of the queries); only then is the page
  told. A change is never sent again by itself.

## Refusals

Told in the page's own words, never the server's text (`src/v2/public/copy.ts`,
`src/v2/public/Problem.tsx`):

| Status | Code | What the page offers |
|---|---|---|
| 401 | `session_*` | Recovered once by itself; then "Try again". |
| 409 | `workspace_busy` | "Try again", enabled once `Retry-After` has passed. With release 1 open a read has been asked for four times more by then. |
| 429 | `rate_limited` | The same. |
| 503 | `session_capacity_exceeded`, `db_capacity_exceeded`, `storage_unavailable` | Says nothing was created or saved; "Try again" after `Retry-After`. |
| 507 | `workspace_full` | "Start a new demo session", with a confirmation. Never taken unasked. |

Every other status keeps the local preview's handling.

## Checks

- `src/v2/public/*.test.ts(x)`: the session module and the public profile's pages.
- `tests/test_public_v2_frontend_build.py`: the three builds, the switches and who sets
  them.
- `frontend/e2e/public-v2*.spec.ts` (the Playwright project `public-v2`): the public build
  behind the real public API, started by `scripts/e2e_server.py --public-v2` with the gate
  open in that server's temporary configuration only, and each visitor's workspace in a
  folder of its own temporary folder (never `/run/churnsense-v2`). It covers deep links,
  the stateless pages without a session, the bootstrap and the cookie's attributes (never
  its value), two browser contexts with separate workspaces, a new session, and the
  refusals in three languages. The project keeps no trace, which would hold the cookie.
- The same tests, and `v2-workflow`, once more with release 1 open and every read of
  `/api/v2` held for a time of its own, 0 to 1200 ms (the CI job `e2e, late answers`). On one
  machine the answers come in the order they were asked for, which hides a page or a test that
  depends on it. `E2E_DELAY_SEED=<number>` turns it on for the servers the browser tests start
  and for nothing else. The same seed gives the same test the same delays, also when it is run
  alone: `E2E_DELAY_SEED=1 VITE_CHURNSENSE_V25_RELEASES=1 npx --no-install playwright test
  --no-deps --project=public-v2 -g "<its title>"`, on builds made with the same switch.
- The same tests in the engines of Firefox and Safari, release 1 open, over HTTPS
  (`frontend/playwright.engines.config.ts`): `VITE_CHURNSENSE_V25_RELEASES=1 npx --no-install
  playwright test -c playwright.engines.config.ts --project=public-v2-webkit`, or
  `public-v2-firefox`. All of them are run by hand before a release; CI runs those tagged
  `@engines` (every page opens, and one journey from start to end). The server makes its
  certificate itself (`--tls`), because WebKit keeps no `Secure` cookie from plain http.
