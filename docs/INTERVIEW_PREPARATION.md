# Interview preparation

Questions a reviewer is likely to ask about **this** project, answered from
**this** implementation. Every number is measured; the commands that produce
them are named so you can re-run anything live.

The three questions worth rehearsing most are **Q4** (why the simpler model
won), **Q8** (the calibration bug) and **Q16** (the segment the model does not
serve). They are where the reasoning is, and where a weak answer shows.

**Q1 to Q23 are about V1**, the machine-learning churn model on the public
telecom dataset. **Q24 to Q29 are about V2**, the rules-based retention
workbench: a different system, with no model and no probability. Keep the two
apart in an answer; mixing them up is the easiest way to overclaim.

---

## Business framing

### Q1. What problem does this solve, in one sentence?

It tells a retention team **which customers to contact and where to draw the
line**, given what an offer costs and how often it works — and it shows the
reasoning behind each score so a human can overrule it.

The second half matters. A ranked list alone is not a decision; the threshold
is, and it is a commercial choice, not a modelling default.

### Q2. Who uses it, and what do they do differently?

Retention analysts, through the dashboard. Without it, campaigns are either
blanket (wasteful) or driven by intuition ("call the month-to-month people").
With it, the team gets a ranked queue, a per-customer reason, and a simulator
that answers "what if the offer only works 20 % of the time".

### Q3. How do you know it is worth anything?

Measured on the held-out test partition, at the chosen threshold, it catches
**70 %** of churners while flagging a third of the book.

I will not claim a dollar figure. The dataset contains no campaign outcomes,
so the offer success rate cannot be estimated from it. Every monetary number
in the project is labelled SIMULATED and its assumptions are sliders.

---

## Modelling

### Q4. Logistic regression beat gradient boosting? Really?

It did not, in any meaningful sense — and that is the interesting part.

| Model | CV PR-AUC | CV std | CV SE | Val PR-AUC |
|---|---|---|---|---|
| Random Forest | 0.6714 | 0.0152 | 0.0068 | 0.6365 |
| Hist Gradient Boosting | 0.6705 | 0.0148 | 0.0066 | 0.6416 |
| Logistic Regression | 0.6663 | 0.0244 | 0.0109 | 0.6444 |

The three sit within **0.005** of each other in cross-validation. The ordering
is sampling noise.

My first version took the argmax. It picked logistic regression — the right
answer for a bad reason. I replaced it with the **one-standard-error rule**:
the leader is Random Forest at 0.6714, one standard error of its CV score is
0.0152 / √5 = **0.0068**, so everything above **0.6646** is tied, and the tie
breaks on simplicity. All three real models tie, so the simplest wins — by a
margin of 0.0017.

**If pushed on the rule itself:** my second version mixed samples — it took the
leader on validation PR-AUC and subtracted a standard error computed from the
CV folds. A later review caught it; now every quantity comes from the same five
folds, and validation is only reported. Same model selected, byte-identical
artifact. The remaining caveats are stated in the report: fold scores share
rows, so the SE understates uncertainty, and each CV score is the best of its
grid, which slightly flatters the bigger grids.

That choice survives a re-run, is cheaper to serve, and is far easier to
explain to a retention team. On tabular data with strong categorical signal, a
regularised linear model being competitive is the expected outcome, not a
surprise.

**If pushed:** "would a bigger grid change it?" Possibly, by another 0.005 —
still inside the standard error. The honest answer is that this dataset cannot
distinguish these three models, and pretending otherwise is the error.

### Q5. Why PR-AUC and not accuracy or ROC-AUC?

Predicting "nobody churns" scores **73.5 %** accuracy on the test partition and
is worth nothing. That single fact disqualifies accuracy as a headline.

ROC-AUC is better but optimistic under imbalance: it rewards ranking true
negatives correctly, and with 73 % negatives that is easy. PR-AUC asks the
question the team actually cares about — *of the customers we flag, how many
really were going to leave* — and its no-skill baseline is the prevalence
(0.265), so the lift is immediately interpretable.

I report all of them. PR-AUC is what selection optimises.

### Q6. How did you handle class imbalance?

`class_weight="balanced"`, not resampling. At roughly **1 : 2.8** the imbalance
is moderate — this is not a fraud-detection 1:1000 problem. Weighting is
simpler, cannot leak synthetic rows across a cross-validation fold boundary,
and keeps the problem one calibration can fix, which matters because people
read the probability itself.

SMOTE would have added a hyper-parameter, a leakage risk, and a distorted
probability scale, in exchange for nothing this dataset needs.

### Q7. Walk me through your leakage prevention.

Three mechanisms, all structural rather than procedural:

1. **Preprocessing lives inside the `Pipeline`**, so `cross_val_score` refits
   it per fold automatically. There is no code path that fits it elsewhere.
2. **`train_all()` does not accept test data.** Its signature is
   `(X_train, y_train, X_validation, y_validation)`. A test asserts no
   parameter contains "test".
3. **Selection happens in cross-validation on train; calibration and the
   threshold on validation.** Only the final evaluation module computes
   anything from test — a test fails if any other module in `src/` or `app/`
   names `X_test`, bar the split itself and the dashboard's partition labels — and
   `make evaluate` refuses to run without `CONFIRM=yes`. That guard exists
   because the old setup was not enough: the dashboard used to re-score test on
   every visit (see Q23).

The leakage test does not read the code. It fits a scaler on a training split
where `MonthlyCharges` is a constant 100, then asserts held-out rows are
transformed by *those* statistics. If the scaler had seen them it would have
real spread and the assertion would fail.

### Q8. Tell me about a bug you found.

Two worth telling.

**The metadata bug.** `model_meta.json` reported the *candidate's*
pre-calibration metrics while `model.joblib` held the *calibrated* pipeline —
one set of numbers describing two different models. Found by reading the
artifact, not from a failing test.

Not cosmetic, on validation at 0.5: the uncalibrated candidate's precision 0.5095 and
recall 0.7888 against the shipped calibrated model's **0.6723** and **0.5321** - two
different models, so the candidate's figures say nothing about what serves.
`class_weight="balanced"` inflates raw scores, so an uncalibrated 0.5 flags far
more customers than a calibrated 0.5. Publishing the candidate's numbers would
have overstated recall by 48 % relative. Fixed by scoring the shipped pipeline
on its own, publishing both side by side, and adding a test that asserts the
reported metrics match the persisted model.

**The certainty bug.** The dashboard displayed **"100.0 %"** churn probability
for a real customer. Isotonic calibration is a step function; its terminal bins
assigned exactly 1.000 to five customers and exactly 0.000 to 210 (four and
210 after the audit's retrain). No model
fitted on 4,225 rows can claim certainty, and a probability of exactly 1 has
infinite log-odds, which breaks any downstream expected-value arithmetic.
Probabilities are now clamped to `[ε, 1−ε]` with `ε = 1/(2·n_train) = 1.2e-4` —
half of one observation in the training sample, a convention tied to the data
rather than a round number.

### Q9. Why does calibration matter here?

Because people read the probability itself: the API returns it, the dashboard
shows it, and the risk bands are fixed probability ranges. A model that *ranks*
perfectly but reports 0.9 for customers who churn 60 % of the time puts the
wrong customers in "Critical". (The threshold economics use observed outcomes
on validation, so they depend on where the cut falls rather than on the scale —
a distinction I got wrong in an earlier version of these notes.)

Isotonic calibration cut expected calibration error from **0.1441 to 0.0274**
on validation. No calibration error is published for the test partition. I fitted it, measured it,
and kept it *because* it helped — the code keeps the uncalibrated model
otherwise.

It is fitted with `cv=5` on train, not `cv="prefit"` on validation, because
prefit would consume the validation set I still need for the threshold. Each
calibration fold refits the whole pipeline — the first version reused the
preprocessor fitted on all of train, a small leak an audit caught (effect on
validation ECE: 0.0288 → 0.0274).

---

## Evaluation and decisions

### Q10. How did you pick 0.36?

On validation, as the highest threshold within one offer's cost of the best
simulated net benefit — `make train` does it with the model that ships.

| Threshold | Flagged | Precision | Net benefit |
|---|---|---|---|
| 0.30 | 511 | 0.548 | $26,579 |
| **0.36** | **448** | **0.580** | **$26,547** |

The peak is at 0.30. It beats 0.36 by **$32** on a $26.5k figure built from an
*assumed* success rate. Taking the argmax commits the campaign to 63 extra
customers at lower precision for a difference the simulation cannot resolve.

So operating points within **one retention offer's cost** of the maximum are
treated as tied, and the tie breaks toward the fewest customers contacted. The
tolerance is the business's own unit of account — it scales automatically when
the offer gets more expensive — rather than an epsilon I invented.

It is the same discipline as the model selection, for the same reason. I made
the noise-chasing mistake once, recognised it the second time.

### Q11. False positives versus false negatives — how do you reason about it?

- A **false negative** is a churner the model did not flag. Simulated cost: their
  remaining margin, hundreds of dollars.
- A **false positive** is a flagged customer who stayed. Simulated cost: one assumed offer,
  $50 by default — plus any discount they keep, which the simulation does not
  model.

Roughly 10:1, so recall is worth buying with precision, and the optimum sits
well below 0.5. At 0.36 on test: **263 churners caught, 111 missed, 213
unnecessary offers**.

I would not hide that third number. 213 of 476 flagged customers were going to
stay anyway — that is the honest price of 70 % recall.

### Q12. Your test and validation numbers differ. Why?

Validation keeps PR-AUC 0.6441 and ROC-AUC 0.8375.
The test partition publishes only its counts and the rates they give, at one threshold. Where the two can be compared, the differences
are small: ordinary sampling variation across two
1,409-row partitions.

What matters is that nothing was tuned on test, so the gap is an estimate of
generalisation rather than evidence of overfitting. If test had been *much*
worse I would suspect the selection; here it is not.

### Q13. Would you trust these numbers in production?

Not without more. They come from one split of one public dataset — the
confidence intervals are wider than the decimals suggest. I would want repeated
splits or nested CV before quoting a single figure, and I would want drift
monitoring before trusting it past the first quarter.

What I trust is narrower than a once-only holdout, because it was not one. Nothing
was ever tuned or selected on it, and every re-run reproduced the same numbers;
but it was read for three model versions, by reproducibility runs, and by the
dashboard, so I present it as a re-checked estimate, not a pristine one. The
model card lists the history. An independent number would need new data.

---

## Explainability and limitations

### Q14. Your SHAP ranking contradicts your EDA ranking. Which is right?

Both, measuring different things — and both are published.

| Feature | Univariate (Cramér's V) | SHAP |
|---|---|---|
| Contract type | **1st** (0.410) | 4th (8.7 %) |
| Tenure | 2nd (0.352) | **1st** (18.4 %) |

Contract is the strongest signal *on its own*. But it overlaps heavily with
tenure — long-tenure customers are the ones on long contracts — so inside a
multivariate model its *unique* contribution is smaller.

Univariate association answers "what travels with churn"; SHAP answers "what
moves this model". Picking whichever told a neater story would have been easy
and wrong.

### Q15. Can I tell a customer their contract type is causing them to leave?

No, and the project is built to make that hard to do by accident.

SHAP values describe how a feature moved **this model's output** relative to an
average customer. They are not causal effects. The clearest counter-example is
in the data: customers with tech support churn at 15.2 % against 41.6 % without
it — but customers who *buy* support are plausibly more invested to begin with.
Giving support to a disengaged customer may change nothing.

A test asserts that the words "causes", "will prevent" and "guarantees" never
appear in a generated narrative. Wording is a correctness requirement here, not
a style preference.

### Q16. What is the biggest weakness of this model?

Two, and I would volunteer both.

**Conceptually: it is not an uplift model.** It finds customers *likely to
leave*. The business wants customers whose behaviour an offer would *change*.
Those are different sets — some high-risk customers are lost regardless, and
some low-risk ones are the ones an offer would actually move. Closing that gap
needs experimental data this dataset does not contain.

**Operationally: one global threshold leaves whole segments unscanned.**
On validation the model flags **not one** two-year-contract customer and no customer
without internet, so every churner in those two segments (22 without internet; the
two-year count is suppressed) is invisible to any campaign driven by this score. The test partition has no such table: its customers
are listed with their flags and scores, so a figure about a group of them would be
read against known people (docs/MODEL_CARD.md has the reason, and says what older
reports and Git history still hold). That is the optimiser behaving correctly —
low base rates mean few true positives per offer — but it is an emergent
targeting decision rather than a stated one. No flags means *not scanned*, not
*no risk*. Per-segment thresholds are one option, not a fix: they would decide
who gets an offer partly by segment, which is a differential-treatment and
governance question, and each would be tuned on a handful of churners. That is
a policy decision for the business, and they are not implemented.

### Q17. What would you build next?

1. **Nested CV for threshold selection**, so the production model can use all
   non-test data without compromising the operating point.
2. **A stated decision on segment coverage** (Q16), with the business owner:
   accept the global threshold's gaps explicitly, or evaluate per-segment
   thresholds with enough subgroup data, an uncertainty analysis and an
   assessment of who would gain or lose an offer.
3. **Drift monitoring** — PSI on inputs, rolling calibration error on outcomes.
4. **An uplift model**, once there is experimental data.
5. **Fairness auditing** on the demographic attributes I kept, not just the one
   I dropped.

---

## Engineering

### Q18. How do you know the dashboard and the API agree?

By construction, then verified. `models/predict.py` is the **only** code that
turns features into a probability; the dashboard, the API and batch scoring all
call it. `predict_one` is implemented *in terms of* `predict_frame` rather than
beside it, because a separate single-row path is exactly how a form and a batch
job start disagreeing in the third decimal.

Verified live: the same customer scores **0.802979373568** through the library
and `POST /predict`, and on all 120 rows of the demo file the batch endpoint
matches the library to **0.00e+00**. Validation lives on that same path, so a
value the API would reject cannot be scored through the dashboard or the
library either.

### Q19. What happens if the model file is missing?

The API returns **503** with an explanation. The dashboard shows a dead-end
state with the command to run. Neither ever produces a placeholder score.

A wrong prediction served confidently is worse than an outage, because nothing
downstream can tell the difference. The dashboard deliberately stops rather
than rendering empty charts next to live-looking filters — zeros get read as
data.

### Q20. How would you deploy this?

Honestly: I would not deploy *this*, as is. What exists is a reproducible
pipeline and a working service; what is missing is everything that makes a
model safe to leave running.

The gaps, in order: drift monitoring, a retraining trigger, authentication in
front of the dashboard, structured request logging for audit, and an
experiment framework to measure whether the campaign works at all. The README
says the first thing to change before exposing it beyond localhost
(`client.showErrorDetails`).

The public portfolio demo (`docs/DEPLOYMENT.md`) is not a counter-example: it
serves generated customers only, has no accounts and holds no real data, and
nothing it shows is acted on. It demonstrates the service, not a production
retention system.

### Q21. Why this test suite shape?

**634 tests** when these notes were first written (a historical figure; the
current counts, with their date, are in the Quick reference), none needing the
dataset or the network. `conftest.py` generates seeded synthetic
data reproducing the real file's *structure* — the same vocabularies, the
"No internet service" dependency, the blank-`TotalCharges`-at-zero-tenure quirk
— and none of its statistics. Every id is prefixed `DEMO-`.

**No test asserts a performance number on it.** The fixture's statistics are
invented, so a threshold on them would be theatre. What the tests defend is
behaviour: leakage, protocol, cross-consumer consistency, honesty of the
output, arithmetic checked against hand-computed values on tiny inputs.

Writing tests first caught an arithmetic error in my own expected ECE value
before it reached the code — which is the whole argument for the order.

### Q22. Something you changed your mind about?

The chart work, most visibly. I rendered the figures and *looked* at them, and
found six defects no test would have caught: bar labels silently clipped so
`$227,264` displayed as `$227`; a two-group histogram that was unreadable mud
on a bimodal distribution; suppressed heatmap cells painted dark on a
light-to-dark ramp, where dark reads as *maximum* risk.

Also the Python version. The project started on 3.10.0, and every pydantic
model raised at import because `typing.ForwardRef` gained the `is_class`
parameter in 3.10.**1**. I could have pinned an older pydantic. I moved the
interpreter instead, because pinning works around a symptom of running an
unpatched 2021 build. The migration also lifted `shap` 0.49 → 0.52, and the
pipeline reproduced bit-identical results across it — which is better evidence
of reproducibility than anything I could have asserted.

### Q23. What did reviewing your own finished project turn up?

Defects every test had passed. The worst: batch scoring dropped duplicate rows
and renumbered the rest, so the API attributed probabilities to the wrong
customers; calibration reused a preprocessor fitted on all of train inside its
own CV folds; and per-customer SHAP rested on a single sampled ordering — with
only the seed changed, the top three contributors moved for 37.5 % of customers.
The documentation also cited a gender ablation that no code had ever run.

Each was reproduced first, fixed, and pinned with a test that fails on the old
code. The leak and the SHAP fix changed the model, so the test set was scored
again; both fixes were decided before it. Full table in
`docs/PROJECT_WALKTHROUGH.md` §10.

A second review asked how often test had really been read, and the honest
answer was "far more than the docs said": the dashboard's performance page
scored it on every visit, `make test` drove that page, and every
reproducibility check ran `make all`. It also found the one-SE rule mixing a
validation leader with a CV standard error. The fixes — `make dev`, an explicit
`make evaluate CONFIRM=yes`, the threshold chosen in training, a test that bans
`X_test` elsewhere, the corrected rule — changed no model: the artifact is
byte-identical. The history is written down in the model card.

---

## V2: the rules-based retention workbench

### Q24. What is V2, and how is it different from V1?

V1 is a **prediction system**: a calibrated model scores telecom customers and
returns a churn probability. V2 is a **retention workflow prototype** for B2B
SaaS accounts: a portfolio view, a prioritised account list and an account
review, plus a Data Hub that checks a CSV of account snapshots.

V2 has **no model**. Every assessment is `method: "rules"` with a version
(`workbench_rules.v1`), nothing is trained, and no response has a probability
field. An account's level (attention, watch or no signals) comes from six
written rules: a past-due payment, an approaching renewal, inactivity, a fall in
sessions or key actions, and low active-user coverage of purchased seats. Each
signal carries the observed value, the rule in words and the fields it read.

If asked "so what does V2 predict?", the answer is: nothing. It says what was
observed and which rule it crossed, not why an account may leave.

### Q25. Why build it separately instead of extending V1?

Because the data and the honest method are different. V1's dataset is one
snapshot of telecom customers with a churn label, so a supervised model can be
trained and evaluated. A SaaS account is a series of snapshots with MRR,
renewals, seats and usage, and there is no SaaS dataset with real outcomes
here, so a model would have nothing to learn from or be checked against. Rules
with stated thresholds are what can be defended without outcomes; the
documentation calls them initial operational heuristics, not validated ones.

The code shows where the line is, and it is a **domain and data** line, not two
separate services:

- **Separate domain.** V2's code lives in `src/churnsense/workspace/`. It does
  not import V1's telecom contract, book, model, prediction or evaluation code,
  and the Workbench reads its own synthetic generator, never the telecom data or
  the model. V1's model, prediction and business logic import nothing from V2's
  domain logic either.
- **One process, one shared API layer.** `src/churnsense/api/main.py` imports
  `churnsense.workspace.api.install` and calls it at startup. The installer adds
  V2's routes only when `CHURNSENSE_V2_DATA_HUB_PREVIEW=1` and
  `deployment.mode` is `local`; otherwise it adds nothing, and the routes check
  the mode again on every request, so a public demo never serves them.
- **Shared infrastructure, on purpose.** The workspace reuses the API's
  plumbing: the configuration (`churnsense.config`), the middleware (V2's routes
  sit behind the same loopback, host, body-size and rate limits, and the
  installer registers its paths with it), the batch slots
  (`churnsense.api.state`), the `ErrorResponse` schema and the project's
  `SchemaValidationError`.

So the defensible phrasing is: the API knows how to mount V2, and V2 reuses
the API's infrastructure, but neither side's domain logic depends on the
other's. The front end has its own, separate gate: the V2 pages are built only
with `VITE_CHURNSENSE_V2_PREVIEW=1`, and the default build holds no V2 code.

### Q26. Walk me through V2's data flow.

There are two tools that share nothing:

1. **Portfolio, Accounts, Account detail** read a deterministic synthetic
   dataset: 500 generated accounts (`DEMO-ACC-000001` onwards), four snapshots
   30 days apart, snapshot date 31 October 2026, in USD, EUR and GBP. It is
   generated from a fixed seed on each request; nothing is cached or stored.
   The rules assess each account from its snapshot and only earlier ones, so
   history never reads the future.
2. **Data Hub** takes an uploaded CSV, checks it in memory, returns a preview
   and discards it. A checked file **never** reaches the workbench; an
   end-to-end test uploads account IDs that exist only in the file and confirms
   none appears in the account list.

The browser computes nothing: every count, level, order and amount on a V2 page
is the API's own, and the page only formats and labels it. Amounts are exact
decimals end to end, and **no total ever adds two currencies**, which is why
"highest MRR" ordering needs a currency filter.

### Q27. How does the CSV validation work?

Against one contract, `account_snapshot.v0`: one row per account per snapshot
date.

- **Mapping.** Without a mapping, a column matches a field only by its exact or
  normalised name; no fuzzy matching, synonyms or model. A field two columns
  match is ambiguous and not chosen. If a required field is missing, the answer
  is "mapping required" and no row is validated. A mapping the user sends is
  complete and the only one used; an optional status translation maps source
  values such as `live` to a contract status.
- **Personal columns.** A column whose name says it holds an email, phone,
  address or birth date is dropped before mapping and its values are never
  read; ID and name values that look like an email or a phone number are
  rejected. This narrows what reaches the service; it is not a guarantee.
- **Rows.** Every row is checked; a row with any problem is rejected with its
  spreadsheet row number, field, code and message, and the rest are accepted.
  Repeated account-and-date rows are all rejected, none kept silently. No
  message repeats a value from the file.
- **The whole file** is refused with its reasons when it is empty, not UTF-8,
  malformed, over 5 MiB, 10,000 rows or 1,000 columns.

The response reports what *would* be imported: row counts, the mapping applied,
MRR per date and currency, rejected rows and warnings. `committed` is always
false: there is no endpoint that imports anything.

### Q28. Why rules and not a model, if you can build a model?

Because a model needs outcomes to learn from and to be evaluated on, and V2 has
none: its accounts are synthetic, and its uploads are never kept. A model
trained on generated data would only rediscover the generator. Rules are
transparent, testable on exact boundaries (every comparison is in whole
numbers, so rounding never decides a level), and easy for a customer-success
team to argue with. The cost is that their thresholds are heuristics, and I say
so wherever a level is shown.

### Q29. What are V2's limits?

- **A local preview, not a product.** No authentication, no organisations or
  tenants, no managed database and no persistent storage of customer data. It
  binds to `127.0.0.1` and must never hold real customer data.
- **Synthetic data only** in the workbench, so nothing in it is evidence of
  model performance or business outcomes.
- **Exposed MRR is not a forecast.** It is the gross MRR of accounts with an
  attention or watch signal, not predicted loss and not revenue saved.
- **The later workflow is local and descriptive.** The Action Center (tasks)
  and Impact & Experiments run on this machine only, behind their own switch,
  in a local SQLite file with one fictional reviewer and a simulated date.
  Nothing is sent to a customer, the synthetic outcomes are illustrative only,
  and an experiment is described by assigned arm with no test and no causal
  claim.
- **Not deployed.** The public demo serves V1 only.

---

## Quick reference

| Fact | Value |
|---|---|
| Dataset | IBM Telco, 7,043 × 21, 26.54 % churn, Apache-2.0 |
| Split | Stratified 60/20/20, seed 42 |
| Selected model | Logistic Regression (`C=10`), isotonic-calibrated |
| Selection rule | One-standard-error on 5-fold CV PR-AUC (cutoff 0.6646), tie broken on simplicity |
| Threshold | 0.36, chosen on validation by `make train`, one-offer indifference band |
| Test (re-used holdout, recorded 2026-10-09) | P 0.5525 · R 0.7032 · F1 0.6188 |
| Backend suite (post-merge, 2026-12-05, `main` at `ed1ac04`) | 5,971 passed, 14 skipped |
| Vitest (post-merge, 2026-12-05) | 1,993 passed |
| Playwright `v2-preview` + `v2-built` (post-merge, 2026-12-05) | 28 passed |
| GitHub CI on pull request #50 | 12 of 12 checks passed |
| Suite size, historical (when these notes were first written) | 497 passing (483 without data), Python 3.12.13 |
| V2 method | Rules (`workbench_rules.v1`), no model, no probability |
| V2 data | 500 synthetic accounts, snapshot 31 October 2026; Data Hub stores nothing |
