"""Repeated cross-validation of the whole training procedure, on train + validation only.

The held-out partition is closed to new evaluation (its one release, kept by
``churnsense.evaluation.release``, is published and final), so evidence about a changed model
has to come from the rows the model was developed on. This module produces that evidence without weakening what it means:

* **The pool is train + validation and nothing else.** ``development_frame`` names those two
  partitions only; the rows the split keeps back are never selected, scored or summarised.
* **The whole procedure is what is evaluated.** ``TrainingProcedure`` runs ``make train``'s
  ``train_all`` - preprocessing, grid search, the one-standard-error selection, the calibration
  decision and the threshold - on each outer training fold, split into an inner train and
  validation share in the same proportion as the real split. The outer fold it is scored on
  is never passed to it, so no selection can see it.
* **Folds are a recorded plan.** ``FoldPlan`` is repeated stratified k-fold over the pool in
  index order, fingerprinted, and two results are compared only on the same plan, fold by fold.
* **Intervals say what they are.** Repeated cross-validation has no unbiased variance
  estimator (Bengio and Grandvalet, 2004); the intervals use the corrected resampled t of
  Nadeau and Bengio (2003), which inflates the fold variance for overlapping training sets.
  They are approximate intervals for the procedure run on 80% of the pool (its model fitted
  on about 60%, its calibration and threshold decided on about 20%), not the interval of an
  independent holdout.

Nothing here writes an artifact, and ``main`` writes only its own two reports.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import math
import os
import platform
import tempfile
from collections import Counter
from collections.abc import Callable, Mapping, Sequence
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path
from typing import Any, Protocol

import numpy as np
import pandas as pd
import scipy
import sklearn
from scipy import stats
from scipy.special import expit, logit
from sklearn.metrics import log_loss
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score, train_test_split

from churnsense.config import Business, Config, load_config
from churnsense.data import schema
from churnsense.data.loader import features_and_target, load_clean
from churnsense.data.split import check_provenance, make_splits
from churnsense.evaluation.metrics import evaluate, expected_calibration_error
from churnsense.evaluation.threshold import sweep_thresholds
from churnsense.exceptions import DataError
from churnsense.logging_setup import configure_logging
from churnsense.models.registry import build_candidate
from churnsense.models.train import META_FILENAME, _folds, train_all

logger = logging.getLogger(__name__)

FORMAT = 1
DEFAULT_SPLITS = 5
DEFAULT_REPEATS = 10
CONFIDENCE = 0.95
#: The audit's acceptance band for reproducing the recorded selection score.
BASELINE_TOLERANCE = 0.001
REPORT_JSON = "cv_evaluation.json"
REPORT_MD = "cv_evaluation.md"
#: The candidate whose scores are summed across threads (see ``TrainingProcedure``).
FOREST = "random_forest"

#: Per-fold metrics summarised with an interval, in report order.
SUMMARY_METRICS: tuple[str, ...] = (
    "pr_auc",
    "roc_auc",
    "log_loss",
    "brier",
    "ece",
    "calibration_intercept",
    "calibration_slope",
    "precision",
    "recall",
    "f1",
    "top_decile_precision",
    "top_decile_lift",
    "threshold",
    "net_benefit",
    "threshold_regret",
)
_COUNTS: tuple[str, ...] = ("tn", "fp", "fn", "tp")


# --- the development pool -------------------------------------------------------------


class _DevelopmentPartitions(Protocol):
    X_train: pd.DataFrame
    y_train: pd.Series
    X_val: pd.DataFrame
    y_val: pd.Series


def development_frame(
    clean: pd.DataFrame, splits: _DevelopmentPartitions
) -> tuple[pd.DataFrame, pd.Series]:
    """The training and validation rows of ``clean``, in index order, and their target.

    Only the two development partitions are named. Every column of the clean frame is kept
    except the target, so a procedure can choose its own feature set from it.
    """
    index = splits.X_train.index.append(splits.X_val.index).sort_values()
    if index.has_duplicates:
        raise DataError("a row is in both the training and the validation partition")
    target = clean.loc[index, schema.TARGET]
    recorded = pd.concat([splits.y_train, splits.y_val]).sort_index()
    if not target.equals(recorded):
        raise DataError("the clean frame's target disagrees with the partitions' target")
    return clean.loc[index].drop(columns=[schema.TARGET]), target


# --- the fold plan --------------------------------------------------------------------


def _index_digest(index: pd.Index) -> str:
    return hashlib.sha256(
        pd.util.hash_pandas_object(index, index=False).to_numpy().tobytes()
    ).hexdigest()


@dataclass(frozen=True, eq=False)  # arrays have no truth value: compare plans by digest()
class FoldPlan:
    """Which outer fold every row is scored in, for each repeat."""

    seed: int
    n_splits: int
    n_repeats: int
    index: pd.Index
    #: ``(n_repeats, n_rows)``: the fold that scores each row, in ``index`` order.
    assignments: np.ndarray

    @classmethod
    def build(
        cls,
        y: pd.Series,
        *,
        seed: int,
        n_splits: int = DEFAULT_SPLITS,
        n_repeats: int = DEFAULT_REPEATS,
    ) -> FoldPlan:
        if not (y.index.is_unique and y.index.is_monotonic_increasing):
            raise ValueError("the pool's index must be unique and sorted, so folds are canonical")
        if not 2 <= n_splits <= 10 or n_repeats < 1:
            raise ValueError("need 2 to 10 folds and at least one repeat")
        splitter = RepeatedStratifiedKFold(
            n_splits=n_splits, n_repeats=n_repeats, random_state=seed
        )
        assignments = np.full((n_repeats, len(y)), -1, dtype=np.int8)
        for i, (_, held) in enumerate(splitter.split(np.zeros(len(y)), y.to_numpy())):
            assignments[i // n_splits, held] = i % n_splits
        if (assignments < 0).any():  # pragma: no cover - sklearn scores every row once
            raise RuntimeError("a row was not assigned to a fold")
        assignments.setflags(write=False)
        return cls(seed, n_splits, n_repeats, y.index, assignments)

    def held_out(self, repeat: int, fold: int) -> np.ndarray:
        """Positions of the rows fold ``fold`` of repeat ``repeat`` scores."""
        return np.flatnonzero(self.assignments[repeat] == fold)

    def digest(self) -> str:
        sha = hashlib.sha256()
        sha.update(json.dumps([FORMAT, self.seed, self.n_splits, self.n_repeats]).encode())
        sha.update(_index_digest(self.index).encode())
        sha.update(self.assignments.tobytes())
        return sha.hexdigest()

    def record(self) -> dict[str, Any]:
        return {
            "seed": self.seed,
            "n_splits": self.n_splits,
            "n_repeats": self.n_repeats,
            "rows": len(self.index),
            "index_sha256": _index_digest(self.index),
            "digest": self.digest(),
            #: One string per repeat: row i of the pool, in index order, is scored by fold int(s[i]).
            "assignments": ["".join(map(str, row)) for row in self.assignments],
        }


# --- procedures -----------------------------------------------------------------------


@dataclass(frozen=True)
class Fitted:
    """A procedure's result on one outer training fold: a scorer and its operating point."""

    predict: Callable[[pd.DataFrame], np.ndarray]
    threshold: float
    info: Mapping[str, Any] = field(default_factory=dict)


class Procedure(Protocol):
    name: str
    business: Business

    def describe(self) -> dict[str, Any]: ...

    def fit(self, frame: pd.DataFrame, y: pd.Series) -> Fitted: ...


def _plain(value: Any) -> Any:
    """JSON-safe copy: numpy scalars to Python, tuples to lists."""
    if isinstance(value, Mapping):
        return {str(k): _plain(v) for k, v in value.items()}
    if isinstance(value, list | tuple):
        return [_plain(v) for v in value]
    if isinstance(value, np.generic):
        return value.item()
    return value


@dataclass(frozen=True)
class TrainingProcedure:
    """``make train``'s procedure (``train_all``), run on the rows it is given.

    The rows are split, stratified, into an inner training and validation share in the
    proportion of the configured split (validation : train = 20 : 60), and ``train_all`` does
    the rest exactly as it does for the shipped model: grid search and selection by
    cross-validation on the inner training rows, the calibration decision and the
    threshold on the inner validation rows.

    One setting differs, and it changes no fitted model: the random forest is scored on one
    thread. Its ``predict_proba`` adds the trees' probabilities up on several threads in
    whatever order they finish, so two calls on one fitted forest differ in the last bit,
    and a run would not repeat byte for byte. The trees are the same for any ``n_jobs``.
    """

    name: str
    cfg: Config

    @property
    def training_config(self) -> Config:
        """The configuration ``train_all`` is given: ``cfg`` with the forest on one thread."""
        grids = dict(self.cfg.training.grids)
        if FOREST in grids:
            grids[FOREST] = {**grids[FOREST], "classifier__n_jobs": [1]}
        return replace(self.cfg, training=replace(self.cfg.training, grids=grids))

    @property
    def business(self) -> Business:
        return self.cfg.business

    @property
    def columns(self) -> list[str]:
        f = self.cfg.features
        return schema.model_input_columns(f.drop_columns, f.include_total_charges)

    @property
    def inner_validation_share(self) -> float:
        return self.cfg.split.validation_size / (1.0 - self.cfg.split.test_size)

    def describe(self) -> dict[str, Any]:
        return _plain(
            {
                "name": self.name,
                "procedure": "churnsense.models.train.train_all on an inner train/validation split",
                "inner_validation_share": self.inner_validation_share,
                "stratified": self.cfg.split.stratify,
                "seed": self.cfg.random_seed,
                "columns": self.columns,
                "features": asdict(self.cfg.features),
                "training": asdict(self.training_config.training),
                "business": asdict(self.cfg.business),
            }
        )

    def fit(self, frame: pd.DataFrame, y: pd.Series) -> Fitted:
        columns = self.columns
        X = frame.loc[:, columns]
        X_inner, X_inner_val, y_inner, y_inner_val = train_test_split(
            X,
            y,
            test_size=self.inner_validation_share,
            random_state=self.cfg.random_seed,
            stratify=y if self.cfg.split.stratify else None,
        )
        outcome = train_all(X_inner, y_inner, X_inner_val, y_inner_val, self.training_config)
        model = outcome.model
        return Fitted(
            predict=lambda rows: model.predict_proba(rows.loc[:, columns])[:, 1],
            threshold=float(outcome.operating_point.threshold),
            info=_plain(
                {
                    "selected_model": outcome.selected_key,
                    "best_params": outcome.selected.best_params,
                    "calibration_applied": outcome.calibration_applied,
                    "calibration_method": outcome.calibration_method,
                }
            ),
        )


def _without_calibration(cfg: Config) -> Config:
    calibration = {**cfg.training.calibration, "enabled": False}
    return replace(cfg, training=replace(cfg.training, calibration=calibration))


#: Configurations ``main`` can compare with the production procedure, by name. A later
#: milestone adds its candidates here; each is a variant of the loaded configuration.
ALTERNATIVES: dict[str, Callable[[Config], Config]] = {
    "no-calibration": _without_calibration,
}


# --- metrics of one outer fold -------------------------------------------------------


def top_decile(y: np.ndarray, p: np.ndarray) -> dict[str, float]:
    """Precision and lift of the ``ceil(n / 10)`` highest scores, ties shared out evenly.

    Rows tied at the cut-off score are counted at their mean outcome for the places left,
    which is the expected precision under a random order among equal scores. A plain sort
    would let the row order decide who is in the decile.
    """
    y, p = np.asarray(y, dtype=float), np.asarray(p, dtype=float)
    k = math.ceil(len(p) / 10)
    cut = np.sort(p)[::-1][k - 1]
    above, tied = p > cut, p == cut
    churners = y[above].sum() + (k - above.sum()) * y[tied].mean()
    precision = float(churners / k)
    return {"top_decile_precision": precision, "top_decile_lift": precision / float(y.mean())}


def _logistic_mle(design: np.ndarray, y: np.ndarray, offset: np.ndarray) -> np.ndarray:
    """Maximum-likelihood coefficients of ``logit P(y) = offset + design @ beta`` (Newton)."""
    beta = np.zeros(design.shape[1])
    for _ in range(100):
        mu = expit(offset + design @ beta)
        weights = mu * (1.0 - mu)
        step = np.linalg.solve(design.T @ (design * weights[:, None]), design.T @ (y - mu))
        beta = beta + step
        if np.max(np.abs(step)) < 1e-10:
            return beta
    raise ArithmeticError("the calibration line did not converge (separable outcomes?)")


def calibration_line(y: np.ndarray, p: np.ndarray) -> dict[str, float]:
    """Calibration intercept (slope fixed at 1) and slope, on the logit scale.

    A perfectly calibrated score has intercept 0 and slope 1; a slope below 1 means the
    scores are too extreme, an intercept above 0 that they are too low on average.
    """
    y = np.asarray(y, dtype=float)
    z = logit(np.clip(np.asarray(p, dtype=float), 1e-12, 1.0 - 1e-12))
    ones = np.ones((len(z), 1))
    intercept = _logistic_mle(ones, y, offset=z)[0]
    slope = _logistic_mle(np.column_stack([ones, z]), y, offset=np.zeros(len(z)))[1]
    return {"calibration_intercept": float(intercept), "calibration_slope": float(slope)}


def threshold_outcome(
    y: np.ndarray, p: np.ndarray, charges: np.ndarray, threshold: float, business: Business
) -> dict[str, float]:
    """The simulated net benefit of the chosen threshold, and of the fold's own best.

    ``threshold_regret`` is measured against the best threshold of the outer fold's own 0.01
    grid, computed only for that; nothing selects on it. That benchmark is fitted to the fold
    itself, so it is optimistic, and the rule gives up up to one offer's cost on purpose: read
    the regret as an upper bound on what choosing without the fold cost, not as the cost.
    """
    chosen = sweep_thresholds(y, p, charges, business, thresholds=[threshold]).iloc[0]
    grid = sweep_thresholds(y, p, charges, business)
    best = grid.loc[grid["net_benefit"].idxmax()]
    return {
        "net_benefit": float(chosen["net_benefit"]),
        "oracle_threshold": float(best["threshold"]),
        "threshold_regret": float(best["net_benefit"] - chosen["net_benefit"]),
    }


def fold_metrics(
    y: np.ndarray,
    p: np.ndarray,
    threshold: float,
    business: Business,
    charges: np.ndarray | None = None,
) -> dict[str, float]:
    """Every metric of one outer fold, at the threshold chosen without it."""
    y = np.asarray(y).astype(int)
    m = evaluate(y, p, threshold)
    out: dict[str, float] = {
        "pr_auc": m.average_precision,
        "roc_auc": m.roc_auc,
        "log_loss": float(log_loss(y, p, labels=[0, 1])),
        "brier": m.brier,
        "ece": expected_calibration_error(y, p),
        "threshold": m.threshold,
        "precision": m.precision,
        "recall": m.recall,
        "f1": m.f1,
        "tn": float(m.tn),
        "fp": float(m.fp),
        "fn": float(m.fn),
        "tp": float(m.tp),
    }
    out |= calibration_line(y, p)
    out |= top_decile(y, p)
    if charges is not None:
        out |= threshold_outcome(y, p, charges, threshold, business)
    return out


# --- intervals ------------------------------------------------------------------------


@dataclass(frozen=True)
class Interval:
    mean: float
    sd: float
    low: float
    high: float
    folds: int

    def record(self) -> dict[str, float | int]:
        return asdict(self)


def corrected_interval(
    values: Sequence[float] | np.ndarray, *, test_train_ratio: float, confidence: float = CONFIDENCE
) -> Interval:
    """Corrected resampled t interval (Nadeau and Bengio, 2003) over per-fold values.

    The fold scores of repeated k-fold share training rows, so their plain variance over
    ``J`` folds understates the estimate's uncertainty. The corrected variance of the mean is
    ``(1 / J + n_eval / n_fit) * s**2``, with ``J - 1`` degrees of freedom. The correction
    is a heuristic for that dependence, not an exact result.
    """
    v = np.asarray(values, dtype=float)
    if v.ndim != 1 or v.size < 2 or not np.isfinite(v).all():
        raise ValueError("need at least two finite per-fold values")
    if test_train_ratio < 0 or not 0 < confidence < 1:
        raise ValueError("the ratio must be non-negative and the confidence in (0, 1)")
    mean, sd = float(v.mean()), float(v.std(ddof=1))
    half = stats.t.ppf(0.5 + confidence / 2, v.size - 1) * math.sqrt(
        (1.0 / v.size + test_train_ratio) * sd**2
    )
    return Interval(mean, sd, float(mean - half), float(mean + half), int(v.size))


# --- running and comparing ------------------------------------------------------------


@dataclass(frozen=True)
class FoldOutcome:
    repeat: int
    fold: int
    n_fit: int
    n_eval: int
    metrics: dict[str, float]
    info: dict[str, Any]


@dataclass(frozen=True)
class CVResult:
    procedure: dict[str, Any]
    plan: FoldPlan
    folds: tuple[FoldOutcome, ...]

    @property
    def name(self) -> str:
        return str(self.procedure["name"])

    @property
    def test_train_ratio(self) -> float:
        return float(
            np.mean([f.n_eval for f in self.folds]) / np.mean([f.n_fit for f in self.folds])
        )

    def values(self, metric: str) -> np.ndarray:
        return np.array([f.metrics[metric] for f in self.folds], dtype=float)

    def metrics(self) -> tuple[str, ...]:
        present = self.folds[0].metrics
        return tuple(m for m in SUMMARY_METRICS if m in present)

    def summary(self) -> dict[str, Any]:
        ratio = self.test_train_ratio
        per_repeat = {
            count: [
                sum(f.metrics[count] for f in self.folds if f.repeat == r)
                for r in range(self.plan.n_repeats)
            ]
            for count in _COUNTS
        }
        thresholds = self.values("threshold")
        return {
            "metrics": {
                m: corrected_interval(self.values(m), test_train_ratio=ratio).record()
                for m in self.metrics()
            },
            "confusion_per_repeat_mean": {c: float(np.mean(v)) for c, v in per_repeat.items()},
            "threshold_quantiles": {
                q: float(np.quantile(thresholds, float(q) / 100))
                for q in ("0", "25", "50", "75", "100")
            },
            "selected_models": dict(
                sorted(Counter(str(f.info.get("selected_model")) for f in self.folds).items())
            ),
            "calibration_applied_folds": sum(
                bool(f.info.get("calibration_applied")) for f in self.folds
            ),
            "test_train_ratio": ratio,
        }

    def record(self) -> dict[str, Any]:
        return {
            "procedure": self.procedure,
            "plan_digest": self.plan.digest(),
            "summary": self.summary(),
            "folds": [asdict(f) for f in self.folds],
        }


def cross_validate(
    procedure: Procedure,
    frame: pd.DataFrame,
    y: pd.Series,
    plan: FoldPlan,
    *,
    progress: Callable[[int, int], None] | None = None,
) -> CVResult:
    """Fit ``procedure`` on every outer training fold and score the fold it left out."""
    if not (frame.index.equals(y.index) and frame.index.equals(plan.index)):
        raise ValueError("the frame, the target and the fold plan must share one index")
    charges = frame["MonthlyCharges"].to_numpy(dtype=float) if "MonthlyCharges" in frame else None
    target = y.to_numpy()
    outcomes = []
    total = plan.n_repeats * plan.n_splits
    for repeat in range(plan.n_repeats):
        for fold in range(plan.n_splits):
            held = plan.held_out(repeat, fold)
            fit = np.setdiff1d(np.arange(len(frame)), held, assume_unique=True)
            fitted = procedure.fit(frame.iloc[fit], y.iloc[fit])
            scores = np.asarray(fitted.predict(frame.iloc[held]), dtype=float)
            metrics = fold_metrics(
                target[held],
                scores,
                fitted.threshold,
                procedure.business,
                None if charges is None else charges[held],
            )
            outcomes.append(
                FoldOutcome(repeat, fold, len(fit), len(held), metrics, dict(fitted.info))
            )
            if progress:
                progress(len(outcomes), total)
    return CVResult(procedure.describe(), plan, tuple(outcomes))


def paired_comparison(a: CVResult, b: CVResult) -> dict[str, Any]:
    """``a - b`` fold by fold, on the one plan both were scored on.

    The differences are paired: each compares two procedures fitted on the same rows and
    scored on the same rows, so most of the fold-to-fold noise cancels. Neither result is
    told which direction is better; ``a_higher_folds`` only counts signs.
    """
    if a.plan.digest() != b.plan.digest():
        raise ValueError("paired comparison needs both results scored on the same fold plan")
    if [(f.repeat, f.fold) for f in a.folds] != [(f.repeat, f.fold) for f in b.folds]:
        raise ValueError("the two results do not list the same folds in the same order")
    ratio = a.test_train_ratio
    differences = {}
    for metric in (m for m in a.metrics() if m in b.metrics()):
        d = a.values(metric) - b.values(metric)
        differences[metric] = corrected_interval(d, test_train_ratio=ratio).record() | {
            "a_higher_folds": int((d > 0).sum()),
            "equal_folds": int((d == 0).sum()),
        }
    return {"a": a.name, "b": b.name, "plan_digest": a.plan.digest(), "differences": differences}


# --- the recorded baseline ------------------------------------------------------------


def reproduce_selection_score(
    X_train: pd.DataFrame, y_train: pd.Series, cfg: Config, meta: Mapping[str, Any]
) -> dict[str, Any]:
    """Re-score the shipped configuration on the folds ``make train`` selected it with.

    The same candidate, the same tuned parameters, the training partition and the
    splitter ``train_all`` uses (``train._folds``): the mean must match the
    ``cv_score`` the artifact records.
    """
    if list(X_train.columns) != list(meta["feature_columns"]):
        raise DataError("the training matrix does not have the artifact's feature columns")
    pipeline = build_candidate(str(meta["model_key"]), list(X_train.columns), seed=cfg.random_seed)
    pipeline.set_params(**meta["best_params"])
    if meta["model_key"] == FOREST:  # its scores would differ in the last bit run to run
        pipeline.set_params(classifier__n_jobs=1)
    scores = cross_val_score(
        pipeline,
        X_train,
        y_train,
        scoring=cfg.training.scoring,
        cv=_folds(cfg),
        n_jobs=cfg.training.n_jobs,
        error_score="raise",
    )
    mean = float(scores.mean())
    return {
        "model_key": meta["model_key"],
        "best_params": _plain(meta["best_params"]),
        "scoring": cfg.training.scoring,
        "rows": len(y_train),
        "fold_scores": [float(s) for s in scores],
        "mean": mean,
        "std": float(scores.std()),
        "recorded_mean": float(meta["cv_score"]),
        "recorded_std": float(meta["cv_std"]),
        "abs_difference": abs(mean - float(meta["cv_score"])),
        "tolerance": BASELINE_TOLERANCE,
        "within_tolerance": abs(mean - float(meta["cv_score"])) <= BASELINE_TOLERANCE,
    }


# --- reports --------------------------------------------------------------------------

_LABELS = {
    "pr_auc": "PR-AUC (average precision)",
    "roc_auc": "ROC-AUC",
    "log_loss": "Log-loss",
    "brier": "Brier score",
    "ece": "ECE (10 bins)",
    "calibration_intercept": "Calibration intercept (ideal 0)",
    "calibration_slope": "Calibration slope (ideal 1)",
    "precision": "Precision at the chosen threshold",
    "recall": "Recall at the chosen threshold",
    "f1": "F1 at the chosen threshold",
    "top_decile_precision": "Top-decile precision",
    "top_decile_lift": "Top-decile lift",
    "threshold": "Chosen threshold",
    "net_benefit": "Simulated net benefit per fold (USD)",
    "threshold_regret": "Simulated threshold regret per fold (USD)",
}


def _fmt(value: float, metric: str) -> str:
    return f"{value:,.0f}" if metric in {"net_benefit", "threshold_regret"} else f"{value:.4f}"


def render_markdown(record: Mapping[str, Any]) -> str:
    """The human-readable report of one run, from its JSON record alone."""
    plan, data, base = record["plan"], record["data"], record["baseline"]
    lines = [
        "# Repeated cross-validation - ChurnSense AI",
        "",
        "Generated by `make cv-evaluate` from the training and validation partitions only "
        f"({data['pool_rows']:,} customers). No row of the partition the split keeps back is "
        "selected, scored or summarised.",
        "",
        "**These are cross-validation estimates, not independent holdout results.** Every row "
        "here also shaped the shipped model, its calibration or its threshold, and the "
        "intervals are approximate (see Limitations). Simulated money is an assumption-driven "
        "simulation, not a measured business result.",
        "",
        "## Protocol",
        "",
        f"- Repeated stratified {plan['n_splits']}-fold cross-validation, {plan['n_repeats']} "
        f"repeat{'' if plan['n_repeats'] == 1 else 's'}, seed {plan['seed']}; "
        f"plan digest `{plan['digest'][:16]}`.",
        "- On every outer training fold the whole `make train` procedure runs: an inner "
        "stratified train/validation split, grid search and one-standard-error selection on "
        "the inner training rows, the calibration decision and the threshold on the inner "
        "validation rows. The outer fold is scored only afterwards.",
        f"- Intervals: {CONFIDENCE:.0%} corrected resampled t (Nadeau and Bengio, 2003) over "
        f"{plan['n_splits'] * plan['n_repeats']} folds.",
        f"- Dataset `{data['dataset_sha256'][:16]}`, split `{data['split_digest'][:16]}`, "
        f"scikit-learn {record['runtime']['scikit-learn']}.",
        "",
        "## Baseline reproduction (training partition, original folds)",
        "",
        "| Quantity | Value |",
        "|---|---|",
        f"| Configuration | {base['model_key']} {base['best_params']} |",
        f"| Recomputed CV {base['scoring']} | {base['mean']:.6f} |",
        f"| Recorded in model_meta.json | {base['recorded_mean']:.6f} |",
        f"| Absolute difference | {base['abs_difference']:.2e} (tolerance {base['tolerance']}) |",
        "",
    ]
    for result in record["results"]:
        summary = result["summary"]
        lines += [
            f"## Results: {result['procedure']['name']} (cross-validation, train + validation)",
            "",
            "| Metric | Mean | 95% interval | Fold SD |",
            "|---|---|---|---|",
        ]
        for metric, iv in summary["metrics"].items():
            lines.append(
                f"| {_LABELS[metric]} | {_fmt(iv['mean'], metric)} | "
                f"{_fmt(iv['low'], metric)} to {_fmt(iv['high'], metric)} | {_fmt(iv['sd'], metric)} |"
            )
        cm, q = summary["confusion_per_repeat_mean"], summary["threshold_quantiles"]
        lines += [
            "",
            "Confusion matrix, each customer scored once per repeat at its own fold's threshold "
            "(mean over repeats):",
            "",
            "|  | Predicted stay | Predicted churn |",
            "|---|---|---|",
            f"| **Stayed** | {cm['tn']:,.1f} | {cm['fp']:,.1f} |",
            f"| **Churned** | {cm['fn']:,.1f} | {cm['tp']:,.1f} |",
            "",
            f"Chosen thresholds across folds: min {q['0']:.2f}, quartiles {q['25']:.2f} / "
            f"{q['50']:.2f} / {q['75']:.2f}, max {q['100']:.2f}. Selected models: "
            + ", ".join(f"{k} {v}" for k, v in summary["selected_models"].items())
            + f". Calibration kept in {summary['calibration_applied_folds']} of "
            f"{len(result['folds'])} folds.",
            "",
        ]
    for comparison in record["comparisons"]:
        lines += [
            f"## Paired comparison: {comparison['a']} minus {comparison['b']}",
            "",
            "Same folds, fold by fold. A positive difference means the first is higher.",
            "",
            "| Metric | Mean difference | 95% interval | Folds where first is higher |",
            "|---|---|---|---|",
        ]
        for metric, d in comparison["differences"].items():
            lines.append(
                f"| {_LABELS[metric]} | {_fmt(d['mean'], metric)} | {_fmt(d['low'], metric)} to "
                f"{_fmt(d['high'], metric)} | {d['a_higher_folds']} of {d['folds']} |"
            )
        lines.append("")
    lines += [
        "## Limitations",
        "",
        "- No unbiased estimator of the variance of a cross-validation estimate exists; the "
        "corrected t interval is an approximation that inflates the fold variance for "
        "overlapping training sets. Read the intervals as approximate. They are symmetric, "
        "so a bound can pass a metric's natural limit (a regret below zero, for example).",
        "- A paired difference compares two procedures on the same folds. Whether a "
        "difference is large enough to act on is a decision made before the run, not read "
        "off the interval afterwards.",
        "- Each fold's procedure fits its model on about 60% of the pool and decides its "
        "calibration and threshold on about 20%, where the shipped model used the 75% and "
        "25% of the pool its partitions hold, so the estimates are slightly pessimistic.",
        "- Threshold regret is measured against each fold's own best threshold, an optimistic "
        "benchmark fitted to that fold, and includes the rule's deliberate one-offer "
        "tolerance: it is an upper bound on what choosing without the fold cost.",
        "- Byte-identical output is checked on one machine with the recorded library versions; "
        "another machine or BLAS build may differ in the last digits.",
        "- The pool's rows were used to develop the shipped model, its calibration and its "
        "threshold, and the procedure's grids and rules were designed while looking at them. "
        "That is optimism no resampling can remove.",
        "- One snapshot without dates: nothing here measures drift or performance over time.",
        "",
    ]
    return "\n".join(lines)


def _write_report(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as stream:
            stream.write(text)
        Path(temporary).chmod(0o644)  # mkstemp makes 0600; a report is as readable as the others
        Path(temporary).replace(path)
    except BaseException:
        Path(temporary).unlink(missing_ok=True)
        raise


def dumps(record: Mapping[str, Any]) -> str:
    """The record as canonical JSON: the same run gives the same bytes."""
    return json.dumps(record, sort_keys=True, indent=1, allow_nan=False) + "\n"


def runtime_versions() -> dict[str, str]:
    return {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "pandas": pd.__version__,
        "scikit-learn": sklearn.__version__,
        "scipy": scipy.__version__,
    }


# --- command line ---------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    cfg = load_config()
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repeats", type=int, default=DEFAULT_REPEATS)
    parser.add_argument("--folds", type=int, default=DEFAULT_SPLITS)
    parser.add_argument("--seed", type=int, default=cfg.random_seed)
    parser.add_argument("--compare", choices=sorted(ALTERNATIVES), action="append", default=[])
    parser.add_argument("--output-dir", type=Path, default=cfg.paths.reports_dir)
    args = parser.parse_args(argv)
    configure_logging(cfg.log_level, cfg.log_format)
    # train_all logs every candidate; across 50 folds that buries the progress lines.
    training_logger = logging.getLogger("churnsense.models.train")
    level = training_logger.level
    training_logger.setLevel(logging.WARNING)
    try:
        record = _run(cfg, args)
    finally:
        training_logger.setLevel(level)
    _write_report(args.output_dir / REPORT_JSON, dumps(record))
    _write_report(args.output_dir / REPORT_MD, render_markdown(record))
    logger.info("wrote %s and %s", args.output_dir / REPORT_JSON, args.output_dir / REPORT_MD)
    return 0


def _run(cfg: Config, args: argparse.Namespace) -> dict[str, Any]:
    meta = json.loads((cfg.paths.artifacts_dir / META_FILENAME).read_text(encoding="utf-8"))
    clean, cleaning = load_clean(cfg)
    X, y = features_and_target(clean, cfg)
    splits = make_splits(X, y, cfg, log=False)
    # The pool is only what the artifact was developed on: the same file, cut the same way.
    check_provenance(splits, cleaning.source_sha256, meta)
    baseline = reproduce_selection_score(splits.X_train, splits.y_train, cfg, meta)
    frame, target = development_frame(clean, splits)
    del splits, clean, X, y
    logger.info(
        "baseline: recomputed %.6f, recorded %.6f", baseline["mean"], baseline["recorded_mean"]
    )

    plan = FoldPlan.build(target, seed=args.seed, n_splits=args.folds, n_repeats=args.repeats)

    def progress(done: int, total: int) -> None:
        logger.info("fold %d of %d scored", done, total)

    procedures = [TrainingProcedure("production", cfg)] + [
        TrainingProcedure(name, ALTERNATIVES[name](cfg)) for name in dict.fromkeys(args.compare)
    ]
    results = []
    for procedure in procedures:
        logger.info("cross-validating %s", procedure.name)
        results.append(cross_validate(procedure, frame, target, plan, progress=progress))
    return build_record(
        dataset_sha256=cleaning.source_sha256,
        meta=meta,
        target=target,
        plan=plan,
        baseline=baseline,
        results=results,
    )


def build_record(
    *,
    dataset_sha256: str | None,
    meta: Mapping[str, Any],
    target: pd.Series,
    plan: FoldPlan,
    baseline: Mapping[str, Any],
    results: Sequence[CVResult],
) -> dict[str, Any]:
    """Everything a run produced, with what is needed to repeat it; the first result is the
    reference every other one is compared with."""
    if not results:
        raise ValueError("a record needs at least one result")
    return {
        "format": FORMAT,
        "data": {
            "dataset_sha256": dataset_sha256,
            "split_digest": meta["split_digest"],
            "partitions": ["train", "validation"],
            "pool_rows": len(target),
            "pool_positives": int(target.sum()),
        },
        "baseline_artifact_sha256": meta["model_sha256"],
        "plan": plan.record(),
        "runtime": runtime_versions(),
        "baseline": dict(baseline),
        "results": [r.record() for r in results],
        "comparisons": [paired_comparison(results[0], other) for other in results[1:]],
    }


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
