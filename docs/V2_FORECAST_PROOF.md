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
