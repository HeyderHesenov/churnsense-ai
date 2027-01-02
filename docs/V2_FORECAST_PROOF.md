# Does the forecast find more leavers than a sensible manager? (V2.5)

**All of the data here is synthetic.** The generator (`src/churnsense/saas_history/generate.py`)
wrote the relations the model then finds, so nothing on this page shows that the forecast would
work for real customers. It answers one narrower question: is the order of the forecast worth
showing in the demo, or is the simple way as good?

Part 1 is the protocol. It was written, hashed and committed before any test seed was generated;
`tests/test_saas_forecast.py` compares its hash. Part 2 holds the model and the result.

## Part 1. The protocol

### 1. The question

A team makes 25 calls a week. Does calling in the order of the forecast reach more of the
accounts that are about to leave than calling in the order a sensible manager would use without
a model? If it does not, no forecast is shown.

What was known before this was written, from the three build seeds and a first form of the model:
leavers found in 100 calls by forecast, simple way and rules were 38, 21 and 9 on seed 777,
11, 7 and 3 on seed 101, and 23, 12 and 6 on seed 202. Seed 777, the site's own, flatters the
forecast most, so it does not decide.

### 2. What is forecast, and for whom

- **Leaving:** the account's core subscription ends within 90 days after the date with
  `end_reason = canceled`: on one of the days 1 to 90 after it. The same is asked for 30 and for
  60 days. The end of a trial or of an add-on is not leaving.
- **Accounts:** those with a paid core subscription at the end of the date, whose
  `customer_since` is more than 60 days before it (61 or more).
- **What may be known:** facts of the date or earlier. A column filled in later counts from the
  date it was filled in. Nothing of `truth/` or `raw/` is read, and the `pilot_assigned` events
  are not a feature.

### 3. Dates

- **Training:** every four weeks from 2025-04-20 to 2025-12-28, ten dates. The last training
  outcome is known on 2026-03-28.
- **Test:** 2026-04-19, 2026-05-17, 2026-06-14 and 2026-07-12. The first is 22 days after the last
  training outcome, so no training outcome overlaps a test date. The last test outcome is known
  on 2026-10-10, inside the data, which ends on 2026-10-25.
- The model is trained once for a seed, on its ten training dates, and used on its four test
  dates.

### 4. Three ways to choose 25 calls

On each test date the 25 calls are divided between currencies in proportion to the number of
accounts with a forecast: whole calls first, the rest to the largest remainders. Equal remainders
go to the currency with more accounts, then by its code. Inside a currency the order is:

- **forecast:** the probability of leaving within 90 days × MRR, highest first;
- **simple way:** accounts billed yearly that renew within 90 days first, then by MRR;
- **rules:** accounts at the level Attention first, then by MRR. The level is the one of the
  repository's own engine (`churnsense.workspace.risk`), given the average week of the last four
  against the average week of the four before.

MRR is that of the core subscription. All three ways choose from the same accounts, with the same
division. Accounts that are equal go by their id. Four dates of 25 calls are 100 calls: every
number of leavers below is out of 100 calls. An account may be called on more than one date and
is then counted on each, for all three ways alike.

### 5. Seeds

- **To build with:** 777, 101 and 202. Features, model and settings are chosen on these alone.
- **To test on:** 2001 to 2010, all at scale 4. For each, the model is trained on that seed's own
  past. The model is frozen by a commit before the first of them is generated, and they are
  run once.
- If a fault of the code is found after they were opened, it is corrected, the first result stays
  in this document, and the test is made again on 2011 to 2020. That a result is not liked is no
  fault: it changes neither the model, nor these rules, nor the seeds.

### 6. When the forecast has passed

All four together:

- **(a)** Over the ten test seeds, the mean of (leavers found by the forecast − by the simple way)
  is at least 5 in 100 calls, and the lower end of its 95% t-interval is above zero. One seed is
  one unit, so the interval has 9 degrees of freedom.
- **(b)** The lower end of the same interval for (forecast − rules) is above zero.
- **(c)** On seed 777, which the site is to show, the forecast finds no fewer than the simple way
  and no fewer than the rules.
- **(d)** The probability is right on average: the mean forecast divided by the share that left,
  for each seed over all accounts of its four test dates, has a mean over the ten seeds between
  0.8 and 1.25, for 30, for 60 and for 90 days.

If (a), (b) or (c) fails, no forecast is shown. If only (d) fails, the order is useful, and the
percentage may not be shown on a page.

### 7. What is reported whatever comes out

These decide nothing. They are given so that the result can be judged:

- every test seed on its own, also those where the forecast loses, and where 777 stands among them;
- 10, 25, 50 and 100 calls a date, and how many different accounts the leavers found are;
- the MRR of the leavers found, each currency on its own and never added up. Where the simple way
  finds more of it, that is said at the top;
- PR-AUC; forecast against fact in ten steps of the forecast; weak groups by segment, currency,
  billing, new accounts and accounts without usage data;
- for each seed, an interval from resampling its accounts, each with all of its dates.

<!-- end of protocol -->

## Part 2. The model

Written after the protocol and before the test. Nothing here changes a rule of part 1.

**What it is.** Gradient boosting on trees (`HistGradientBoostingClassifier` of scikit-learn, no new
dependency), with 52 features of what was known on the date: how usage moves against the account's
own past, seats in use, the next renewal, unpaid and once failed invoices, support tickets, surveys,
notices of a price increase, a changed contact and the contract. `src/churnsense/saas_forecast/features.py`
lists them by group. The randomised groups of the calls pilot are not among them.

**Three horizons, in order.** One model answers for 90 days. Two small logistic models then answer,
among accounts that leave, whether it is within 60 of the 90 days and within 30 of the 60, and the
answers are multiplied. So for every account the chance within 30 days is never above the one within
60, nor that above the one within 90.

**How it was chosen.** On the three build seeds alone. Boosting was better than logistic regression
on every one of them by PR-AUC, and on two of three by leavers found. Three other settings of the
boosting (a slower one, a more cautious one, one that sees half of the features at each split) were
the same within the noise, so the first setting was kept: choosing the luckiest would only have
looked better.

| On 777 / 101 / 202 | PR-AUC, 90 days | Leavers in 100 calls |
|---|---|---|
| **boosting, first setting: the model** | 0.258 / 0.235 / 0.237 | 30 / 10 / 25 |
| boosting, slower | 0.255 / 0.237 / 0.233 | 35 / 11 / 23 |
| boosting, more cautious | 0.257 / 0.240 / 0.232 | 32 / 11 / 23 |
| boosting, half of the features | 0.256 / 0.237 / 0.233 | 32 / 11 / 22 |
| logistic regression | 0.224 / 0.188 / 0.200 | 28 / 12 / 17 |
| the simple way, for comparison | | 21 / 7 / 12 |
| the rules, for comparison | | 8 / 3 / 8 |

These differ from two numbers in section 1. The features were written again for this repository, and
with them the model finds 30, 10 and 25 leavers where the earlier trial found 38, 11 and 23. The
rules find 8, 3 and 8 instead of 9, 3 and 6, because the trial used a points shortcut that took two
"watch" signals for one "attention"; the protocol asks for the engine itself. With the shortcut the
same code gives 9, 3 and 6 again. The simple way is the same in both.

**No look ahead.** `tests/test_saas_forecast.py` deletes every row after a date, changes every
column that is filled in later, and asks for the features of that date again: they are the same
byte for byte. Seven leaks put into the code on purpose were each caught, and so was an eighth once
a date in the middle of a week was added.

**Reasons.** For each account up to three things that raise its chance most. Tree SHAP divides the
90-day forecast (in log-odds) over the features, they are added up by group, and the highest groups
are named; one that adds less than 0.1 is not. An account's industry or segment is never given as a
reason. For the 9,050 accounts of the last test date of seed 777 it takes about 2 seconds on a Mac,
beside 1.5 seconds to train the model. A third of the accounts have no reason; each of the 500 with
the highest chance has one. A reason says what the model leaned on, not why a customer leaves.

**From the earlier ML branches.** Nine studies from the V1 work were never merged; most are on the
telecom data. The method of the one on temporal validation was taken: a protocol written and
hashed beforehand, a gap between what is learned from and what is tested on, and intervals that draw
whole accounts. Its code was not: it is made for real data, and says itself that synthetic data is
no baseline for it. Decisions of the others that shaped this work: calibrating again was not shown
to help there, so none was added here and condition (d) only checks; the best cut-off was too
uncertain to move, and here there is none, because the team calls a fixed number of accounts; the
effects of single, related features were unstable there, so reasons are given by group. The features,
the thresholds, the data contract for real customers and the storage for a real pilot were not used.

## Part 3. The result

Run once, on 2026-12-31, with the model frozen in the commit before. No fault of the code was found
afterwards, so 2011 to 2020 were not opened. The whole report, with every seed, is
[`reports/saas_forecast/proof.md`](../reports/saas_forecast/proof.md).

**The forecast has passed all four conditions.** Of 100 calls, 12.6 reach an account about
to leave when a manager chooses the simple way, and 21.5 when the forecast does: the mean of ten new
histories.

| Condition | Result |
|---|---|
| (a) at least 5 more than the simple way, interval above zero | +8.9, 95% interval +5.4 to +12.4 |
| (b) more than the rules, interval above zero | +16.5, 95% interval +12.6 to +20.4 |
| (c) on seed 777 no fewer than either | +9 and +22 |
| (d) mean forecast over the share that left, 0.8 to 1.25 | 1.007, 1.028 and 1.019 for 30, 60 and 90 days |

What the numbers do not say by themselves:

- The forecast found more in each of the ten seeds, but in two of them only two more. One company has
  one history: it may see a difference anywhere from +2 to +16, as these ten did.
- About four calls in five still reach an account that does not leave within 90 days.
- One account can be called on several dates. The 21.5 leavers are 12.4 different accounts, and the
  12.6 of the simple way are 6.3.
- More leavers is not always more money. In 8 of 33 pairs of a seed and a currency the simple way
  found leavers with more MRR; the report names them at its top.
- The forecast is weakest among accounts billed monthly (PR-AUC 0.174, 2.7 times the share that left,
  against 11.2 times for yearly ones).
- Finding an account is not keeping it. Nothing here measures what a call changes.

### An extra check, on twenty other seeds

Afterwards the same frozen model was run on seeds 3001 to 3020. **They are not the seeds of the
protocol, and they do not change its result:** nothing was chosen by them, and no condition is read
on them. They say how far the number above can be trusted. Of 100 calls the forecast reaches 20.15
leavers, the simple way 13.9 and the rules 6.15: +6.25 on the simple way (95% interval +3.8 to +8.7)
and +14.0 on the rules (+11.0 to +17.0). So the +8.9 of the ten seeds was a somewhat lucky result. The
condition would hold here too, by less. In three of the twenty (3002, 3006 and 3019) the forecast found
fewer than the simple way, so nobody may say, on the site or elsewhere, that it is ahead in every
history.

Accounts about to leave among 100 calls:

| Seed | Forecast | Simple way | Rules | | Seed | Forecast | Simple way | Rules |
|---:|---:|---:|---:|---|---:|---:|---:|---:|
| 3001 | 24 | 14 | 6 | | 3011 | 18 | 15 | 5 |
| 3002 | 11 | 13 | 6 | | 3012 | 20 | 11 | 5 |
| 3003 | 18 | 14 | 6 | | 3013 | 15 | 11 | 5 |
| 3004 | 23 | 13 | 9 | | 3014 | 13 | 5 | 5 |
| 3005 | 18 | 16 | 5 | | 3015 | 23 | 11 | 5 |
| 3006 | 9 | 13 | 3 | | 3016 | 16 | 12 | 4 |
| 3007 | 27 | 15 | 7 | | 3017 | 13 | 10 | 6 |
| 3008 | 41 | 25 | 7 | | 3018 | 27 | 18 | 8 |
| 3009 | 21 | 13 | 5 | | 3019 | 29 | 30 | 13 |
| 3010 | 24 | 12 | 8 | | 3020 | 13 | 7 | 5 |

`make saas-forecast-check SEED=2001` generates a seed again and compares it with its stored result;
`make saas-forecast-report` writes the report again from the stored results. A test holds the files
the result depends on to their frozen hash. Whoever changes one of them, the rules engine included,
has a model or a comparison that this test did not measure, and must say so here.

### Where the site uses it

The same frozen model, trained on the same days of seed 777, gives the forecast of V2
([V2_SITE_DATA.md](V2_SITE_DATA.md#the-forecast)). While the site's file is built, that model is measured on
the four test days again and compared with the stored result of seed 777, and both carry one version.
The evidence the site answers with is read from the stored results of the eleven seeds above; the twenty
other seeds are in this document only.
