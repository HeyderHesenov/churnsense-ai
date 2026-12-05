# V80 design-to-application gap audit

> **Historical snapshot of 2026-11-29.** This audit was made before pull request #50 and
> compares the application of that day with design v80. The front-end implementation that
> followed was merged in pull request #50 (2026-12-05, merge commit
> `ed1ac0475f3e7164930fd7428c9a251fc441e42b`), which rebuilt the V1 dashboard and the V2
> Prototype to design v85. So many of the gaps below may have been closed since, and some
> may no longer apply as written: for example, §2.1's "nothing exists yet" no longer holds,
> since the application now has an English, Azerbaijani and Russian interface
> (`frontend/src/i18n/`). **No new audit has been made**, so this document is not a list of
> the gaps that remain today: read each item as true on 2026-11-29, and check the current
> code before acting on it. The audit below is kept as written.

Status at the time of the audit: **audit only, awaiting owner review.** Nothing in the application was changed.
This document is the gap list `MASTER_PROMPT.md` §0.3 asks for, written before any
implementation.

| | |
|---|---|
| Worktree | `~/Desktop/churnsense-portfolio-front-door` |
| Branch | `feature/portfolio-front-door` |
| Base | `3d3fae6abd9ff3f37f2c50b451a8d9bb73e0694c` (HEAD = base; only `README.md` from PF1 is modified) |
| Design package | `~/Desktop/churnsense-design.zip`, accepted design v80 (not copied into the repository) |
| Authoritative spec | `churnsense-design/MASTER_PROMPT.md` (wins over every other document) |
| Supporting | `DESIGN_PROMPT.md`, `docs/LOCALIZATION.md`, `docs/IMPLEMENTATION_CHECKLIST.md`, `design/*.dc.html`, `i18n/catalog/{en,az,ru}.json` (1,503 entries each) |
| Date | 2026-11-29 |

## How this audit was done, and its limits

- **Code inspection** of the shell, all eight V1 pages, the V2 workspace (Preview home and
  the four V2 pages), `api/queries.ts`, `v2/api.ts`, both formatters, `lib/preferences.ts`,
  `lib/labels.ts`, `styles/tokens.css`, every CSS module's media queries, and the font
  imports in `main.tsx`.
- **Copy comparison:** every English key of the design catalogs was searched for in the
  application's non-test source (templates matched by their literal parts). The counts
  below are a measure of copy drift, not an exact diff.
- **Six V2 signals:** checked against the **real** backend, in process (FastAPI
  `TestClient` with `CHURNSENSE_V2_DATA_HUB_PREVIEW=1`, loopback client address, no server
  started, no VPS). All 500 accounts were paged through `GET /api/v2/accounts` and one
  account per signal was opened through `GET /api/v2/accounts/{id}` (§5).
- **Not done (deliberately):** no screenshots, no dev server, no side-by-side rendering at
  1440 px / 375 px. Every visual item below comes from code and the artboard sources;
  items marked *verify* need confirmation in the browser at the screenshot step (PF2).

### Classification

| Code | Meaning |
|---|---|
| **A** | Required visual adjustment |
| **B** | Required localization adjustment |
| **C** | Required responsive adjustment |
| **D** | Already correct: no change needed |
| **E** | Needs an explicit owner decision before implementation |

---

## 0. Twelve-screen gap matrix

"Works" = the page is functional today against the real API. "Visual" = closeness to the
v80 artboard judged from code. "Copy" = share of the page scope's design strings found
verbatim in the app (the rest differ in wording, are API text, or are missing).

| # | Screen | Route | Works | Visual | Copy | Loc. | Resp. (≤600 px) | API compatible | Main gaps |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Executive overview | `/` | yes | close (v4 bento) | 83 / 167 | none | partial | yes | tab 3 label, tenure/segments cards belong on Patterns (E), header copy, queue as cards on phones |
| 2 | Customer explorer | `/explorer` | yes | close | 44 / 66 | none | partial | yes | copy ID + toast, sort labels, phone cards, mobile sheet *verify* |
| 3 | Churn patterns | `/patterns` | yes | medium | 21 / 53 | none | partial | yes (one E) | associations in narrow aside (must be full width), tenure + segments cards missing here |
| 4 | Explainability | `/explainability` | yes | medium | 36 / 88 | none | partial | partial | tab labels, dot → customer, Highest/Median/Lowest + rank stepping, "Four kinds of explanation" (E) |
| 5 | Single customer | `/customer` | yes | medium | 37 / 85 | none | partial | partial | API panel vs "What the model would say if…" (E), percentile squares (E) |
| 6 | Retention simulator | `/simulator` | yes | medium | 54 / 157 | none | partial | partial | Compare tab content, "If the guesses are off" grid (E), worked example (E) |
| 7 | Model performance | `/performance` | yes | close | 41 / 127 | none | partial | yes | GitHub "Model card" header link (design forbids), tab hints, segment table as cards |
| 8 | Batch scoring | `/batch` | yes | close | 33 / 86 | none | partial | yes (problems untranslatable, E) | idle "What a file looks like", 422 problem text has no codes |
| 9 | Data Hub | `/v2/data-hub` | yes | medium | 74 / 139 | none | partial | yes | single-flow states (keep), contract card, PII note, verdict tiles, codes → labels |
| 10 | Portfolio | `/v2/portfolio` | yes | far | 22 / 48 | none | partial | yes | stacked level bar, "Who is assessed", per-currency cards (currently a table), level colours |
| 11 | Accounts | `/v2/accounts` | yes | medium | 21 / 32 | none | none | yes | live chip counts, "+N more" signal chips, tinted renewal, phone cards, level colours |
| 12 | Account detail | `/v2/account` | yes | far | 28 / 47 | none | partial | yes | signal cards (stripe, bars/track, evidence chips), snapshot bar chart + level timeline |
| – | V2 Preview home | `/v2` | yes | n/a (no artboard) | n/a | none | ok | yes (no requests) | keep; localize; nav placement depends on E-2 |

No page is missing. Every page already renders real API data; the work is visual and copy
alignment, a localization layer that does not exist yet, and phone-width rules.

---

## 1. Shared shell and components

| ID | Item | Today | v80 | Class | Files |
|---|---|---|---|---|---|
| SH-1 | Language selector | absent from every top bar | last item on the right of every top bar; listbox 236 px, native names, locale tags, check, hint, Esc/backdrop close, short code ≤ 860 px | **B** | `components/shell/Header.tsx`, `Shell.module.css`, new `components/shell/LanguageSelector.tsx` |
| SH-2 | Wordmark | `Logo` icon + "ChurnSense AI" + tag | gradient wordmark "ChurnSense" + outlined "AI" dot; collapsed 38 px "C" tile with slow gradient (off under reduced motion) | A | `components/icons.tsx` (`Logo`), `components/shell/Sidebar.tsx`, `v2/V2Sidebar.tsx`, `Shell.module.css` |
| SH-3 | "Serving" card in the sidebar footer (model, threshold, test precision/recall, validation ECE) | present | not in the design (footer = guide card + disclaimer) | **E** (E-5) | `Sidebar.tsx` (`Serving`) |
| SH-4 | V1 + V2 navigation | V1 sidebar has one "Preview" group with a "V2 Preview" link; V2 has its own sidebar (Start / Your file / Synthetic demo, "Back to the dashboard") | one sidebar; "V2 Prototype · local" group with Data Hub, Portfolio, Accounts (Account detail lights Accounts) | **E** (E-2) | `Sidebar.tsx`, `v2/EntryLink.tsx`, `v2/V2Sidebar.tsx`, `v2/routes.ts`, `v2/Workspace.tsx` |
| SH-5 | V2 sidebar footer | "Local preview" card + "Back to the dashboard" | "Local preview" card + "Rules, not a model: a level says what was observed, not why an account may leave." | A (after E-2) | `v2/V2Sidebar.tsx`, `v2/copy.ts` |
| SH-6 | Name of the V2 area | "V2 Preview" (breadcrumb `SECTION`, docs, tests) | "V2 Prototype" | **E** (E-6) | `v2/copy.ts`, `v2/EntryLink.tsx`, `v2/V2Sidebar.tsx` |
| SH-7 | Top bar structure (drawer button, collapse toggle, breadcrumb, search slot, actions) | present | same | D | `Header.tsx` |
| SH-8 | Document title | static "ChurnSense AI" (`index.html`), never set per page | "ChurnSense AI — <page>", page name translated | B | `app/App.tsx`, `v2/Workspace.tsx` (or `Header.tsx`) |
| SH-9 | `<html lang>` | fixed `en` | follows the language | B | language provider (new), `index.html` stays `en` as default |
| SH-10 | Fonts | **latin subset only** (`@fontsource/geist/latin-*.css`); Azerbaijani `ə` (U+0259, latin-ext) and all Cyrillic fall back to a system font | Geist and Geist Mono with Latin-extended and Cyrillic glyphs | **B** (blocker for az/ru) | `main.tsx` |
| SH-11 | Design tokens | values match v80; names follow v4 (`--sidebar` = `--bg-side`, `--muted` = `--ink-3`, …) | v80 names | D (keep names; no rename) | `styles/tokens.css` |
| SH-12 | V2 level colours | Watch = indigo (`--moderate`), **No signals = green** (`--ok`), Not assessed = default grey, no dash, no hatch | Attention `#e8578f`, Watch `#ec835a`, No signals `#56667b`, Not assessed: no fill, dashed `#3a4552`, hatched | **A** (semantic: green reads as "safe") | `v2/V2.module.css` (`.level[data-level]`), `styles/tokens.css` |
| SH-13 | Page tabs (sticky, numbered, roving tabIndex, arrow keys) | present and tested | same | D (labels per page below) | `components/ui/PageTabs.tsx` |
| SH-14 | Precision fader (16×26 thumb, stepper, ticks, bubble) | present and tested | same | D *verify* bubble hover rule | `components/ui/Fader.tsx` |
| SH-15 | Term tooltip | present, tested | same; `100vw − 32px` clamp | D *verify* clamp at 375 px | `components/ui/TermTip.tsx` |
| SH-16 | Toasts ("Downloaded …", copy confirmations) | none | bottom-right `role="status"` toast, 2.6 s | A (small shared component, no API) | new `components/ui/Toast.tsx`; `lib/useDownload.ts` |
| SH-17 | Copy-ID button | none | next to IDs in detail panels, Clipboard API + fallback | A | `pages/explorer/Detail.tsx`, Toast |
| SH-18 | Static `data-tip` bubbles (KPI tiles, attribution chips, waterfall rows) | none | CSS bubble, `:focus-visible`, hidden on touch | A | `components/ui/Surface.tsx` (`StatTile`), `Badges.tsx`, `base.css` |
| SH-19 | `/` focuses the main search | not implemented | `/` hint drawn in the field | A | `pages/overview/OverviewHeader.tsx` |
| SH-20 | Motion: count-up, reduced motion | `CountUp` + 9 reduced-motion rules | same, plus staggered `rise` on every card and "no replayed animations" | D for count-up; A *verify* stagger outside Overview/Performance | `components/ui/CountUp.tsx`, page CSS |
| SH-21 | States (Skeleton, Empty, Error with retry) | shared components, used on every data page | same, localized | D (copy B) | `components/ui/States.tsx` |
| SH-22 | Skip link, Not-found pages, page error boundary | present, English only, **not in the catalogs** | (not designed) | B (needs owner-approved translations, E-9) | `app/App.tsx`, `components/shell/Shell.tsx`, `v2/Workspace.tsx` |

---

## 2. Localization

### 2.1 Architecture: nothing exists yet

- No language state, provider, `t()` or catalog in the app; every string is English,
  either in per-page `copy.ts` modules (V1: 8 modules; V2: `v2/copy.ts`, `v2/fields.ts`) or
  inline in JSX.
- `lib/preferences.ts` allows only `'sidebar' | 'guide'`. Adding `'language'` is what
  `LOCALIZATION.md` §3 asks for and matches the module's own rule (a UI preference).
  **Class B.** File: `lib/preferences.ts`.
- React Query keys contain no language, so switching language will not refetch (required
  by L §3). **Class D**, keep it that way: the language must never enter a query key.
- Switching must keep route, search params and scroll: the router keeps all page state
  in the query string (`app/router.tsx`, `app/params.ts`), so a context-only change
  already preserves it. **Class D** for the mechanism; add a test (B).

### 2.2 Catalog versus application copy

| Scope | Design strings | Found verbatim in app | Different or missing |
|---|---|---|---|
| shared | 152 | 120 | 32 |
| v1 | 188 | 120 | 68 |
| v2 | 68 | 14 | 54 |
| Main · Explorer · Patterns · Performance | 167 · 66 · 53 · 127 | 83 · 44 · 21 · 41 | 84 · 22 · 32 · 86 |
| Explain · Customer · Simulator · Batch | 88 · 85 · 157 · 86 | 36 · 37 · 54 · 33 | 52 · 48 · 103 · 53 |
| DataHub · Portfolio · Accounts · Account | 139 · 48 · 32 · 47 | 74 · 22 · 21 · 28 | 65 · 26 · 11 · 19 |

What the "different" strings are:

1. **Catalog keys with figures baked in** (B). Many Main/Performance/Simulator keys are
   whole sentences with the current model's numbers ("2,306 of 7,043 score at or above
   0.36", "263 of 374 churners", "$26,547 simulated net benefit at the 0.36 cut"). The app
   builds these from the API. When porting, each must become a template (`{0} of {1} score
   at or above {2}`) with the translation re-templated word for word; never paste the
   numbers (MP §1.5).
2. **API free text** (v2 scope): signal titles, rule text, explanations, next-step
   context, not-assessed reasons, rules-not-applied reasons, methodology statement,
   definitions, notes, and the synthetic segment/industry names. See §2.5 and E-7/E-8.
3. **Wording drift** where the app (design v4) and v80 word the same element
   differently: tab labels and hints, page titles, sort labels, card titles. Listed per
   page in §4 (A, because the artboard is the copy source).
4. **Prototype-only wording** that must not be ported (§7).
5. **App strings that have no catalog entry at all** (B + E-9). A heuristic scan of the
   non-test source found several hundred English literals and JSX texts with no exact
   catalog key. Real examples: the sidebar "Serving" card ("Serving", "Test precision",
   "Validation ECE", "Checking", "Unreachable", "No model"), "Skip to content", the
   not-found and page-error texts, V2 Preview home (all of it), "Back to the dashboard",
   the withheld-outcome states ("…are withheld while the partitions cannot be verified"),
   the simulator's sweep-gap messages, Data Hub refusal cards as the app words them
   (413/404/429/503), the Accounts filter labels ("Segment (exact name)", "All
   currencies", "Any time"). The design never had these screens or states, so no
   translation exists. The first implementation step must produce an exact inventory.

### 2.3 Hardcoded English (structural, not just copy)

| Where | What | Class |
|---|---|---|
| `lib/format.ts` `months()`, `pages/simulator/copy.ts` (months, "1 customer"), `pages/explorer/copy.ts` ("row/rows"), `pages/explainability/copy.ts`, `pages/batch/copy.ts`, `v2/format.ts` `plural()` | English-only `=== 1 ? '' : 's'` plurals (15 sites found) | B: replace with `Intl.PluralRules`-backed templates (`{0\|one\|few\|many}` for ru) |
| `lib/labels.ts` | feature names, category short forms, partition options, profile line, dimension names, model names | B: map by feature/category code; values stay untranslated where L §5 says so (feature identifiers in code contexts) |
| `lib/bands.ts` / badges | band names Low/Moderate/High/Critical used as URL values **and** as labels | B: keep the URL value (`?band=High`), translate only the label |
| `v2/copy.ts` `LEVEL_LABEL`, `STATUS_LABEL`, `PREVIEW_STATUS` | already keyed by code | D for structure, B for the three languages |
| `v2/fields.ts` `FIELD_LABELS` | already keyed by field | D structure, B labels (the field name itself stays untranslated) |
| `pages/batch/Results.tsx:268` | "withheld" / "Yes" / "No" | B |
| `aria-label`s everywhere (`Header`, `Shell`, `Sidebar`, tables, charts, chips) | English | B |
| `test/wording.ts` `CAUSAL` and `tests/test_wording.py` | English-only causal-word list | B: add AZ and RU lists (L §8.1, MP §8.1) |

### 2.4 Locale formatting

| Function | Today | Needed | Class |
|---|---|---|---|
| `lib/format.ts` `int`, `money`, `cents`, `price`, `moneyShort`, `moneyK` | `toLocaleString('en-US')`; currency symbol always *before* the amount | locale argument; az `1.234,50 $`, ru `1 234,50 $` (non-breaking space), compact `28,4 min $` / `28,4 тыс. $` | B |
| `pct`, `probability`, `probabilityPct`, `cut`, `signedPoints`, `tickLabels`, `times` | `toFixed` (decimal point) | decimal comma in az/ru, ru space before `%`, pp unit `f.b.` / `п.п.` | B |
| `moneyK` | hard-codes `$` | uses the currency argument like the others | B |
| `pages/explainability/Dependence.tsx:55` | own `toLocaleString('en-US')` | through `lib/format.ts` | B |
| `v2/format.ts` `longDate`, `shortDate` | `en-GB` ("31 October 2026") | `en-US` in English ("October 31, 2026"), `az-AZ`, `ru-RU` (MP §5.4 names this gap) | B |
| `v2/format.ts` `amount`, `count` | `en-US` | active locale; amount still from the API's decimal text, never summed | B |
| Clamp-aware probabilities (`probability` shows 4 decimals near 0/1) | correct | keep in every locale | D |
| ISO dates inside API text ("on 2026-10-31") | sent as is | stay as sent (L §5) | D |

### 2.5 Validation and error translations

| Source | Has a stable code? | Localizable without an API change? | Class |
|---|---|---|---|
| HTTP failures (`ApiError.status`, `ApiError.code`) | yes | yes: the app already words them itself | B |
| V2 row problems/warnings (`RowIssue.code` + `field`, ~30 codes such as `invalid_date`, `negative_value`, `required_for_canceled`, `duplicate_account_snapshot`) | yes | yes, by `code` + `field`; message values (dates, ranges) must come from the response, so some messages need the server English as fallback | B |
| V2 file-level 422 refusal (`problems: string[]`) | **no** per-problem code | only by matching English text against catalog templates | **E** (E-8) |
| V1 batch 422 (`problems: string[]`, e.g. `missing columns: …`) | **no** per-problem code | same | **E** (E-8) |
| V2 signal title / rule / explanation / next step / not-assessed reason | yes (`code`, `status`, `severity`) | titles, rules, not-assessed reasons, next-step focus: yes by code. Explanations embed values; rebuildable from `evidence`, `observed`, `compared_with` | **E** (E-7) |
| V2 methodology statement, definitions, notes | definitions keyed (`active_mrr`, `exposed_mrr`, `currency`); statement and notes are free text | definitions yes; statement/notes only by exact-text match | E (E-7) |

### 2.6 Charts and tooltips

Every chart's `aria-label`, axis label, legend, hover read-out (`ChartTooltip`) and the
`TermTip` definitions are English strings in page copy modules. Number formatting inside
charts goes through `lib/format.ts`, so fixing §2.4 fixes chart numbers. **B** for all;
files: `components/charts/ChartTooltip.tsx`, every chart component listed per page.

### 2.7 Language persistence

Not implemented (B). Use `writePreference('language', …)` with the existing try/catch;
default `en`; when storage is blocked the choice lives for the session only. No
cross-tab `storage` sync is required by MP (the prototype has one); propose not adding it.

### 2.8 Russian plurals

The catalogs carry 46 plural templates (`{0} {0|аккаунт|аккаунта|аккаунтов}`). The app has
no plural mechanism at all (English `'s'` concatenation). **B**: one helper on
`Intl.PluralRules('ru')` (`one`, `few`, `many`; `other` → the `few` form, L §7).

### 2.9 Azerbaijani (and Russian) wording observations

The catalogs are the owner-accepted translations; these are observations for the owner,
not changes this audit makes.

| # | String | Observation | Class |
|---|---|---|---|
| W-1 | Batch "The two biggest reasons": AZ "Ən böyük iki səbəb", RU "Две главные причины" | `səbəb` / `причины` read as **causes**; the rule is that attributions are not causes. Suggest AZ "Ən böyük iki töhfə", RU "Два крупнейших вклада". The English "reasons" has the same weakness. | **E** (E-10) |
| W-2 | "Customer explorer" → AZ "Müştərilər" | identical to the KPI/column label "Customers" (also "Müştərilər"); the sidebar item and a column header become indistinguishable in AZ | E (E-10) |
| W-3 | Main "A {0}× spread, partly self-selection…" → RU "…отчасти из-за самоотбора" | explanatory "из-за" about the data, not the model; acceptable, noted for the causal-word test (it would match a naive `из-за` rule) | D (test must allow it, or reword) |
| W-4 | "Snapshot" → AZ "Vəziyyət tarixi" | literally "state date"; fine as a column, slightly odd in "Latest snapshot" ("Son vəziyyət tarixi") | D |
| W-5 | AZ number rules (L §8.2: no case ending on a changing number) | the app's English sentences put numbers mid-sentence; templates must be ported as the catalog orders them, not re-built from English | B |

---

## 3. Responsive

What exists: the drawer at ≤ 860 px with focus trap, Esc, backdrop and `inert` page
(`Shell.tsx`, `Sidebar.tsx` `useModalDrawer`); page padding at ≤ 860 px; bento collapse
at ≤ 1180 / 760 px (`Bento.module.css`); one 640 px rule (Performance); `overflow-x:
clip` lock in `base.css`. Media queries in the whole app: 4 × `max-width: 860px`,
1 × 1180, 2 × 760, 1 × 640, 1 × 420, several `min-width` (mobile-first grids).

| ID | v80 rule (DP §9) | Today | Class | Files |
|---|---|---|---|---|
| R-1 | ≤ 860 px drawer `min(300px, 86vw)`, backdrop, trap, Esc, no top nav strip | present | D *verify* width | `Shell.module.css` |
| R-2 | ≤ 860 px selector shows short code EN/AZ/RU | selector absent | C (with SH-1) | `LanguageSelector` |
| R-3 | ≤ 600 px KPI/summary tiles two per row, decorations hidden, ~23 px values, odd last tile spans | no ≤ 600 px rule anywhere | C | `components/ui/Surface.module.css` (`StatTile`), `overview/*`, `performance/*`, `simulator/*`, `v2/V2.module.css` (`.tiles`) |
| R-4 | ≤ 600 px data tables become cards (header hidden; line 1 ID + probability, line 2 band + money/outcome) | grid tables with `role="table"` scroll horizontally; no card layout | C | `overview/RetentionQueue.module.css`, `explorer/CustomerTable.module.css`, `batch/Batch.module.css`, `simulator/Simulator.module.css` (pins), `performance/Performance.module.css` (segments), `v2/V2.module.css` (Accounts, Portfolio, history) |
| R-5 | Dense charts in `.mchart` (min-width 540 px) with the phone-only hint "Swipe sideways to see the whole chart." | none | C | `components/charts/Chart.module.css`, `ChartFrame.tsx`; Histogram, SweepCharts, PrCurve, Dependence, Rankings |
| R-6 | Cross-tab and beeswarm scroll with names pinned (`position: sticky`), row header 112 px | *verify* | C | `patterns/Patterns.module.css`, `explainability/Explain.module.css` |
| R-7 | Chip rows that would stack scroll sideways (`.mstrip`): Explorer presets, Single-customer picker (172 px cards, scroll-snap) | *verify* | C | `explorer/Explorer.module.css`, `customer/Customer.module.css` |
| R-8 | Single customer: `display: contents` ordering (Prediction, waterfall, sentences, what-if, profile, standing); waterfall grid `minmax(0,1.15fr) minmax(64px,1fr) 46px` | *verify* | C | `customer/Customer.module.css` |
| R-9 | Simulator: result hero full width, tiles two per row, steppers `flex: none` | *verify* | C | `simulator/Simulator.module.css`, `components/ui/Fader.module.css` |
| R-10 | Detail panel full-screen sheet on phones | *verify* | C | `explorer/Detail.module.css` |
| R-11 | No horizontal page scroll at 375 / 768 / 1024 / 1440 in all three languages; sidebar stays 264 px, labels wrap; buttons one line | lock present; AZ/RU text length untested | C | all; check in PF2 |

---

## 4. Per-screen gaps

Each screen lists: what works (D), then gaps. "Copy" items mean the artboard's wording
replaces the app's (A), and the three-language version comes from the catalog (B).

### 4.1 Executive overview — `Main.dc.html` → `/` (`pages/overview/`)

Works (D): header with Operating point card, 5 KPI tiles with mini visuals
(`KpiVisuals.tsx`), bento grid, risk donut, briefing, campaign card (amber), "Customers to
call first" (`CallFirst.tsx`), quick actions, histogram, campaign curve, retention queue
with search, band chips, bulk bar, checkboxes, pagination; provenance pill and "Export
scored CSV" in the header; data from `/api/overview`, `/api/customers`, `/api/segments`,
`/api/performance`, `/api/threshold/sweep`, `/api/model-info`, `POST /api/explain`.

| ID | Gap | Class | Files |
|---|---|---|---|
| OV-1 | Tab 3 is "Associations · What risk goes with"; v80 "Drivers · What risk goes with" | A | `overview/tabs.ts` |
| OV-2 | h1 "Where retention risk sits in the book" → "…in the book today"; lead copy differs | A | `overview/Summary.tsx`, `overview/copy.ts` |
| OV-3 | Summary bento holds `WatchSegments` and `TenureLine`; v80 says the Overview "is deliberately not a dumping ground", these live on Churn patterns | **E** (E-4) | `overview/Summary.tsx`, `overview/Bento.module.css` |
| OV-4 | Briefing titles and facts: v80 wording ("About 1 in 3 customers would get an offer", "Risk is highest in the first months", "The scores mean what they say", "A campaign pays, on paper") built from API figures | A | `overview/Briefing.tsx`, `overview/copy.ts` |
| OV-5 | "See all N" header link on Customers to call first, "flag ≥ 0.36" chip text | A *verify* | `overview/CallFirst.tsx`, `overview/OverviewHeader.tsx` |
| OV-6 | Drivers tab: segmented "Contract / Payment / Internet / Price" + "In the model / On its own" | D *verify* labels | `overview/Associations.tsx` |
| OV-7 | Queue on phones as cards with checkbox and Explain link | C | `overview/RetentionQueue.module.css` |
| OV-8 | Histogram scroll box + swipe hint on phones | C | `overview/Histogram.tsx`, `Histogram.module.css` |
| OV-9 | Footer line: present ("produced by running the code"); translate | B | `overview/OverviewPage.tsx` |
| OV-10 | `/` key shortcut and hint in the search | A | `overview/OverviewHeader.tsx` |
| OV-11 | Every string (tiles, donut centre, legends, tooltips, briefing, queue headers, bulk bar) | B | `overview/copy.ts` + components |

### 4.2 Customer explorer — `Explorer.dc.html` → `/explorer` (`pages/explorer/`)

Works (D): filter bar (search, band chips, selects, tenure pair, decision toggle,
partition segmented, presets), summary strip with mean probability and spread histogram,
sortable table with withheld test outcomes, detail panel with ring, attribution bars and
"Explain this customer", skeleton / error / "Reset filters" states, CSV export via
`/api/customers/export`.

| ID | Gap | Class | Files |
|---|---|---|---|
| EX-1 | Copy-ID button in the detail panel + toasts on export/copy ("Exported N rows", "Download blocked by the browser") | A | `explorer/Detail.tsx`, `lib/useDownload.ts`, SH-16 |
| EX-2 | Sort header accessible names ("Sort by probability", …) and loading line "Loading 7,043 scored customers…" (count from the API) | A | `explorer/CustomerTable.tsx`, `explorer/copy.ts` |
| EX-3 | Catalog string "Estimated with 12 orderings in your browser…" is prototype wording: the app's attributions come from `POST /api/explain` | do not port (§7) | `explorer/copy.ts` keeps its own true wording (B) |
| EX-4 | Phone: table as cards; detail panel as full-screen sheet; presets as `.mstrip` | C | `CustomerTable.module.css`, `Detail.module.css`, `Explorer.module.css` |
| EX-5 | All copy, partition labels ("Test (outcome withheld)"), "Withheld" | B | `explorer/copy.ts`, `lib/labels.ts` |

### 4.3 Churn patterns — `Patterns.dc.html` → `/patterns` (`pages/patterns/`)

Works (D): controls (rows, columns, swap, measure), four suggested views with
`aria-pressed`, cross-tab heatmap with suppression, "Highest-churn combinations"
(`Ranked.tsx`), association bars (`Associations.tsx`), focus line, footnote, data from
`/api/segments` only.

| ID | Gap | Class | Files |
|---|---|---|---|
| PT-1 | "Association with churn" sits in the narrow aside; v80: full-width card under both columns, 17 bars in `repeat(auto-fit, minmax(250px, 1fr))`, Gender note on the right ("never stack these 17 rows in the narrow aside") | A | `patterns/PatternsPage.tsx`, `patterns/Patterns.module.css` |
| PT-2 | Left column lacks "Risk fades with tenure" and "Segments to watch" under the cross-tab; the aside should hold only Highest-churn combinations (`flex: 1`, up to 12 rows) | **E** (E-4): reusing `TenureLine` needs `GET /api/overview` on this page (an existing endpoint, no API change, but a new request for the page) | `patterns/PatternsPage.tsx`, reuse `overview/TenureLine.tsx`, `overview/WatchSegments.tsx` |
| PT-3 | Controls card: two balanced rows (selects `flex: 1 1 180px`, suggested views in a 4-column grid, 2×2 on phones) | A *verify* | `patterns/Controls.tsx`, CSS |
| PT-4 | Header strip "TRAIN PARTITION · 4,225 · CHURN 26.5%" (from the response) | A | `patterns/copy.ts` |
| PT-5 | Cross-tab sticky row names at ≤ 600 px, row header 112 px | C | `Patterns.module.css` |
| PT-6 | Range levels `< $35`, `$35–$70`, `$70+` and every label | B | `lib/labels.ts` `level()`, `patterns/copy.ts` |

### 4.4 Explainability — `Explain.dc.html` → `/explainability` (`pages/explainability/`)

Works (D): method strip, beeswarm (`Swarm.tsx`), dependence chart, "one customer, every
attribute" card (from `/api/customers/examples` + `POST /api/explain`), slope chart
(`Rankings.tsx`), data from `/api/explain/global`.

| ID | Gap | Class | Files |
|---|---|---|---|
| XP-1 | Tabs "Global attributions · How the model uses each attribute" / "Two rankings · Association beside the model's own order" → v80 "Attributions · Every attribute, every customer" / "Two rankings · Alone versus inside the model" | A | `explainability/tabs.ts` |
| XP-2 | Clicking a beeswarm dot opens that customer. The global response has `values` and `x` per explained customer but **no customer ID, probability or outcome**, so "ID matched to the book, validation outcome, probability" cannot be rendered without client-side joins or arithmetic | **E** (E-3) | `Swarm.tsx`, `CustomerCard.tsx` |
| XP-3 | Highest / Median / Lowest picks and "‹ #rank of 300 ›" stepping by probability (needs per-customer probability: same limit as XP-2) | E (E-3) | `CustomerCard.tsx` |
| XP-4 | "Four kinds of explanation": k-means (k = 4) on the 18-value attribution vectors, in the browser | **E** (E-3): computes new analytics client-side, against the app's "computes nothing it shows" rule | none today |
| XP-5 | Two sections side by side with `box-sizing: border-box` and equal-height second row | A *verify* | `Explain.module.css` |
| XP-6 | Beeswarm/dependence/slope phone scroll with pinned names | C | `Explain.module.css` |
| XP-7 | All copy, feature names, tooltips ("What is an attribution?") | B | `explainability/copy.ts`, `lib/labels.ts` |

### 4.5 Single customer — `Customer.dc.html` → `/customer` (`pages/customer/`)

Works (D): example picker, grouped profile form with "Set total charges", "Reset to the
README example", prediction ring with band and flag, contribution waterfall, "In plain
sentences", API response panel (`ApiPanel.tsx`); `POST /api/predict`, `POST /api/explain`.

| ID | Gap | Class | Files |
|---|---|---|---|
| CU-1 | "What the model would say if…" replaces the API panel; the prototype re-scores in the browser | **E** (E-1, MP §7.1): only option without browser scoring is one `POST /api/predict` per lever (≤ 6 requests), or leave it out | `customer/ApiPanel.tsx`, `CustomerPage.tsx` |
| CU-2 | "Riskier than N of every 100 customers": 100 percentile squares of the whole 7,043-customer book | **E** (E-1): needs the full scored book in the browser and client bucketing; no endpoint returns percentiles | none today |
| CU-3 | Header copy: eyebrow "Single customer · explainability", h1 "What moved this estimate" vs artboard wording | A | `CustomerPage.tsx`, `customer/copy.ts` |
| CU-4 | Waterfall bar grow-in animation (scaleX, 60 ms stagger), phone grid | A / C *verify* | `Waterfall.tsx`, `Customer.module.css` |
| CU-5 | Phone ordering with `display: contents`; picker as scroll-snap strip | C | `Customer.module.css` |
| CU-6 | Attribution sentences "raises / lowers the estimate" in AZ/RU, feature values (`Yes/No`, months, money) | B | `customer/copy.ts`, `lib/labels.ts` `valueText()` |
| CU-7 | Catalog strings "scored in your browser", "RE-SCORED" | do not port (§7) | — |

### 4.6 Retention simulator — `Simulator.dc.html` → `/simulator` (`pages/simulator/`)

Works (D): amber "Simulated, not measured." strip, four amber faders + formula, cyan
threshold fader with "Use recommended", result tiles, net-benefit and precision/recall
curves (`SweepCharts.tsx`), pins (in memory), sensitivity table ("If the success rate
were…"), Method tab; every figure from `/api/threshold/sweep`.

| ID | Gap | Class | Files |
|---|---|---|---|
| SI-1 | Tab 2 "Compare · Served, recommended, selected, pinned" → v80 "Compare scenarios · N pinned / Pin and compare"; v80 content is a pin grid (one column per pin + current, deltas, remove, "Pin current"); app shows "Served, recommended and selected" plus pins | A (copy/layout); keep the served/recommended comparison only if the owner wants it (E-11) | `simulator/tabs.ts`, `Compare.tsx`, `Scenarios.tsx` |
| SI-2 | "If the guesses are off": break-even success rate, highest offer cost that pays, offers per customer kept, and a 6 × 5 grid of net benefit at each scenario's recommended cut | **E** (E-1): 30 sweep requests, or client arithmetic on sweep points | none today |
| SI-3 | Method tab "How $X is built" worked example (offers sent, churners, kept = TP × success, value of one kept customer from average monthly charge) and "What the simulation leaves out" (live counts) | **E** (E-1): "kept" and "value of one kept customer" are not in the sweep response; TP, flagged, cost and retained are | `Method.tsx` |
| SI-4 | "Pin scenario (n/4)" button wording; Method tab titles ("How the figures are made", "What the API accepts" vs v80) | A | `Scenarios.tsx`, `Method.tsx`, `copy.ts` |
| SI-5 | SIMULATED tag text per language (`SİMULYASİYA`, `СМОДЕЛИРОВАНО`, same on Main and Simulator, L §6.4) | B | `simulator/copy.ts`, `components/ui/Surface.tsx` (`Tag`) |
| SI-6 | Phone: hero full width, tiles two per row, steppers `flex: none`, pins as cards | C | `Simulator.module.css`, `Fader.module.css` |
| SI-7 | Fader accessible names ("Increase cost of one offer", "Reset … to the default, {0}") | B | `Controls.tsx`, `components/ui/Fader.tsx` |

### 4.7 Model performance — `Performance.dc.html` → `/performance` (`pages/performance/`)

Works (D): "re-used holdout" info note, metric tiles with PR-AUC first and accuracy last,
waffle, three plain-language cards, model-choice chart with one-SE rule and candidate
grid, confusion matrix with partition control and threshold fader, PR curve, calibration
plot, segment table, provenance card; `/api/performance`, `/api/model-info`,
`/api/threshold/sweep`.

| ID | Gap | Class | Files |
|---|---|---|---|
| PF-1 | Header has a "Model card ↗" link to GitHub; v80: "Performance has no header actions: never link out to GitHub or other documents from inside the app" | A (needs owner nod, E-12, since it is a deliberate portfolio link) | `performance/PerformancePage.tsx:45,190-199` |
| PF-2 | Tab hints "The headline figures / Why this model" → "Headline test results / Why logistic regression" (the model name must come from `/api/model-info`, not typed) | A | `performance/tabs.ts`, `copy.ts` |
| PF-3 | Tile captions "263 of 374 churners", "ECE · Brier 0.139", "2.4× the no-skill line" built from the API | A *verify* | `Tiles.tsx`, `Plain.tsx` |
| PF-4 | Segment table and model-choice labels on phones | C | `Performance.module.css` |
| PF-5 | All copy and term tips ("What is PR-AUC?", "What is calibration error?") | B | `performance/copy.ts` |

### 4.8 Batch scoring — `Batch.dc.html` → `/batch` (`pages/batch/`)

Works (D): step pills, dashed drop zone with limits, "Use the demo file", "Required
columns" disclosure, validation card with status-code chip, "What you get back", results
with summary tiles, scored table and download; `POST /api/batch/score`, server-side.

| ID | Gap | Class | Files |
|---|---|---|---|
| BA-1 | Idle "What a file looks like" (first 6 demo rows) with "Score these 120 rows" | A: the demo file is already bundled (lazy `?raw` import of `tests/fixtures/demo_customers.csv` in `BatchPage.tsx`); showing six rows means reading that bundled text before upload, no new endpoint, no scoring | `batch/Upload.tsx`, `batch/BatchPage.tsx`, `batch/copy.ts` |
| BA-2 | "What you get back" ends with a green lock line; v80 prototype text "Nothing leaves this browser tab." must **not** be used (MP §7.3); keep the app's server-side wording | D (keep) / do not port | `batch/copy.ts` |
| BA-3 | 422 problems are server English without per-problem codes (`missing columns: …`, `file has N rows; the limit is …`) | **E** (E-8) | `batch/Validation.tsx`, `api/client.ts` |
| BA-4 | Scored rows as cards on phones ("churned Yes/No") | C | `Batch.module.css`, `Results.tsx` |
| BA-5 | All copy, step labels ("Upload" = "Yüklə", verb), status chips | B | `batch/copy.ts` |

### 4.9 Data Hub — `DataHub.dc.html` → `/v2/data-hub` (`v2/pages/DataHubPage.tsx`, `v2/pages/dataHub/`)

Works (D): stateless upload to `POST /api/v2/imports/preview`, "Checked, not saved" note,
contract field list, verdict, row-count tiles, column mapping with per-column field
picker, status translations (≤ 100), MRR per date and currency (never summed), rejected
rows and warnings with `code`, first accepted rows, server notes, 422/413/404/429/503
and unreachable states.

| ID | Gap | Class | Files |
|---|---|---|---|
| DH-1 | The artboard's tab strip (Upload · Mapping required · Validation results · Loading and errors) is a design-review control; the app's single flow is correct | D (do not implement, MP §4) | — |
| DH-2 | Upload: 20-field contract **disclosure** with required tags, four-step "What happens to the file" card, "Two separate tools" note on this page | A | `dataHub/Upload.tsx`, `DataHub.module.css` |
| DH-3 | Mapping: required-field chips (✓ chosen / ! not mapped, live), unresolved list, "Never read: …" personal-column explanation | A | `dataHub/Mapping.tsx` |
| DH-4 | Results: accepted/rejected bar under the tiles, rejected rows filter by field | A | `dataHub/Results.tsx` |
| DH-5 | Refusal cards worded as the v80 "four verdicts" + "422 · file refused / 413 · too large / 404 · preview switch off / 429 / 503 · busy" | A + B | `DataHubPage.tsx` (`FirstFailure`) |
| DH-6 | Row problem `code` shown raw; map code → localized label, keep `code` visible (machine value) | B | `dataHub/Results.tsx` |
| DH-7 | "Use that mapping" / stored example playback / "Design prototype: any file…" | do not port (prototype, §7) | — |
| DH-8 | Field names (`account_external_id`, …) and the user's column names/values never translated, `translate="no"` | B | `v2/fields.ts`, `Mapping.tsx`, `Results.tsx` |
| DH-9 | Tables as cards on phones | C | `DataHub.module.css`, `V2.module.css` |

### 4.10 Portfolio — `Portfolio.dc.html` → `/v2/portfolio` (`v2/pages/PortfolioPage.tsx`)

Works (D): synthetic banner, five level tiles linking to filtered Accounts, eligibility
sentence ("never shown as accounts without risk"), MRR per currency (never added),
exposed-MRR definition, renewals 0–30 / 31–60, rules and method statement, definitions
and notes; everything from `GET /api/v2/portfolio/summary`.

| ID | Gap | Class | Files |
|---|---|---|---|
| PO-1 | "Accounts by rule level": one stacked bar (184/79/132/105) with hover read-outs, All / EUR / GBP / USD switch, each level row links to Accounts | A (all from `levels` and `currencies[].levels`; no arithmetic beyond widths) | `PortfolioPage.tsx`, `V2.module.css` |
| PO-2 | "Who is assessed" card (395 vs 105, with 22 trialing · 29 paused · 54 canceled) | A | `PortfolioPage.tsx` |
| PO-3 | MRR **one card per currency** (active, attention, watch, no-signals, exposed) instead of one table | A | `PortfolioPage.tsx` (`Currencies`) |
| PO-4 | Renewal windows shown as `0–30 days · attention` (raw severity value as a label); v80 shows a level badge | A + B | `PortfolioPage.tsx` |
| PO-5 | Definitions rendered as `term.replaceAll('_', ' ')` ("active mrr"); label by key | B | `PortfolioPage.tsx` |
| PO-6 | Level colours (SH-12) | A | `V2.module.css` |
| PO-7 | Rules list renders API rule text in English | E (E-7) | `PortfolioPage.tsx` |

### 4.11 Accounts — `Accounts.dc.html` → `/v2/accounts` (`v2/pages/AccountsPage.tsx`)

Works (D): search, currency, renewal window, segment, order (Highest MRR disabled until a
currency is chosen), level and status chips, "Clear the filters", 10/25/50/100 page
sizes, empty state, 422 filter refusal, order and levels exactly the API's, Not assessed
shown as "Not assessed" (never "None"), all state in the URL.

| ID | Gap | Class | Files |
|---|---|---|---|
| AC-1 | Level and Status chips with **live counts** (from the summary's `levels` / `not_assessed`, no client counting) | A | `AccountsPage.tsx` |
| AC-2 | Signals column: two chips + "+N more" with a tooltip; today a plain list of titles | A | `AccountsPage.tsx` (`Row`), `V2.module.css` |
| AC-3 | Renewal cell tinted inside 60 days, "in N days" | A | `AccountsPage.tsx` |
| AC-4 | Account cell: name, ID (mono), segment; caption "{N} accounts match. Ordered by …" per sort | A | `AccountsPage.tsx` |
| AC-5 | Empty-search state ("Nothing has "{0}" in its ID or name." + "Clear the search") | A | `AccountsPage.tsx` |
| AC-6 | Rows as cards on phones | C | `V2.module.css` |
| AC-7 | Signal titles by `code`, status/level labels, sort labels, "in N days" plural | B | `v2/copy.ts`, `v2/format.ts` |
| AC-8 | Segment/industry values ("SMB", "Mid-Market", "Healthcare") are synthetic data and an exact-match filter value; the catalog translates them | **E** (E-7) | `AccountsPage.tsx`, `AccountPage.tsx` |

### 4.12 Account detail — `Account.dc.html` → `/v2/account` (`v2/pages/AccountPage.tsx`)

Works (D): account from `?id=`, header with level badge, status, segment, banner,
"Where to look first.", Subscription and Latest snapshot cards, "Why this level" with
every indicator, rules not applied, history table with each snapshot's level, states "No
account chosen", "There is no such account" (404), loading, error with retry.

| ID | Gap | Class | Files |
|---|---|---|---|
| AD-1 | Example tabs (Active, Past due, Trialing, Paused, Canceled, "Opened from the list") | D (design-review control, do not implement, MP §4) | — |
| AD-2 | One card per signal: severity stripe, observed value, explanation, **baseline → current bar pair** for the two declines (from `evidence`), **threshold track** for inactivity, renewal and seat coverage, evidence **chips** `field · date · value` (field untranslated), rule text | A | `AccountPage.tsx` (`Signal`), `V2.module.css` |
| AD-3 | Threshold positions on the track (14/30 days, 10/25 %, 30/60 days): the numbers live only in the API's rule text. Drawing the track needs them as numbers | **E** (E-7): parse from rule text, hard-code the `workbench_rules.v1` values in the client, or draw no track | `AccountPage.tsx` |
| AD-4 | Header: MRR in the header; "MRR · {currency}" | A | `AccountPage.tsx` |
| AD-5 | Snapshot history as a bar chart (Sessions / Key actions / Active users / MRR toggle) over a four-node level timeline, plus the table | A (all from `history`) | `AccountPage.tsx`, new SVG chart reusing `components/charts/ChartFrame.tsx` |
| AD-6 | Not-assessed state: today a bold "Not assessed." + server reason; v80 dashed/hatched treatment | A | `AccountPage.tsx`, `V2.module.css` |
| AD-7 | Observed unit text ("53 days", "45.3%") and dates (`shortDate`, en-GB today) | B | `AccountPage.tsx` `observed()`, `v2/format.ts` |
| AD-8 | Explanation, rule text, next step, not-assessed reason, rules-not-applied reasons localized by code | E (E-7) | `AccountPage.tsx` |

### 4.13 V2 Preview home — no artboard → `/v2` (`v2/pages/HomePage.tsx`)

Keep as it is (MP §2.2). Restyle only through shared components. Localize every string
(B; no catalog entries exist for this page, E-9). Its place in the navigation depends on
E-2.

---

## 5. Six V2 signals: real API compatibility

Run on 2026-11-29 against the base commit, in process (no server, no VPS), with the API's
own preview switch on. Dataset `synthetic_saas.v1`, 500 accounts, as of 2026-10-31.

**Portfolio summary:** attention 184 · watch 79 · no signals 132 · not assessed 105
(trialing 22 · paused 29 · canceled 54); currencies EUR 96 / GBP 46 / USD 358 accounts,
each with its own exposed MRR; renewals 0–30 days 50 (attention), 31–60 days 50 (watch).
Counting `assessment.level` over all 500 list rows gives the same 184 / 79 / 132 / 105,
so list and summary agree. Default sort `priority`.

| Code | Accounts carrying it | Severities | Example account | `title` (API) | `observed` / `unit` | Evidence fields | Matches MP §3.3 |
|---|---|---|---|---|---|---|---|
| `renewal_due` | 100 | attention 50 · watch 50 | DEMO-ACC-000188 | Renewal approaching | `"0"` days | `renewal_date` | yes |
| `inactivity` | 40 | attention 31 · watch 9 | DEMO-ACC-000316 | No recent product activity | `"53"` days | `last_activity_at` | yes |
| `sessions_decline` | 101 | attention 77 · watch 24 | DEMO-ACC-000404 | Fewer sessions | `"45.3"` percent | `sessions_30d` × 2 (2026-10-01, 2026-10-31), `compared_with` 2026-10-01 | yes |
| `key_actions_decline` | 102 | attention 77 · watch 25 | DEMO-ACC-000404 | Fewer key product actions | `"44.9"` percent | `key_actions_30d` × 2 | yes |
| `payment_past_due` | 49 | attention 49 | DEMO-ACC-000132 | Payment past due | `null` / `null` | `status` = `past_due` | yes |
| `low_active_user_coverage` | 83 | attention 47 · watch 36 | DEMO-ACC-000316 | Low active-user coverage | `"0.0"` percent | `active_users`, `seats_purchased` | yes |

- No code outside these six appears in any of the 500 accounts.
- Rule texts returned match the thresholds in MP §3.3 word for word (30/60 days,
  14/30 days, 15 %/30 % falls, 10 %/25 % coverage).
- Not assessed, one per status: DEMO-ACC-000005 (trialing), DEMO-ACC-000017 (paused),
  DEMO-ACC-000023 (canceled): each `eligibility = not_assessed`, `level = null`, zero
  indicators, and a reason per status. The app renders `level: null` as "Not assessed"
  (`v2/parts.tsx` `LevelBadge`) and the Accounts signals cell as "Not assessed", never as
  "None" or "No signals" (D). Only its **styling** is missing (SH-12).
- `observed` is decimal text (`"0.0"`, `"45.3"`); the app shows it as sent with a unit
  suffix; locale formatting must keep it exact (format the text, never `parseFloat` and
  round).
- The design's `v2data/` captures were not used for this check; the live in-process
  responses were.
- Front-end compatibility: every field the v80 Account detail needs (title by code,
  severity, observed, unit, evidence with field/date/value, rule, observed_on,
  compared_with) is in the response. The one thing not in the response as data is the
  **threshold numbers** for the tracks (AD-3, E-7).

---

## 6. Product behaviour checks

| Rule | Evidence | Class |
|---|---|---|
| V1 predictions come only from the backend | `api/queries.ts` requests `/predict`, `/explain`, `/batch/score`, `/customers*`, `/overview`, `/segments`, `/explain/global`, `/threshold/sweep`, `/performance`, `/model-info`, `/health`; no scorer, weights or SHAP code in `frontend/src` | D |
| V2 is synthetic and rules-based | `v2/api.ts` requests only `/v2/imports/preview`, `/v2/portfolio/summary`, `/v2/accounts`, `/v2/accounts/{id}`; banner and `SYNTHETIC` copy on every Workbench page; no probability anywhere in V2 | D |
| Six signals match the API | §5 | D |
| Data Hub is stateless | the `File` lives in page state only; the server checks in memory; nothing links the Data Hub to Portfolio/Accounts (`BOUNDARY` copy, separate queries) | D |
| V2 currencies stay separate | per-currency rows, `amount()` formats the API's decimal text, "never added" copy, Highest MRR sort requires one currency | D (PO-3 changes the layout, not the rule) |
| Not assessed ≠ No signals | `LevelBadge` maps `null` → `not_assessed`; Accounts cell distinguishes it; filter value `not_assessed` exists | D (style A, SH-12) |
| Navigation and filters preserved | all filters, sort, page, tab and selection in the URL (`app/params.ts`); language must stay out of the URL and out of query keys | D |
| V2 gating | `V2_PREVIEW` from `import.meta.env.VITE_CHURNSENSE_V2_PREVIEW`; the lazy `Workspace` import is behind the same condition in `App.tsx`; a bundle test exists (`tests/test_workspace_workbench_api`) | D (must remain true after E-2) |
| Action Center / Experiments | no page, link or route (`v2/routes.ts` comment) | D |
| No causal language | English-only test today | B (AZ/RU lists) |

---

## 7. Prototype-only material (never in `frontend/`)

| Item in the package | Why | Status in the app |
|---|---|---|
| `scripts/prototype_only/scorer.js`, `export_all.py` | in-browser model | absent (D) |
| `preview/` (pages, `mini-dc.js`, `data/model.json`) | preview runtime and model weights | absent (D) |
| Inline scorer and example rows inside `design/*.dc.html` (24 queue rows, 4 example customers) | layout references | absent; app uses `/api/customers` and `/api/customers/examples` (D) |
| Row-level V1 benchmark data (`book.json`, `shap.json`, `background.json`) | not in the package; never in the bundle | absent (D) |
| `reference/v1_reference_values.json` | review comparison values only | do not import; may be used as test expectations only |
| `v2data/` | synthetic captures | optional labelled test fixtures; the app's own MSW fixtures (`v2/test/v2Api.ts`) already cover this — propose not adding them (E-13) |
| Catalog strings that describe prototype behaviour: Batch "Nothing leaves this browser tab.", "Score in the browser", "in {0} ms, in your browser", ", then scored in your browser by an exact copy…", "Every row passed … by the in-browser copy"; Customer "scored in your browser", "RE-SCORED"; Explorer "Estimated with 12 orderings in your browser…"; DataHub "Design prototype: any file chosen here plays back…", "This prototype holds the server's response for one mapping:", "Use that mapping" | describe in-browser scoring or canvas playback | **do not port**; translate the app's own true wording instead (MP §7.3) |
| Design-review controls: V2 "State" switcher, Account example tabs, Data Hub tab strip, Localization guide board | not product features | do not implement (D) |

---

## 8. API incompatibilities (no API change is proposed)

1. **422 `problems` are plain strings** (V1 `POST /api/batch/score`, V2 file-level
   refusal): no per-problem code, so they cannot be "localized by code". → E-8.
2. **V2 free text embeds values** (explanations, next step, not-assessed reasons): the
   codes exist, the sentences must be rebuilt from structured fields or shown in English.
   → E-7.
3. **Rule thresholds are only text** (`rule`, `methodology.rules[].rule`): a threshold
   track needs numbers. → E-7 (AD-3).
4. **`/api/explain/global` has no per-customer ID, probability or outcome**: dot →
   customer, Highest/Median/Lowest and rank stepping are not renderable as is. → E-3.
5. **No percentile endpoint** for the Single-customer "Riskier than N of 100" squares. → E-1.
6. **No endpoint for "what-if" levers** other than one `POST /api/predict` per changed
   record. → E-1.
7. **Simulator scenario grid and worked example** need either 30 sweep requests or
   arithmetic the API does not return ("customers kept", "value of one kept customer",
   break-even). → E-1.

Everything else in v80 is renderable from existing responses.

---

## 9. Reusable existing components

| Component | Reuse for |
|---|---|
| `components/shell/Shell`, `Header`, `Sidebar` (`useModalDrawer`) | unified sidebar, selector slot, drawer (no new shell) |
| `components/ui/PageTabs` | every tabbed page (labels only change) |
| `components/ui/Fader` | Simulator and Performance (already the v80 fader) |
| `components/ui/Surface` (`Card`, `CardHeader`, `StatTile`, `Tag`) | Portfolio currency cards, "Who is assessed", Data Hub tiles, phone 2-per-row tiles |
| `components/ui/Toggle` (`ToggleChip`) | chips with live counts, currency switch |
| `components/ui/States` (`Skeleton`, `EmptyState`, `ErrorState`) | every state, localized |
| `components/ui/Popover` | language listbox (backdrop, Esc, focus return) *verify* fit |
| `components/ui/TermTip`, `InfoNote`, `Disclosure`, `Pagination`, `SortHeader` | as is, localized |
| `components/charts/ChartFrame`, `ChartTooltip` | V2 stacked level bar, snapshot history chart, `.mchart` wrapper |
| `pages/overview/TenureLine`, `WatchSegments`, `Meter` | Churn patterns left column (if E-4 approves) |
| `pages/overview/KpiVisuals` (`ShareRing`) | Portfolio "Who is assessed" ring |
| `v2/parts.tsx` (`LevelBadge`, `DatasetBanner`, `Refusal`) | every V2 page; restyle `LevelBadge` only |
| `lib/format.ts`, `v2/format.ts` | add a locale parameter; no new formatter module |
| `lib/preferences.ts` | `'language'` key |

New files needed (small, no dependency): `LanguageSelector.tsx`, an i18n module (provider +
`t()` + plural helper + catalogs converted to the copy modules' structure), `Toast.tsx`, one
V2 history chart.

---

## 10. Owner decisions (E)

| # | Decision | Options | Recommendation |
|---|---|---|---|
| E-1 | Elements the design computes in the browser: Single customer "What the model would say if…" (CU-1) and percentile squares (CU-2); Simulator "If the guesses are off" (SI-2) and worked example (SI-3) | (a) leave out; (b) what-if via one `POST /api/predict` per lever, others left out; (c) client arithmetic on API values | (b) for what-if only if wanted, otherwise (a); keep the app's "computes nothing it shows" rule; never score in the browser |
| E-2 | One sidebar for V1 and V2 (MP §7.2) | (a) keep two sidebars, restyle; (b) V1 sidebar gains a "V2 Prototype · local" group (Data Hub, Portfolio, Accounts) behind the same `V2_PREVIEW` constant, and the V2 workspace renders the same sidebar | (b): smallest change that matches the design; gating untouched; Preview home stays reachable at `/v2` |
| E-3 | Explainability per-customer features (XP-2, XP-3) and k-means groups (XP-4) | (a) leave out; (b) client join/arithmetic; (c) API change (out of scope) | (a) |
| E-4 | Move `TenureLine` and `WatchSegments` from Overview to Churn patterns (OV-3, PT-2); Patterns would also request `GET /api/overview` | (a) move; (b) keep on Overview, add nothing to Patterns; (c) both pages | (a), matches v80; one extra cached request |
| E-5 | Sidebar "Serving" card (SH-3), not in v80 | keep / remove | keep only if the owner values it; v80 removes it |
| E-6 | Name: "V2 Preview" (repo, docs, tests) vs "V2 Prototype" (v80) | rename UI label only / keep | rename the visible label only; keep docs and code names |
| E-7 | V2 API free text: titles, rules, explanations, next steps, not-assessed and not-applied reasons, methodology, segment/industry names, track thresholds (AD-3) | (a) localize by code, rebuild value-bearing sentences from structured fields, server English for anything unknown; (b) show server English in all languages | (a) for titles, levels, statuses, not-assessed reasons and next-step focus; server English for methodology/notes; segment/industry untranslated (they are data and a filter value); thresholds: E answer needed (parse rule text vs. fixed `workbench_rules.v1` values vs. no track) |
| E-8 | 422 problem strings without codes (V1 batch, V2 file refusal) | (a) server English with a localized lead-in; (b) match against catalog templates | (a): MP says show the server's English when there is no code |
| E-9 | App strings with no catalog translation (Serving card, skip link, not-found, page error, V2 Preview home, withheld states, app-only refusals) | owner supplies or approves AZ/RU | needed before B can close; I can draft them for review |
| E-10 | Wording W-1 ("reasons" → `səbəb` / `причины`) and W-2 ("Müştərilər" twice) | keep catalog / amend | amend W-1 (causal reading); decide W-2 |
| E-11 | Simulator Compare tab: keep the served/recommended/selected comparison beside pins? | keep / v80 pins-only | keep under the pin grid (real API data, no cost) |
| E-12 | Performance "Model card ↗" GitHub link | remove (v80) / keep (portfolio value) | remove from the header, keep the link in README |
| E-13 | `v2data/` fixtures | add / skip | skip; existing MSW fixtures suffice |
| E-14 | Where the v80 reference lives | (a) outside the repo (ZIP on disk); (b) a curated `docs/design-v80/` subset (prompts + catalogs, no `preview/`, no `prototype_only/`, no artboards with inline scorer) | (b) only the three docs and three catalogs, if the owner wants the spec in the public repo; never the whole ZIP |

---

## 11. Files that would change during implementation

Shell and infrastructure:
`frontend/src/main.tsx` (font subsets), `app/App.tsx` (provider, document title),
`components/shell/Header.tsx`, `Shell.tsx`, `Sidebar.tsx`, `Shell.module.css`,
`components/icons.tsx` (wordmark), `lib/preferences.ts`, `lib/format.ts`, `lib/labels.ts`,
`lib/bands.ts` (labels only), `lib/useDownload.ts`, `styles/tokens.css` (V2 level tokens),
`styles/base.css` (`data-tip`, `.mchart`, `.mt-*`), `components/ui/Surface.tsx` +
`.module.css`, `Badges.tsx`, `Fader.tsx`, `TermTip.tsx`, `States.tsx`, `Pagination.tsx`,
`SortHeader.tsx`, `components/charts/ChartFrame.tsx`, `ChartTooltip.tsx`,
`Chart.module.css`; new: `components/shell/LanguageSelector.tsx`, `components/ui/Toast.tsx`,
an `i18n/` module under `frontend/src` (catalog data converted, not the design files).

V1 pages: `pages/overview/{tabs.ts, copy.ts, Summary.tsx, Briefing.tsx, CallFirst.tsx,
OverviewHeader.tsx, OverviewPage.tsx, RetentionQueue.tsx, Histogram.tsx, *.module.css}`;
`pages/explorer/{copy.ts, CustomerTable.tsx, Detail.tsx, Filters.tsx, Summary.tsx,
*.module.css}`; `pages/patterns/{copy.ts, PatternsPage.tsx, Controls.tsx, Associations.tsx,
Patterns.module.css}`; `pages/explainability/{tabs.ts, copy.ts, Swarm.tsx, Dependence.tsx,
CustomerCard.tsx, Rankings.tsx, Explain.module.css}`; `pages/customer/{copy.ts,
CustomerPage.tsx, Waterfall.tsx, Prediction.tsx, Profile.tsx, ApiPanel.tsx (per E-1),
Customer.module.css}`; `pages/simulator/{tabs.ts, copy.ts, Compare.tsx, Scenarios.tsx,
Method.tsx, Controls.tsx, Results.tsx, Simulator.module.css}`; `pages/performance/{tabs.ts,
copy.ts, PerformancePage.tsx, Tiles.tsx, Plain.tsx, Segments.tsx, Performance.module.css}`;
`pages/batch/{copy.ts, Upload.tsx, Validation.tsx, Results.tsx, Batch.module.css}`.

V2: `v2/{copy.ts, format.ts, fields.ts, parts.tsx, V2.module.css, V2Sidebar.tsx,
EntryLink.tsx, routes.ts (labels only), Workspace.tsx}`, `v2/pages/{HomePage.tsx,
PortfolioPage.tsx, AccountsPage.tsx, AccountPage.tsx, DataHubPage.tsx}`,
`v2/pages/dataHub/{Upload.tsx, Mapping.tsx, Results.tsx, DataHub.module.css}`.

Tests (extend, not replace): `test/wording.ts`, `tests/test_wording.py` (AZ/RU causal
lists), `pages/syntheticCopy.test.ts`, page `copy.test.ts` files, `lib/format.test.ts`,
`lib/preferences.test.ts`, `components/shell/Shell.test.tsx`, `v2/gating.test.tsx`, e2e
specs under `frontend/e2e/`.

Never touched: `src/` (backend), `configs/`, `models/`, datasets, `frontend/src/api/*.d.ts`,
V1/V2 flags, `README.md` (PF1).

---

## 12. Minimal implementation sequence

Each step ends with `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e` and the
backend `pytest`, with output shown.

1. **Owner answers E-1 … E-14.**
2. **Fonts** (SH-10): load Latin-extended and Cyrillic subsets of Geist and Geist Mono
   from the existing `@fontsource` packages (their combined per-weight CSS carries
   `unicode-range`, so a subset downloads only when a glyph needs it). Confirm no
   fallback in the browser.
3. **i18n core**: language provider, `'language'` preference, `<html lang>`, document
   title, `t()` with `{0}` / `{=0}` / Russian plurals, catalogs converted into the copy
   modules' keys with figure-bearing keys re-templated; tests for completeness,
   placeholders, plurals and persistence.
4. **Formatters** with a locale argument (`lib/format.ts`, `v2/format.ts`, en-US dates
   in V2), per-locale tests.
5. **Language selector** in `Header` (all pages, V2 included).
6. **Shell**: wordmark, sidebar per E-2/E-5/E-6, V2 footer line, V2 level colours and Not
   assessed styling (SH-12).
7. **Shared pieces**: Toast, Copy ID, `data-tip`, `.mchart`, `.mt-*` phone table cards,
   two-per-row tiles.
8. **V1 pages in sidebar order** (copy to v80, then layout gaps A, then C): Overview,
   Explorer, Patterns, Performance, Explainability, Single customer, Simulator, Batch.
9. **V2 pages**: Data Hub, Portfolio, Accounts, Account detail, Preview home.
10. **Localize every page** (B) and extend the wording tests to AZ/RU.
11. **Verification** (MP §8): 12 pages × 3 languages × 1440 / 375 screenshots (PF2), the
    six signals and three not-assessed statuses in all languages, bundle check for
    weights/scorer/row data, `git diff -- src/` empty.

---

## 13. Recommendation

**HOLD for owner review; GO to implementation once E-1, E-2, E-4, E-7, E-8 and E-9 are
answered** (the others have safe defaults stated above).

Why GO is close: every page works against the real API, the six signals and the
not-assessed handling match the backend exactly, no prototype material is in the app, the
design tokens already match, and most v80 components exist and can be adjusted.

Why HOLD now: localization does not exist at all and needs decisions on API free text and
on app strings the catalogs never covered (E-7, E-8, E-9); several designed elements
would require browser-side computation the app's rules forbid (E-1, E-3); and the
one-sidebar question changes the shell (E-2). The font subset issue (SH-10) blocks any
Azerbaijani or Russian rendering and should be the first change after approval.
