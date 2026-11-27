# ML evaluation harness (M-ML1)

How a change to the model is judged now that the held-out partition is closed. The
partition's one release is published (`governance/held_out_release.json`, state
`published`), and two tables on the same customers would say what individual customers did
(`src/churnsense/evaluation/release.py`). So no new model is evaluated on it, by this
harness or anything else. Evidence comes from the 5,634 customers of the training and
validation partitions, by repeated cross-validation of the whole training procedure.

**What it is not.** Its figures are cross-validation estimates on rows that were used to
develop the shipped model, its calibration and its threshold. They are not an independent
holdout estimate, and they must never be quoted as one.

## Running it

```bash
make cv-evaluate                                   # production procedure, 5 folds x 10 repeats
make cv-evaluate CV_ARGS="--compare no-calibration"  # plus a paired comparison on the same folds
```

It takes several minutes per configuration and writes two files, nothing else:
`reports/cv_evaluation.json` (the full record) and `reports/cv_evaluation.md` (the summary).
No artifact is written, and `artifacts/`, the release ledger and every other report keep their
bytes. Options: `--repeats`, `--folds`, `--seed` (default: the configured seed),
`--compare NAME` (repeatable), `--output-dir`.

## Protocol

1. **Provenance first.** The dataset is read through `load_clean`, which checks its pinned
   SHA-256. The split is rebuilt, and `check_provenance` refuses to go on unless the file and
   the partitions are the ones `artifacts/model_meta.json` records.
2. **The pool.** `development_frame` takes the training and validation rows of the clean frame,
   sorted by index, and nothing else. It names those two partitions only (a test runs it against
   an object that fails on any other attribute), and the module never names the held-out one
   (an AST test).
3. **Baseline reproduction.** The shipped configuration (`model_key` and `best_params` from the
   sidecar) is re-scored on the training partition with the exact splitter `make train` used
   (`train._folds`). Its mean must match the recorded `cv_score` within 0.001; the record
   states the difference.
4. **The fold plan.** `RepeatedStratifiedKFold` over the pool in index order: 5 folds, 10
   repeats, the configured seed. Every row is scored exactly once per repeat. The plan is
   recorded in full (one string of fold numbers per repeat) and fingerprinted together with
   the rows' index.
5. **The procedure, inside each outer training fold.** `TrainingProcedure` splits the outer
   training rows, stratified, into an inner training and validation share in the proportion of
   the real split (validation : train = 20 : 60). It then calls `train_all` unchanged:
   - preprocessing fitted inside every pipeline;
   - grid search and the one-standard-error selection by cross-validation on the inner
     training rows;
   - the calibration decision and the threshold rule on the inner validation rows.

   The outer fold is passed to none of it, and is scored only afterwards, at the threshold
   chosen without it.
6. **Metrics per outer fold:**
   - ranking: PR-AUC (average precision), ROC-AUC, and top-decile precision and lift;
   - probability quality: log-loss, Brier score, ECE (10 bins), and the calibration
     intercept and slope;
   - the decision at the chosen threshold: precision, recall, F1 and the confusion matrix;
   - the threshold itself, its simulated net benefit, and its regret against the fold's own
     best threshold.
7. **Summaries.** For each metric: the mean over the 50 folds, the fold SD and a 95% interval.
   The confusion matrix is summed over the folds of each repeat, where every customer appears
   once, and then averaged over repeats.

### Calibration, evaluated out of sample

The calibration decision is taken on the inner validation rows. Whether it worked is measured
on the outer fold, by:
- log-loss and Brier score;
- ECE;
- the calibration line, `logit P(churn) = a + b * logit(p)`:
  - the intercept `a` is fitted with the slope fixed at 1 (calibration-in-the-large; ideal 0);
  - the slope `b` is fitted jointly with an intercept (ideal 1; below 1 means the scores are
    too extreme).

`--compare no-calibration` runs the same procedure with calibration turned off, on the same
folds, so the effect of the calibration step is a paired difference rather than a comparison
of two separate runs.

### Threshold, evaluated out of sample

The threshold rule (the highest threshold within one offer's cost of the best simulated net
benefit) runs on the inner validation rows. On the outer fold the record keeps:
- the chosen threshold;
- precision, recall, F1 and the confusion matrix at it;
- its simulated net benefit;
- its regret: the best net benefit on the outer fold's own 0.01 grid minus what the chosen
  threshold achieved.

That best threshold is computed only to measure the regret; nothing selects on it. It is fitted
to the fold itself, so it is an optimistic benchmark, and the rule gives up as much as one
offer's cost on purpose (it takes the highest threshold in that band). Read the regret as an
upper bound on what choosing without the fold cost, not as the cost. All money is simulated
under the configured assumptions.

## Intervals

There is no unbiased estimator of the variance of a cross-validation estimate (Bengio and
Grandvalet, 2004). The plain variance of the 50 fold scores understates it, because the
training sets overlap. The harness therefore uses the corrected resampled t of Nadeau and
Bengio (2003), as Bouckaert and Frank (2004) apply it to repeated k-fold:

```
mean ± t(0.975, J - 1) * sqrt((1 / J + n_eval / n_fit) * s²)
```

- `J` = 50 folds;
- `s²` = the variance of the fold values;
- `n_eval / n_fit` ≈ 1/4 for 5 folds.

The correction is a heuristic for the dependence between folds, not an exact result, so the
intervals are approximate. They are symmetric, so a bound can pass a metric's natural limit;
a regret interval can reach below zero, for example.

## Paired comparisons

`paired_comparison(a, b)` takes two results and refuses unless both were scored on the same
fold plan (by digest) with the folds in the same order. Each metric's difference is computed
fold by fold and summarised with the same corrected interval. Most of the fold-to-fold noise
cancels, because both procedures were fitted on the same rows and scored on the same rows.

To add a candidate for a later milestone, either:
- put a configuration variant in `ALTERNATIVES`; or
- write a procedure with `name`, `business`, `describe()` and `fit(frame, y) -> Fitted`.

The pool frame keeps every column of the clean data except the target, so a procedure can
choose its own features.

Decide before the run what difference would justify a change. An interval read after the
fact, across many metrics, invites choosing the one that looks good.

## Reproducibility

On one machine with the recorded library versions, the same seed and configuration give
byte-identical JSON (canonical, sorted keys, no timestamps); another machine or BLAS build
may differ in the last digits. The record holds:
- the dataset hash, the split digest and the pool's size;
- the fold plan, in full and fingerprinted;
- every procedure's full configuration;
- every fold's metrics and the choices made inside it (selected model, parameters,
  calibration);
- the Python, numpy, pandas, scikit-learn and scipy versions.

One setting differs from `make train`, and it changes no fitted model. The random forest is
scored on one thread (`classifier__n_jobs: [1]` in the harness's copy of its grid). With
several threads, scikit-learn adds the trees' probabilities in whatever order the threads
finish. Two `predict_proba` calls on one fitted forest then differ in the last bit, and a run
would not repeat byte for byte. The trees are identical for any `n_jobs`.

## Limitations

- **Not an independent estimate.** The pool developed the shipped model, and the procedure's
  grids, rules and features were designed while looking at it. Resampling cannot remove that
  optimism.
- **Slightly pessimistic.** Each fold's procedure fits its model on about 60% of the pool
  (3,380 rows) and decides calibration and threshold on about 20% (1,127). The shipped model
  used its partitions: 4,225 and 1,409 rows.
- **Approximate intervals** (see above).
- **No time dimension.** The data is one snapshot. Nothing here measures drift, and a temporal
  holdout would need new data.
- **One dataset and one fold plan.** `--seed` draws another plan and moves the estimates;
  a run with a second seed shows by how much.
