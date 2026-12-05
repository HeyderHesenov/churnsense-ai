"""The repeated cross-validation harness (M-ML1).

What these pin down: the pool is train + validation and never the held-out rows; no outer
fold is seen by the procedure that scores it, nor by its selection, calibration or
threshold; the same seed gives the same bytes; the metrics, the intervals and the paired
differences are the documented formulas.

Synthetic data only: nothing here reads the real dataset, and no test asserts a
performance number - the fixture's statistics are invented.
"""

from __future__ import annotations

import ast
import json
import math
import stat
from dataclasses import dataclass, field, replace
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from scipy import stats
from scipy.special import expit
from sklearn.metrics import average_precision_score, brier_score_loss, log_loss, roc_auc_score

from churnsense.config import Business, Config
from churnsense.data import schema
from churnsense.data.loader import clean_frame as clean_raw
from churnsense.data.loader import features_and_target
from churnsense.data.split import make_splits
from churnsense.evaluation import crossval as cv
from churnsense.evaluation.threshold import sweep_thresholds
from churnsense.exceptions import DataError
from churnsense.models.train import META_FILENAME, train_all
from tests.test_documentation import policy_violations

MODULE = Path(cv.__file__)


def _fast(cfg: Config) -> Config:
    """The real procedure with one-point grids and three folds, so a run takes seconds."""
    grids = {
        "logistic_regression": {"classifier__C": [0.1, 1.0]},
        "random_forest": {"classifier__n_estimators": [20], "classifier__max_depth": [4]},
        "hist_gradient_boosting": {"classifier__max_iter": [20], "classifier__max_leaf_nodes": [7]},
    }
    return replace(cfg, training=replace(cfg.training, cv_folds=3, n_jobs=1, grids=grids))


@pytest.fixture(scope="module")
def fast_cfg(cfg: Config) -> Config:
    return _fast(cfg)


@pytest.fixture(scope="module")
def parts(clean_frame, cfg: Config):
    return make_splits(*features_and_target(clean_frame, cfg), cfg, log=False)


@pytest.fixture(scope="module")
def pool(clean_frame, parts) -> tuple[pd.DataFrame, pd.Series]:
    return cv.development_frame(clean_frame, parts)


@pytest.fixture(scope="module")
def plan(pool) -> cv.FoldPlan:
    return cv.FoldPlan.build(pool[1], seed=7, n_splits=3, n_repeats=2)


@pytest.fixture(scope="module")
def production(pool, plan, fast_cfg) -> cv.CVResult:
    return cv.cross_validate(cv.TrainingProcedure("production", fast_cfg), *pool, plan)


# --- the pool: train + validation, never the held-out partition -----------------------


def test_the_pool_is_train_plus_validation_and_none_of_the_held_out_rows(pool, parts):
    frame, y = pool
    expected = parts.X_train.index.append(parts.X_val.index).sort_values()
    assert frame.index.equals(expected) and y.index.equals(expected)
    assert frame.index.intersection(parts.X_test.index).empty
    assert schema.TARGET not in frame.columns


class _OnlyDevelopment:
    """The two development partitions; asking for anything else fails the test."""

    def __init__(self, parts) -> None:
        self._parts = parts

    def __getattr__(self, name: str):
        if name in {"X_train", "y_train", "X_val", "y_val"}:
            return getattr(self._parts, name)
        raise AssertionError(f"the harness asked the split for {name!r}")


def test_the_pool_is_built_without_asking_for_the_held_out_partition(clean_frame, parts, pool):
    frame, y = cv.development_frame(clean_frame, _OnlyDevelopment(parts))
    assert frame.equals(pool[0]) and y.equals(pool[1])


def test_a_target_that_disagrees_with_the_partitions_is_refused(clean_frame, parts):
    tampered = clean_frame.copy()
    first = parts.y_train.index[0]
    tampered.loc[first, schema.TARGET] = 1 - tampered.loc[first, schema.TARGET]
    with pytest.raises(DataError, match="disagrees"):
        cv.development_frame(tampered, parts)


def test_the_harness_never_names_the_held_out_partition():
    tree = ast.parse(MODULE.read_text(encoding="utf-8"))
    names = {n.attr for n in ast.walk(tree) if isinstance(n, ast.Attribute)}
    names |= {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}
    strings = [
        n.value for n in ast.walk(tree) if isinstance(n, ast.Constant) and isinstance(n.value, str)
    ]
    assert not {"X_test", "y_test"} & names
    assert not [s for s in strings if "X_test" in s or "y_test" in s]


# --- the fold plan ------------------------------------------------------------------


def test_every_row_is_scored_once_per_repeat_by_stratified_folds(plan, pool):
    y = pool[1].to_numpy()
    for repeat in range(plan.n_repeats):
        folds = [plan.held_out(repeat, k) for k in range(plan.n_splits)]
        assert sorted(np.concatenate(folds).tolist()) == list(range(len(y)))
        churners = [int(y[f].sum()) for f in folds]
        assert max(churners) - min(churners) <= 1


def test_the_plan_is_a_function_of_its_seed(pool):
    y = pool[1]
    a, b = (cv.FoldPlan.build(y, seed=7, n_splits=3, n_repeats=2) for _ in range(2))
    other = cv.FoldPlan.build(y, seed=8, n_splits=3, n_repeats=2)
    assert a.digest() == b.digest() and np.array_equal(a.assignments, b.assignments)
    assert other.digest() != a.digest()
    assert not np.array_equal(a.assignments[0], a.assignments[1]), "repeats reshuffle"
    assert a.record()["assignments"][1] == "".join(map(str, a.assignments[1]))


def test_the_digest_names_the_rows_not_only_their_folds(pool):
    y = pool[1]
    shifted = pd.Series(y.to_numpy(), index=y.index + 1)
    assert cv.FoldPlan.build(shifted, seed=7).digest() != cv.FoldPlan.build(y, seed=7).digest()


def test_a_plan_needs_one_sorted_unique_index(pool):
    y = pool[1]
    with pytest.raises(ValueError, match="sorted"):
        cv.FoldPlan.build(y.iloc[::-1], seed=7)
    with pytest.raises(ValueError, match="unique"):
        cv.FoldPlan.build(pd.concat([y, y.iloc[:1]]).sort_index(), seed=7)


# --- isolation of the outer fold ----------------------------------------------------


@dataclass
class _Spy:
    """A label-blind procedure that records which rows it was fitted on and scored."""

    business: Business
    name: str = "spy"
    fitted_on: list[pd.Index] = field(default_factory=list)
    scored: list[pd.Index] = field(default_factory=list)

    def describe(self) -> dict:
        return {"name": self.name}

    def fit(self, frame: pd.DataFrame, y: pd.Series) -> cv.Fitted:  # noqa: ARG002 - label-blind
        self.fitted_on.append(frame.index)
        centre = float(frame["tenure"].mean())

        def predict(rows: pd.DataFrame) -> np.ndarray:
            self.scored.append(rows.index)
            return expit((centre - rows["tenure"].to_numpy(dtype=float)) / 20.0)

        return cv.Fitted(predict=predict, threshold=0.5)


def test_no_fold_is_scored_by_a_procedure_fitted_on_it(pool, plan, cfg):
    frame, y = pool
    spy = _Spy(cfg.business)
    cv.cross_validate(spy, frame, y, plan)
    assert len(spy.fitted_on) == len(spy.scored) == plan.n_repeats * plan.n_splits
    for i, (fitted_on, scored) in enumerate(zip(spy.fitted_on, spy.scored, strict=True)):
        repeat, fold = divmod(i, plan.n_splits)
        assert scored.equals(frame.index[plan.held_out(repeat, fold)])
        assert fitted_on.intersection(scored).empty
        assert fitted_on.union(scored).equals(frame.index)


def test_selection_calibration_and_threshold_see_only_the_outer_training_rows(
    pool, fast_cfg, monkeypatch
):
    frame, y = pool
    seen = []

    def recording(X_train, y_train, X_validation, y_validation, cfg):
        outcome = train_all(X_train, y_train, X_validation, y_validation, cfg)
        seen.append((X_train.index, X_validation.index, outcome.operating_point.threshold))
        return outcome

    monkeypatch.setattr(cv, "train_all", recording)
    plan = cv.FoldPlan.build(y, seed=3, n_splits=3, n_repeats=1)
    result = cv.cross_validate(cv.TrainingProcedure("production", fast_cfg), frame, y, plan)

    assert len(seen) == plan.n_splits
    for fold, (inner, inner_validation, threshold) in enumerate(seen):
        held = frame.index[plan.held_out(0, fold)]
        assert inner.intersection(held).empty and inner_validation.intersection(held).empty
        assert inner.intersection(inner_validation).empty
        assert inner.union(inner_validation).union(held).equals(frame.index)
        share = len(inner_validation) / (len(inner) + len(inner_validation))
        assert share == pytest.approx(0.25, abs=0.01)  # validation : train = 20 : 60
        # The threshold the outer fold is scored at is the one chosen without it.
        assert result.folds[fold].metrics["threshold"] == threshold


def test_the_procedure_scores_with_the_columns_its_configuration_names(fast_cfg):
    procedure = cv.TrainingProcedure("production", fast_cfg)
    without = cv.TrainingProcedure(
        "without",
        replace(fast_cfg, features=replace(fast_cfg.features, include_total_charges=False)),
    )
    assert "TotalCharges" in procedure.columns and "TotalCharges" not in without.columns
    assert "gender" not in procedure.columns and "customerID" not in procedure.columns


def test_the_procedure_changes_only_the_forests_thread_count(fast_cfg):
    given, used = fast_cfg.training, cv.TrainingProcedure("p", fast_cfg).training_config.training
    assert used.grids[cv.FOREST] == {**given.grids[cv.FOREST], "classifier__n_jobs": [1]}
    assert {k: v for k, v in used.grids.items() if k != cv.FOREST} == {
        k: v for k, v in given.grids.items() if k != cv.FOREST
    }
    assert replace(used, grids=given.grids) == given


def test_the_no_calibration_alternative_turns_calibration_off_and_nothing_else(fast_cfg):
    alternative = cv.ALTERNATIVES["no-calibration"](fast_cfg)
    assert fast_cfg.training.calibration_enabled and not alternative.training.calibration_enabled
    assert replace(alternative, training=fast_cfg.training) == fast_cfg
    calibration = dict(alternative.training.calibration)
    assert calibration.pop("enabled") is False
    assert calibration == {k: v for k, v in fast_cfg.training.calibration.items() if k != "enabled"}


# --- determinism ----------------------------------------------------------------------


def test_the_same_seed_and_configuration_give_identical_bytes(pool, plan, fast_cfg, production):
    again = cv.cross_validate(cv.TrainingProcedure("production", fast_cfg), *pool, plan)
    assert cv.dumps(again.record()) == cv.dumps(production.record())


def test_a_result_records_every_fold_in_plan_order(production, plan):
    assert [(f.repeat, f.fold) for f in production.folds] == [
        (r, k) for r in range(plan.n_repeats) for k in range(plan.n_splits)
    ]
    assert all(f.n_fit + f.n_eval == len(plan.index) for f in production.folds)
    assert production.record()["plan_digest"] == plan.digest()

    ratio = np.mean([f.n_eval for f in production.folds]) / np.mean(
        [f.n_fit for f in production.folds]
    )
    assert production.test_train_ratio == pytest.approx(ratio)
    assert production.test_train_ratio == pytest.approx(1 / (plan.n_splits - 1), rel=0.02)
    assert production.summary()["test_train_ratio"] == production.test_train_ratio


def test_the_bytes_repeat_with_parallel_workers_as_make_runs_it(pool, fast_cfg):
    """``make cv-evaluate`` runs the grid search and calibration with ``n_jobs: -1``."""
    parallel = replace(fast_cfg, training=replace(fast_cfg.training, n_jobs=-1))
    plan = cv.FoldPlan.build(pool[1], seed=5, n_splits=3, n_repeats=1)
    runs = [
        cv.dumps(cv.cross_validate(cv.TrainingProcedure("p", parallel), *pool, plan).record())
        for _ in range(2)
    ]
    assert runs[0] == runs[1]


# --- metrics of one fold --------------------------------------------------------------


@pytest.fixture(scope="module")
def scored() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    rng = np.random.default_rng(0)
    p = rng.uniform(0.01, 0.99, 600)
    return rng.binomial(1, p), p, rng.uniform(20.0, 110.0, 600)


def test_fold_metrics_agree_with_scikit_learn(scored, cfg):
    y, p, charges = scored
    m = cv.fold_metrics(y, p, 0.4, cfg.business, charges)
    assert m["pr_auc"] == pytest.approx(average_precision_score(y, p))
    assert m["roc_auc"] == pytest.approx(roc_auc_score(y, p))
    assert m["log_loss"] == pytest.approx(log_loss(y, p))
    assert m["brier"] == pytest.approx(brier_score_loss(y, p))
    flagged = p >= 0.4
    tp, fp = int((flagged & (y == 1)).sum()), int((flagged & (y == 0)).sum())
    fn = int((~flagged & (y == 1)).sum())
    assert (m["tp"], m["fp"], m["fn"], m["tn"]) == (tp, fp, fn, len(y) - tp - fp - fn)
    assert m["precision"] == pytest.approx(tp / (tp + fp))
    assert m["recall"] == pytest.approx(tp / (tp + fn))
    assert m["threshold"] == 0.4


def test_without_charges_there_is_no_simulated_money(scored, cfg):
    y, p, _ = scored
    m = cv.fold_metrics(y, p, 0.4, cfg.business)
    assert not {"net_benefit", "threshold_regret", "oracle_threshold"} & set(m)


def test_when_every_score_ties_the_top_decile_is_the_base_rate():
    y = np.array([1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0])
    out = cv.top_decile(y, np.full(len(y), 0.3))
    assert out["top_decile_precision"] == pytest.approx(y.mean())
    assert out["top_decile_lift"] == pytest.approx(1.0)


def test_the_top_decile_shares_tied_places_out_evenly():
    # 20 rows, so 2 places: one clear top churner, then 4 rows tied for the last place,
    # 1 of them a churner. Expected precision (1 + 1 * 1/4) / 2; base rate 2/20.
    p = np.array([0.9] + [0.5] * 4 + [0.1] * 15)
    y = np.array([1] + [1, 0, 0, 0] + [0] * 15)
    out = cv.top_decile(y, p)
    assert out["top_decile_precision"] == pytest.approx(0.625)
    assert out["top_decile_lift"] == pytest.approx(0.625 / 0.1)
    order = np.random.default_rng(1).permutation(len(p))
    assert cv.top_decile(y[order], p[order]) == out


def test_the_calibration_line_of_a_calibrated_score_is_the_identity():
    rng = np.random.default_rng(1)
    p = rng.uniform(0.02, 0.98, 200_000)
    line = cv.calibration_line(rng.binomial(1, p), p)
    assert line["calibration_slope"] == pytest.approx(1.0, abs=0.02)
    assert line["calibration_intercept"] == pytest.approx(0.0, abs=0.02)


def test_the_calibration_line_measures_a_known_distortion():
    rng = np.random.default_rng(2)
    z = rng.normal(-1.0, 1.5, 200_000)
    y = rng.binomial(1, expit(z))
    too_extreme = cv.calibration_line(y, expit(2.0 * z))
    too_low = cv.calibration_line(y, expit(z - 0.5))
    assert too_extreme["calibration_slope"] == pytest.approx(0.5, abs=0.02)
    assert too_low["calibration_intercept"] == pytest.approx(0.5, abs=0.02)
    assert too_low["calibration_slope"] == pytest.approx(1.0, abs=0.02)
    # The intercept is calibration-in-the-large: with the slope held at 1 it moves the mean
    # prediction onto the observed rate, also where the slope is far from 1.
    shifted = expit(too_extreme["calibration_intercept"] + 2.0 * z)
    assert shifted.mean() == pytest.approx(y.mean(), abs=1e-9)


def test_threshold_regret_is_measured_against_the_folds_own_best(scored, cfg):
    y, p, charges = scored
    out = cv.threshold_outcome(y, p, charges, 0.3, cfg.business)
    best = sweep_thresholds(y, p, charges, cfg.business)["net_benefit"].max()
    assert out["threshold_regret"] == pytest.approx(best - out["net_benefit"])
    assert out["threshold_regret"] >= 0
    at_best = cv.threshold_outcome(y, p, charges, out["oracle_threshold"], cfg.business)
    assert at_best["threshold_regret"] == pytest.approx(0.0)


# --- intervals --------------------------------------------------------------------------


def test_the_corrected_interval_is_the_nadeau_bengio_formula():
    v = np.array([0.60, 0.62, 0.65, 0.61, 0.66, 0.63])
    iv = cv.corrected_interval(v, test_train_ratio=0.25)
    half = stats.t.ppf(0.975, 5) * math.sqrt((1 / 6 + 0.25) * v.var(ddof=1))
    assert (iv.mean, iv.low, iv.high, iv.folds) == pytest.approx(
        (v.mean(), v.mean() - half, v.mean() + half, 6)
    )
    assert iv.sd == pytest.approx(v.std(ddof=1))


def test_without_overlapping_training_rows_it_is_the_ordinary_t_interval():
    v = np.array([0.60, 0.62, 0.65, 0.61, 0.66, 0.63])
    iv = cv.corrected_interval(v, test_train_ratio=0.0)
    low, high = stats.t.interval(0.95, len(v) - 1, loc=v.mean(), scale=stats.sem(v))
    assert (iv.low, iv.high) == pytest.approx((low, high))
    corrected = cv.corrected_interval(v, test_train_ratio=0.25)
    assert corrected.high - corrected.low > iv.high - iv.low


def test_constant_values_have_a_zero_width_interval():
    iv = cv.corrected_interval([0.5] * 10, test_train_ratio=0.25)
    assert iv.low == iv.high == iv.mean == 0.5


@pytest.mark.parametrize("values", [[0.5], [0.5, math.nan], [[0.5, 0.6], [0.7, 0.8]], []])
def test_an_interval_needs_two_finite_per_fold_values(values):
    with pytest.raises(ValueError, match="two finite"):
        cv.corrected_interval(values, test_train_ratio=0.25)


# --- paired comparison ------------------------------------------------------------------


def _fake(plan: cv.FoldPlan, name: str, pr_auc: np.ndarray) -> cv.CVResult:
    folds = tuple(
        cv.FoldOutcome(
            repeat=r,
            fold=k,
            n_fit=300,
            n_eval=100,
            metrics={"pr_auc": float(pr_auc[r * plan.n_splits + k])},
            info={},
        )
        for r in range(plan.n_repeats)
        for k in range(plan.n_splits)
    )
    return cv.CVResult({"name": name}, plan, folds)


def test_a_paired_comparison_is_the_interval_of_fold_by_fold_differences(plan):
    rng = np.random.default_rng(3)
    a_values = rng.uniform(0.6, 0.7, 6)
    b_values = a_values - rng.uniform(0.0, 0.02, 6)
    comparison = cv.paired_comparison(_fake(plan, "a", a_values), _fake(plan, "b", b_values))
    expected = cv.corrected_interval(a_values - b_values, test_train_ratio=100 / 300)
    assert comparison["differences"]["pr_auc"] == expected.record() | {
        "a_higher_folds": 6,
        "equal_folds": 0,
    }
    assert (comparison["a"], comparison["b"], comparison["plan_digest"]) == (
        "a",
        "b",
        plan.digest(),
    )


def test_a_result_compared_with_itself_differs_by_exactly_zero(production):
    comparison = cv.paired_comparison(production, production)
    for metric, d in comparison["differences"].items():
        assert d["mean"] == d["low"] == d["high"] == 0.0, metric
        assert d["equal_folds"] == d["folds"]


def test_results_on_other_folds_are_never_compared(pool, plan):
    other = cv.FoldPlan.build(pool[1], seed=8, n_splits=3, n_repeats=2)
    values = np.linspace(0.6, 0.7, 6)
    with pytest.raises(ValueError, match="same fold plan"):
        cv.paired_comparison(_fake(plan, "a", values), _fake(other, "b", values))
    shuffled = _fake(plan, "b", values)
    shuffled = replace(shuffled, folds=shuffled.folds[::-1])
    with pytest.raises(ValueError, match="same order"):
        cv.paired_comparison(_fake(plan, "a", values), shuffled)


# --- the recorded baseline --------------------------------------------------------------


def test_a_forest_baseline_is_scored_on_one_thread(parts, fast_cfg, monkeypatch):
    seen = {}

    def recording(estimator, *args, **kwargs):
        seen["n_jobs"] = estimator.get_params()["classifier__n_jobs"]
        return np.array([0.5, 0.5, 0.5])

    monkeypatch.setattr(cv, "cross_val_score", recording)
    meta = {
        "model_key": cv.FOREST,
        "best_params": {"classifier__max_depth": 4},
        "cv_score": 0.5,
        "cv_std": 0.0,
        "feature_columns": list(parts.X_train.columns),
    }
    cv.reproduce_selection_score(parts.X_train, parts.y_train, fast_cfg, meta)
    assert seen["n_jobs"] == 1


def test_the_baseline_reproduces_the_score_train_all_selected_with(parts, fast_cfg):
    outcome = train_all(parts.X_train, parts.y_train, parts.X_val, parts.y_val, fast_cfg)
    lr = next(r for r in outcome.results if r.key == "logistic_regression")
    meta = {
        "model_key": lr.key,
        "best_params": lr.best_params,
        "cv_score": lr.cv_score,
        "cv_std": lr.cv_std,
        "feature_columns": list(parts.X_train.columns),
    }
    out = cv.reproduce_selection_score(parts.X_train, parts.y_train, fast_cfg, meta)
    assert out["mean"] == pytest.approx(lr.cv_score, abs=1e-12)
    assert out["std"] == pytest.approx(lr.cv_std, abs=1e-12)
    assert out["within_tolerance"] and len(out["fold_scores"]) == fast_cfg.training.cv_folds
    reordered = meta | {"feature_columns": meta["feature_columns"][::-1]}
    with pytest.raises(DataError, match="feature columns"):
        cv.reproduce_selection_score(parts.X_train, parts.y_train, fast_cfg, reordered)


# --- the record and the reports ---------------------------------------------------------


def _stub_baseline() -> dict:
    return {
        "model_key": "logistic_regression",
        "best_params": {"classifier__C": 1.0},
        "scoring": "average_precision",
        "mean": 0.5,
        "recorded_mean": 0.5,
        "abs_difference": 0.0,
        "tolerance": cv.BASELINE_TOLERANCE,
    }


@pytest.fixture(scope="module")
def record(production, pool, plan) -> dict:
    meta = {"split_digest": "ab" * 32, "model_sha256": "cd" * 32}
    return cv.build_record(
        dataset_sha256="ef" * 32,
        meta=meta,
        target=pool[1],
        plan=plan,
        baseline=_stub_baseline(),
        results=[production, production],
    )


def test_the_record_holds_what_a_rerun_needs(record, plan, pool):
    assert record["data"]["partitions"] == ["train", "validation"]
    assert record["data"]["pool_rows"] == len(pool[1])
    assert record["plan"]["digest"] == plan.digest()
    assert record["plan"]["assignments"] == plan.record()["assignments"]
    assert set(record["runtime"]) == {"python", "numpy", "pandas", "scikit-learn", "scipy"}
    assert record["results"][0]["procedure"]["training"]["grids"]
    assert len(record["comparisons"]) == 1


def test_the_record_is_canonical_json(record):
    text = cv.dumps(record)
    assert json.loads(text) == json.loads(cv.dumps(json.loads(text)))
    assert cv.dumps(json.loads(text)) == text
    with pytest.raises(ValueError):
        cv.dumps({"x": math.nan})


def test_the_report_says_what_it_is_and_breaks_no_disclosure_rule(record):
    text = cv.render_markdown(record)
    assert "not independent holdout results" in text
    assert "## Paired comparison: production minus production" in text
    assert policy_violations(text) == []


def test_a_report_is_written_whole_and_readable(tmp_path):
    target = tmp_path / "out" / "report.md"
    cv._write_report(target, "first")
    cv._write_report(target, "second")
    assert target.read_text() == "second"
    assert stat.S_IMODE(target.stat().st_mode) == 0o644
    assert [p.name for p in target.parent.iterdir()] == ["report.md"]


# --- the command line, end to end on the synthetic fixture -----------------------------


def test_the_command_line_writes_both_reports_and_no_artifact(
    raw_frame, fast_cfg, tmp_path, monkeypatch
):
    artifacts, reports = tmp_path / "artifacts", tmp_path / "reports"
    artifacts.mkdir()
    cfg = replace(fast_cfg, paths=replace(fast_cfg.paths, artifacts_dir=artifacts))
    clean, cleaning = clean_raw(raw_frame)
    cleaning = replace(cleaning, source_sha256="ab" * 32)
    X, y = features_and_target(clean, cfg)
    splits = make_splits(X, y, cfg, log=False)
    outcome = train_all(splits.X_train, splits.y_train, splits.X_val, splits.y_val, cfg)
    lr = next(r for r in outcome.results if r.key == "logistic_regression")
    meta = {
        "model_key": lr.key,
        "best_params": lr.best_params,
        "cv_score": lr.cv_score,
        "cv_std": lr.cv_std,
        "feature_columns": list(X.columns),
        "data_sha256": cleaning.source_sha256,
        "split_digest": splits.digest(),
        "model_sha256": "cd" * 32,
    }
    (artifacts / META_FILENAME).write_text(json.dumps(meta))
    monkeypatch.setattr(cv, "load_config", lambda: cfg)
    monkeypatch.setattr(cv, "load_clean", lambda _cfg: (clean, cleaning))

    argv = ["--repeats", "1", "--folds", "3", "--compare", "no-calibration"]
    assert cv.main([*argv, "--output-dir", str(reports)]) == 0

    assert sorted(p.name for p in artifacts.iterdir()) == [META_FILENAME]
    assert sorted(p.name for p in reports.iterdir()) == [cv.REPORT_JSON, cv.REPORT_MD]
    written = json.loads((reports / cv.REPORT_JSON).read_text())
    assert written["baseline"]["within_tolerance"]
    assert written["data"]["pool_rows"] == len(splits.y_train) + len(splits.y_val)
    assert [r["procedure"]["name"] for r in written["results"]] == ["production", "no-calibration"]
    assert not any(f["info"]["calibration_applied"] for f in written["results"][1]["folds"])
    assert written["comparisons"][0]["plan_digest"] == written["plan"]["digest"]


def test_the_command_line_refuses_a_dataset_the_artifact_was_not_trained_on(
    raw_frame, fast_cfg, tmp_path, monkeypatch
):
    artifacts = tmp_path / "artifacts"
    artifacts.mkdir()
    cfg = replace(fast_cfg, paths=replace(fast_cfg.paths, artifacts_dir=artifacts))
    clean, cleaning = clean_raw(raw_frame)
    meta = {"data_sha256": "00" * 32, "split_digest": "11" * 32}
    (artifacts / META_FILENAME).write_text(json.dumps(meta))
    monkeypatch.setattr(cv, "load_config", lambda: cfg)
    monkeypatch.setattr(
        cv, "load_clean", lambda _cfg: (clean, replace(cleaning, source_sha256="ab" * 32))
    )
    with pytest.raises(DataError, match="dataset differs"):
        cv.main(["--output-dir", str(tmp_path / "reports")])
    assert not (tmp_path / "reports").exists()
