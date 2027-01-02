# The generated history on the V2 pages (V2.5, release 2)

V2 can show one of two sets of synthetic accounts:

| `deployment.v2_accounts` | What V2 shows |
|---|---|
| absent, or `generated` | The 500 accounts made for each request ([Workbench](V2_RETENTION_WORKBENCH.md)). **The deployed demo and every default.** |
| `saas_history` | The [generated SaaS history](V2_SAAS_HISTORY.md): 15,989 accounts over 104 weeks, seed 777, scale 4 |

A process shows one set and never both. Every answer that lists accounts names its set in
`dataset` (`generator_version`, `seed`, `scale`, `as_of_date`). The front end has its own switch:
a build that opens release 2 (`VITE_CHURNSENSE_V25_RELEASES=1,2`) speaks of weekly averages,
trials that ended and accounts that pay monthly. The two are opened together or not at all:
`scripts/verify_deploy_bundle.py` refuses an image in which they disagree. With release 2 closed
and the 500 accounts, the pages, the list of addresses and the bytes of the answers are what they
were.

**Everything is generated.** No company or person is real, and nothing here is evidence about a
real business.

## One file, worked out once

```sh
make saas-site     # site_data/accounts.sqlite3, about a minute
```

`src/churnsense/saas_site/build.py` generates the clean tables, refuses them unless they have the
expected hashes, and works out everything the pages show: each account's state, level and signals,
its four snapshots and 52 weeks, its place in each order, the cohorts and the outcomes of the last
four weeks. It also holds what the Data Hub shows of its seven example files: the answer for every
choice and a small part of them to download ([Data Hub](V2_DATA_HUB_PREVIEW.md), "Seven files
together"). The file is 63.7 MB, is only ever opened for reading, and holds nothing of the
generator's hidden layers, nor of its list of the faults it put into the example files.

It names its generator and its builder by their hashes, the seed, the scale and the hash of its own
rows. All of it is checked when the file has been written, in the image's build and when the
server starts. Any difference stops the build, or the server. A request works nothing out: it reads.

The image makes its own file in a build stage of its own, and only when `configs/deploy.yaml` names
these accounts. Otherwise the image holds no such file ([Deployment](DEPLOYMENT.md), §6 and §8).

### What it costs

Measured on 2027-01-01 in a `linux/amd64` container with the limits of `deploy/compose.yaml` (one
processor, 1,536 MB), on a Mac that emulates that processor, with `scripts/measure_capacity.py`.
The deployed host was not measured.

| | Measured | Allowed |
|---|---:|---:|
| Most memory, start, readers and the two load phases together | 667 MB | 1,000 MB |
| `/ready` after the first start; after a restart | 23.7 s; 10.9 s | 60 s |
| Added to the image: the file | 62.6 MB | 150 MB |
| 95% of answers within, eight readers at once: accounts page | 125 ms | 300 ms |
| one account | 62 ms | 300 ms |
| its 52 weeks | 58 ms | 300 ms |
| summary | 14 ms | 300 ms |
| cohorts | 11 ms | 300 ms |

The eight readers begin each round at the same moment and ask as often as the service lets one
visitor ask: 640 answers in 38 seconds, none refused.

## The rules, by weeks

The history counts use by week, so its snapshots are 28 days apart, on Sundays; the last is
**25 October 2026**, which is "today". A snapshot's use is the average week of the four weeks before
it, to two decimals. A fall compares those four weeks with the four before. The thresholds, the
levels and the exact arithmetic are those of `risk.py`, which is unchanged; the method is named
`workbench_rules.v1-weekly`. A test compares the level Attention with the one the
[forecast's proof](V2_FORECAST_PROOF.md) worked out, account by account, on four dates.

- An account that pays monthly has no renewal date, and the page says so.
- A trial that ended without a subscription was never a customer: its state is `trial_ended`, not
  `canceled`, with a reason of its own.
- Names are made up from the words the 500 accounts' names use, with the account's number.

## Cohorts, lifetime and revenue

Three answers and one account's year. The page Cohorts (`/v2/cohorts`) shows the three, a part of the
page each. The page and its address exist only where the history is shown: a site that serves the 500
accounts has no such page, and a build that does not open release 2 has nothing that leads to it.
An account's own page (`/v2/account?id=…`) shows its year in a block of its own, asked for after the
page: until it is here the block keeps its room, and when it fails the rest of the page stands.

| Address | What it answers |
|---|---|
| `GET /api/v2/cohorts/retention` | Of the customers who joined in a quarter, how many had not left after 3, 6, 9 … months |
| `GET /api/v2/cohorts/lifetime` | How long customers stay, by way of paying and by segment, with 95% ranges |
| `GET /api/v2/cohorts/revenue` | What moved MRR, month by month, and the year's retention, one currency at a time |
| `GET /api/v2/accounts/{account_id}/year` | The account's 52 weeks, events, slow tickets, late invoices and what the rules said |

Each answer carries these definitions. A percentage is the exact ratio cut, not rounded, to one
decimal place, and comes with the numbers it is made of.

**Retention by quarter.**
- A customer belongs to the quarter of their first paid day. A trial is not a customer until it pays.
- "Stayed" means not having left by the same day of the month, that many months after one's own first
  day. The first departure counts, and coming back does not undo it.
- A cell is there only when that much time has passed for the whole quarter. A missing cell is not zero.
- A quarter that began before the data (28 October 2024) is not shown: whoever joined and left before
  it is not in the data.

**Lifetime.**
- The share still customers at each age (Kaplan-Meier): those who left, out of those followed then.
- A customer who joined before the data starts is followed only from the age they had then. So the
  number followed can rise with age. Customers who had left before the data starts and came back later
  are not followed: when they left is not in the data.
- Readings are taken when 13, 25 and 37 months are over whatever months they were: after 397, 762 and
  1,127 days, about a month after each annual renewal.
- The range is Greenwood's, on the log-log scale.
- A difference between groups is what was observed, not its cause.
- `before_data.largest_week_is_first` says whether the week so many joined in is the first week of the
  generated history. The generator starts many accounts at once in that week.

**Revenue.**
- MRR includes add-ons. Start + new + returned + expansion + price rises + contraction + departures =
  end, to the cent, for every month and currency.
- All changes of an account on one day are one step: a seat more and an add-on less on the same day
  count as expansion or contraction by their sum. An add-on bought later is expansion.
- "Departures" is what an account paid on the day before it left.
- A month's `largest_departure_week` is the week of joining that the most departed MRR came from: its
  amount, its share, how many accounts left (`accounts`), and whether it is the history's first week
  (`is_first`).
- NRR: the MRR now of the accounts that were customers a year before, over their MRR then. GRR counts
  each of them at most with what it paid then. "Customers kept" counts accounts and not money.

**An account's year.**
- Each week says what the account was at the week's end (`state`): `customer`, `trial`, `ended` (it left,
  or its trial ended, in that week) or `none`. It tells two empty weeks apart. Of a customer or a trial,
  a week without use means that no data arrived, which is unknown and not zero. Of `ended` and `none`,
  nobody was there.
- `seasons` are the weeks in which most accounts are used less: those that begin from 19 December to the
  end of the year, and those that begin in August. A signal right after them may come from the season.
  The rules do not take it into account.
- `tenure_days` are only the days on which the account was a customer: not those after it left, and not
  those before it came back. `returned_on` is the day it last came back. Where the data begins with a
  return, when the account had left is not in the data: `earlier_days_known` is false, and the days are
  counted from that return. A first row that is an expansion or another change continues a subscription
  from before the data, and the days from `customer_since` count.

`tests/test_saas_site.py` works all of this out again from the clean tables, with none of the code
that wrote the file.

The portfolio's summary has one field more on this data, `first_week_renewals`: of the accounts that
renew within the nearest rule window, how many joined in the history's first week. Annual contracts
renew on the day they began, so that crowd is where the generated data begins. The answer for the 500
accounts has no such field.

## The workspace

A visitor's workspace holds only what a person wrote. What became of an account in the last four
weeks is in the data, so its 9,590 outcomes are read from the file, beside the workspace's own, by one
view. Correcting one copies that record alone into the workspace, with its correction. Copying them all
would have needed several times the 1.5 MiB a workspace may take.

The starting scenario is the plan's mix on these accounts: 16 tasks (4 proposed, 4 approved, 3 in
progress, 3 completed, 1 dismissed, 1 cancelled) and one pilot. No evidence is younger than its task and
no event older. The 500 accounts keep their own scenario.

A workspace names the accounts it was made with. The local preview keeps its workspace between runs, so
it can meet the other set: then every page of the workflow says so, nothing in the file is read as
belonging to the accounts shown, nothing is changed, and `make v2-preview-reset` starts a new one after
keeping a copy.
