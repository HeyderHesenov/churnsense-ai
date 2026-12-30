"""The forecast: the chance that an account leaves within 30, 60 and 90 days, and why.

One model answers for 90 days. Two more answer, among accounts that do leave, whether it is
within 60 of the 90 and within 30 of the 60, and their answers are multiplied on. So the chance
within 30 days is never above the one within 60, nor that above the one within 90, for any
account; and the order by the 90-day chance is one model's and depends on nothing else.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any, Final

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from churnsense.saas_forecast.features import FEATURES

#: What is asked, from the first question to the last: (within these days, among those who
#: leave within these; ``None``: among all).
QUESTIONS: Final = ((90, None), (60, 90), (30, 60))


def boosting(**changed: Any) -> HistGradientBoostingClassifier:
    settings = {
        "max_iter": 250,
        "learning_rate": 0.04,
        "max_leaf_nodes": 12,
        "min_samples_leaf": 60,
        "l2_regularization": 2,
        "random_state": 0,
    }
    return HistGradientBoostingClassifier(**(settings | changed))


def logistic(**changed: Any):
    return make_pipeline(
        SimpleImputer(strategy="median", add_indicator=True),
        StandardScaler(),
        LogisticRegression(**({"C": 0.1, "max_iter": 3000} | changed)),
    )


@dataclass(frozen=True)
class Forecast:
    """A fitted model for each of ``QUESTIONS``."""

    models: tuple[Any, ...]

    def chances(self, features: pd.DataFrame) -> dict[int, np.ndarray]:
        """The chance of leaving within each number of days, for each row."""
        rows = features[list(FEATURES)].to_numpy(float)
        found, chance = {}, np.ones(len(rows))
        for (days, _), model in zip(QUESTIONS, self.models, strict=True):
            chance = chance * model.predict_proba(rows)[:, 1]
            found[days] = chance
        return dict(sorted(found.items()))


def fit(
    features: pd.DataFrame,
    left: Mapping[int, np.ndarray],
    first: Callable[[], Any] = boosting,
    then: Callable[[], Any] = logistic,
) -> Forecast:
    """Learn from training rows and whether each left within 30, 60 and 90 days."""
    rows = features[list(FEATURES)].to_numpy(float)
    models = []
    for days, among in QUESTIONS:
        asked = np.ones(len(rows), bool) if among is None else left[among]
        model = first() if among is None else then()
        models.append(model.fit(rows[asked], left[days][asked]))
    return Forecast(tuple(models))
