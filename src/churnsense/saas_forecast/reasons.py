"""What raises an account's chance of leaving within 90 days: up to three things, in order.

Tree SHAP (``shap.TreeExplainer``) divides each forecast of the 90-day model, in log-odds, over
its features: what each adds to or takes from the average forecast. The features are then added
up by what they tell about the account (``features.GROUPS``), so that three measures of falling
usage are one reason. The reasons are the groups that raise the forecast most, highest first; a
group that adds less than ``LEAST`` is no reason, so a safe account may have none.

They say what the model leaned on, not why a customer leaves.
"""

from __future__ import annotations

import warnings
from typing import Final

import numpy as np
import pandas as pd

from churnsense.saas_forecast.features import FEATURES, GROUPS
from churnsense.saas_forecast.model import Forecast

MOST: Final = 3
#: In log-odds: odds about a tenth higher.
LEAST: Final = 0.1
#: True of the account and nothing a call could be about: never given as a reason.
NOT_REASONS: Final = frozenset({"profile"})


def contributions(forecast: Forecast, features: pd.DataFrame) -> pd.DataFrame:
    """What each group adds to the log-odds of leaving within 90 days, for each row."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # its import warns of plotting colours it does not need
        import shap

    explainer = shap.TreeExplainer(forecast.models[0])
    values = np.asarray(explainer.shap_values(features[list(FEATURES)].to_numpy(float)))
    place = {name: k for k, name in enumerate(FEATURES)}
    return pd.DataFrame(
        {
            group: values[:, [place[name] for name in names]].sum(axis=1)
            for group, names in GROUPS.items()
        },
        index=features.index,
    )


def reasons(contributed: pd.DataFrame) -> list[tuple[str, ...]]:
    """The names of up to ``MOST`` groups for each row, the one that raises most first."""
    may = contributed.drop(columns=list(NOT_REASONS))
    names, values = may.columns.to_numpy(str), may.to_numpy()
    first = np.argsort(-values, axis=1, kind="stable")[:, :MOST]
    return [
        tuple(str(names[k]) for k in row if values[i, k] >= LEAST) for i, row in enumerate(first)
    ]
