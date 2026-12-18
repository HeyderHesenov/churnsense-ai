# V85 design parity: the public V2 demo against the accepted v85 artboards

Audit of 2026-12-17 on `fb34a31` (production), public V2 build (`npm run build:public-v2`)
served by `scripts/e2e_server.py --public-v2`, against the v85 package's `preview/` pages.
Screenshots (1440×900, 768×1024, 375×812) are kept outside the repository, in
`~/Desktop/ChurnSense/Design/v85-compare/{before-app,design,after-app}/`.

Status: **MATCH** · **PARTIAL** · **DIFFERENT** · **MISSING**. Evidence: [FACT] read in code or
seen in a screenshot, [INFERENCE] concluded from them, [UNKNOWN] not settled.
Closed in this change: ✅. Kept on purpose (owner decision or API gap): ⏸.

PR #50 (`V80_GAPS.md`) closed most v80 gaps; this list covers what v85 adds or what the
public build changed since.

## Shell (all pages)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| Executive overview reachable in the public build | MISSING | [FACT] `app/App.tsx:47` replaces `/` with `/v2`; `Sidebar.tsx:31` drops the overview from `LISTED`; `/overview` → V2 Not found (`before-app/overview-1440.png`) | ✅ `/overview` in the public build, listed under Understand; `/` stays V2-first. Needed two server routes (`spa.PUBLIC_V2_DASHBOARD_PAGES`, `/v2/about` in `spa.V2_PAGES`), gated like the V2 pages: approved by the owner on 2026-12-18 |
| Nav item: 34px icon tile, min-height 56px (DESIGN_PROMPT §3.1) | DIFFERENT | [FACT] `Shell.module.css` `.navLink` min-height 46px, bare 18px icon; artboards draw a `#121821` tile, accent tile when current (`design/portfolio-1440.png` vs `before-app/portfolio-1440.png`) | ✅ |
| Wordmark, "AI" dot, collapsed "C" tile | MATCH | [FACT] screenshots | – |
| V2 group order: Data Hub, Portfolio, Accounts, then Actions, Measure | MATCH | [FACT] `v2/nav.ts`; Actions/Measure are approved extensions after the designed three | ⏸ kept |
| Getting-started guide on V1 pages of the public build | MISSING | [FACT] `Sidebar.tsx:185` hides it when `V2_PUBLIC` (its first step was the unreachable overview) | ✅ shown, first step → `/overview` |
| Motion: staggered card `rise`, `main[data-anim="off"]`, reduced motion (§6) | MISSING on V2 and most V1 pages | [FACT] `rise` only in `overview/Bento.module.css` and `performance/Performance.module.css`; no count-up on V2 figures | ✅ shared: `Card`, `StatTile`, V2 cards; count-up on V2 counts (never on money) |
| `data-tip` bubble (§6.1) | MATCH | [FACT] `styles/base.css:125-181`, same values as the artboards | ✅ plus a `data-tip-show` hook so keyboard focus elsewhere can show it |
| Chart tooltip `.ctip` (radius 9, padding 8×11, max 250, drops below near the top) | PARTIAL | [FACT] `components/charts/Chart.module.css`: radius 8, padding 8×12, max 260, flips left/right only | ✅ radius, padding and width aligned (≤ `100vw − 32px`); drop-below stays each V1 chart's own placement, unchanged here |
| No horizontal page scroll at 375/768/1440 | MATCH | [FACT] `scrollWidth ≤ clientWidth` on every page and size (`before-app/report-app.txt`) | – |

## Entry (`/`, `/v2`)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| `/` and `/v2` open "Demo home", which has no artboard | DIFFERENT | [FACT] `App.tsx:47`, `v2/routes.ts:28` | ✅ owner default (prompt §6): `/` and `/v2` open Portfolio in the public build; the demo page moves to `/v2/about` as "About this demo" (sidebar footer link); content unchanged. The local preview keeps its Preview home at `/v2` (MASTER §2.2) |

## Portfolio (`Portfolio.dc.html`)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| Layout, cards, copy, currency cards, renewals, rules, definitions | MATCH | [FACT] `design/portfolio-1440.png` vs `before-app/portfolio-1440.png` | – |
| Not-assessed segment of the stacked bar | DIFFERENT (bug) | [FACT] drawn black: `.segment[data-level='not_assessed'] { fill: unset }` overrides the hatch pattern's `fill` attribute (`Workbench.module.css:129`) | ✅ hatched |
| Stacked bar hover: `data-tip` per segment, others dimmed to 0.3, rows ↔ segments linked, keyboard | PARTIAL | [FACT] native SVG `<title>` only; row hover dims at 0.4 | ✅ bubble "Attention: 184 of 500" (the API's counts), the other levels dimmed to 0.3 from a segment or its row, a focused row shows the same bubble. Deviation: V2 sets no inline style (`v2/source.test.ts`), so the bubble sits at the bar's start, middle or end nearest the segment, not over the segment itself |
| Banner second line `synthetic_saas.v1 · seed … · 4 snapshots, 30 days apart` | MISSING | [FACT] the API sends `generator_version`, `seed`, `snapshots_per_account`, `snapshot_interval_days` (`GET /api/v2/portfolio/summary`) | ✅ rendered from the API |
| Top-bar action "Accounts by nearest renewal" | MISSING | [FACT] artboard top bar | ✅ |
| Count-up on 500 / level counts / 395 / 105 | MISSING | [FACT] | ✅ |
| Per-currency MRR stacked bar | MISSING | [FACT] artboard draws one; amounts are decimal text in the API | ⏸ needs owner decision: widths would be computed from money in the browser |
| Renewal window timeline (today · 30/31 · 60 days) | MISSING | [FACT] artboard draws it; the API gives `from_days`/`to_days` per window | ⏸ left out: the two windows' cards already state the ranges; a follow-up can draw it from those fields |
| "State" control in the top bar | – | design-review control (MASTER §4) | not implemented, by rule |

## Accounts (`Accounts.dc.html`)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| Filters as one card of segmented controls (Currency, Order with Highest MRR disabled, Renewing within) | DIFFERENT | [FACT] native `<select>`s (`AccountsPage.tsx:170-225`) | ✅ segmented on one card, values and URL state unchanged. On phones the controls wrap (the app's earlier choice: every filter stays in sight) rather than scroll sideways (`.mstrip`) |
| Segment filter as chips Any/Enterprise/Mid-Market/SMB | DIFFERENT | [FACT] free-text field; no endpoint lists segments | ⏸ kept: chips would hard-code the generator's segment names |
| Status chips' counts for Active / Past due | PARTIAL | [FACT] the summary counts statuses only for not-assessed accounts | ⏸ API gap (no count is computed in the browser) |
| Table head "500 accounts match" + order note | PARTIAL | [FACT] one muted sentence | ✅ heading + note |
| Rows per page as a segmented 10/25/50/100 | DIFFERENT | [FACT] `<select>` in `Pagination` | ✅ opt-in `pageSize.segmented`; the V1 explorer keeps its select (its artboard has one) |
| "+N more" chip tooltip inside the scrolling table (§6.1 "when not to add a hover") | PARTIAL | [FACT] `data-tip` on the chip inside `.tableWrap` (`overflow-x: auto`), so a bubble could be cut | ✅ the account list never needs sideways scroll (table above 1100px, cards below; measured EN/AZ/RU at 375–1440px), so its frame no longer clips; the bubble opens to the right |
| Where to look: ISO date in API text | DIFFERENT | [FACT] the app localizes the date | ⏸ kept (localized dates, MASTER §5.4) |

## Account detail (`Account.dc.html`)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| Threshold track for `inactivity`, `renewal_due`, `low_active_user_coverage` | MISSING | [FACT] the API gives thresholds only as rule text (`assessment.indicators[].rule`); no numeric field | ⏸ **API gap, needs owner decision**: the note "The thresholds this value is held to are stated in the rule below." stays; parsing or hard-coding thresholds is not allowed |
| History chart: MRR series | MISSING | [FACT] `history[].mrr` is decimal text | ⏸ documented deviation (no numeric field) |
| Signal cards in two columns | DIFFERENT | [FACT] one column | ✅ two columns from a 1180px window |
| Top-bar "Back to the accounts" | MISSING | [FACT] | ✅ |
| "Where to look first" card tinted by level, search icon | PARTIAL | [FACT] neutral info note | ✅ |
| Renewal line tinted inside 60 days | PARTIAL | [FACT] plain | ✅ from the API's `days_to_renewal` and level |
| Example tabs (Active, Past due, …) | – | design-review control | not implemented, by rule |

## Data Hub (`DataHub.dc.html`)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| Upload, four-step card, two tools note, contract disclosure | MATCH | [FACT] `design/data-hub-1440.png` vs `before-app/data-hub-1440.png` | – |
| "Checked, never saved" pill green | DIFFERENT | [FACT] neutral pill | ✅ |
| Upload icon in a 54px accent tile | DIFFERENT | [FACT] bare icon | ✅ |
| Tab strip (Upload · Mapping · Results · Errors) | – | design-review control | not implemented, by rule |

## Actions / Measure (approved extensions, no artboard)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| Same shell, cards, chips, tables | MATCH | [FACT] `before-app/actions-1440.png` | ✅ inherit motion and nav tiles from the shared pieces |

## Executive overview (V1, `Main.dc.html`)

| Item | Status | Evidence | Outcome |
|---|---|---|---|
| Bento, donut, KPI tiles, briefing, campaign, call-first | MATCH | [FACT] `before-app/v1-overview-1440.png` (V1 public build) | – |
| Quick actions as a 4-tile row | DIFFERENT | [FACT] vertical list, leaves empty space under "Risk at a glance" | ⏸ V1 page, outside this V2 task; listed for a follow-up |
