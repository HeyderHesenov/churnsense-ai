"""One seed, measured as the protocol says (``docs/V2_FORECAST_PROOF.md``).

``panels`` makes the rows of the training and the test dates, ``evaluate`` fits the model on the
first and measures the three ways on the second. What comes out are counts, sums and shares: no
row of the data is in it.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date
from typing import Any, Final

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score

from churnsense.saas_forecast import choose, features, model, protocol, rules

#: Calls a date, reported beside the protocol's 25.
CALLS: Final = (10, 25, 50, 100)
RESAMPLES: Final = 2000
#: An account is new for its first half year.
NEW_DAYS: Final = 180


@dataclass(frozen=True)
class Panel:
    """The accounts of some dates, one row for each account and date."""

    #: What the model may see (``features.FEATURES``).
    known: pd.DataFrame
    #: Who the row is, what the three ways sort by, and what came of it.
    rows: pd.DataFrame


def panel(facts: features.Facts, days: tuple[date, ...], *, with_rules: bool) -> Panel:
    known, rows = [], []
    for day in days:
        seen = features.at(facts, day)
        who = seen.index.to_numpy()
        account, now = facts.accounts.iloc[who], features.paying(facts, day).loc[who]
        to_renewal = (features.next_renewal(facts, day, who) - np.datetime64(day, "D")).astype(
            "timedelta64[D]"
        )
        one = pd.DataFrame(
            {
                "day": day.isoformat(),
                "account": who,
                "account_id": account.account_id.to_numpy(),
                "currency": now.currency.to_numpy(),
                "mrr": now.mrr.to_numpy(),
                "segment": account.segment.to_numpy(),
                "billing": account.billing_interval.to_numpy(),
                "new": seen.tenure.to_numpy() <= NEW_DAYS,
                "no_usage": np.isnan(seen.features.to_numpy()),
                # Nothing is within 90 days of "no renewal date".
                "renews_90": to_renewal <= np.timedelta64(90, "D"),
            }
        )
        for horizon in protocol.HORIZONS:
            one[f"left{horizon}"] = features.leaves_within(facts, day, who, horizon)
        if with_rules:
            one["attention"] = rules.attention(facts, day, who)
        known.append(seen)
        rows.append(one)
    return Panel(pd.concat(known, ignore_index=True), pd.concat(rows, ignore_index=True))


def panels(tables: Mapping[str, pd.DataFrame]) -> tuple[Panel, Panel]:
    """The training dates and the test dates of one seed."""
    facts = features.facts(tables)
    return (
        panel(facts, protocol.TRAINING_DAYS, with_rules=False),
        panel(facts, protocol.TEST_DAYS, with_rules=True),
    )


def left(rows: pd.DataFrame) -> dict[int, np.ndarray]:
    return {horizon: rows[f"left{horizon}"].to_numpy(bool) for horizon in protocol.HORIZONS}


def _found(rows: pd.DataFrame, way: str, calls: int) -> dict[str, Any]:
    """What ``calls`` on each date find: leavers, how many accounts they are, and their MRR."""
    chosen = np.zeros(len(rows), bool)
    for _, day in rows.groupby("day"):
        chosen[day.index.to_numpy()] = choose.called(day, way, calls)
    hit = rows[chosen & rows.left90.to_numpy(bool)]
    mrr = hit.groupby("currency").mrr.sum()
    return {
        "calls": int(chosen.sum()),
        "leavers": len(hit),
        "accounts": int(hit.account_id.nunique()),
        "mrr": {c: round(float(mrr.get(c, 0.0)), 2) for c in sorted(rows.currency.unique())},
    }


def _tiers(chance: np.ndarray, happened: np.ndarray, rows: pd.DataFrame) -> list[dict[str, Any]]:
    """Ten groups of equal size by the forecast, from the lowest: forecast against fact."""
    order = np.lexsort((rows.day.to_numpy(str), rows.account_id.to_numpy(str), chance))
    return [
        {
            "rows": len(part),
            "forecast": round(float(chance[part].mean()), 6),
            "left": round(float(happened[part].mean()), 6),
        }
        for part in np.array_split(order, 10)
    ]


def _group(rows: pd.DataFrame, chance: np.ndarray, mask: np.ndarray) -> dict[str, Any]:
    """How the 90-day forecast does among some of the rows, chosen from all of them together."""
    happened = rows.left90.to_numpy(bool)
    out: dict[str, Any] = {
        "rows": int(mask.sum()),
        "leavers": int(happened[mask].sum()),
        "left": round(float(happened[mask].mean()), 6),
        "forecast": round(float(chance[mask].mean()), 6),
        "pr_auc": None,
    }
    if happened[mask].any():
        out["pr_auc"] = round(float(average_precision_score(happened[mask], chance[mask])), 6)
    return out


def _groups(rows: pd.DataFrame, chance: np.ndarray) -> dict[str, dict[str, Any]]:
    masks: dict[str, np.ndarray] = {}
    for column, title in (("segment", "segment"), ("currency", "currency"), ("billing", "billing")):
        for value in sorted(rows[column].unique()):
            masks[f"{title}: {value}"] = (rows[column] == value).to_numpy()
    new, unseen = rows.new.to_numpy(bool), rows.no_usage.to_numpy(bool)
    masks |= {
        "customer for 180 days or less": new,
        "customer for longer": ~new,
        "no usage data in 4 weeks": unseen,
        "with usage data": ~unseen,
    }
    return {name: _group(rows, chance, mask) for name, mask in masks.items() if mask.any()}


def resampled(rows: pd.DataFrame, calls: int, seed: int) -> dict[str, list[float]]:
    """95% intervals of the two differences in leavers found, from resampling the accounts.

    An account is drawn with all of its dates, as many times as it is drawn; it then stands
    that many times in the lists, and the calls are divided and given anew.
    """
    n = int(rows.account.max()) + 1
    accounts = np.unique(rows.account.to_numpy())
    lists = []
    for _, day in rows.groupby("day"):
        parts = {}
        for currency, mine in day.groupby("currency"):
            sorted_by = {way: choose.order(mine, way) for way in choose.WAYS}
            who, gone = mine.account.to_numpy(), mine.left90.to_numpy(bool)
            parts[str(currency)] = {
                way: (who[by], gone[by].astype(float)) for way, by in sorted_by.items()
            }
        lists.append(parts)
    rng = np.random.default_rng(seed)
    gains = np.zeros((RESAMPLES, 2))
    for k in range(RESAMPLES):
        times = np.bincount(rng.choice(accounts, len(accounts)), minlength=n)
        found = dict.fromkeys(choose.WAYS, 0.0)
        for parts in lists:
            many = {c: int(times[ways["simple"][0]].sum()) for c, ways in parts.items()}
            given = choose.divide(calls, many)
            for currency, ways in parts.items():
                for way, (who, gone) in ways.items():
                    # Only as far down the list as the calls reach: at most that many rows drawn.
                    drawn = times[who]
                    before = np.cumsum(drawn) - drawn
                    found[way] += float((np.clip(given[currency] - before, 0, drawn) * gone).sum())
        gains[k] = found["forecast"] - found["simple"], found["forecast"] - found["rules"]
    ends = np.quantile(gains, [0.025, 0.975], axis=0)
    return {
        "forecast_minus_simple": [round(float(x), 2) for x in ends[:, 0]],
        "forecast_minus_rules": [round(float(x), 2) for x in ends[:, 1]],
    }


def evaluate(tables: Mapping[str, pd.DataFrame], seed: int) -> dict[str, Any]:
    """Everything the protocol asks of one seed."""
    training, test = panels(tables)
    fitted = model.fit(training.known, left(training.rows))
    chance = fitted.chances(test.known)
    assert (chance[30] <= chance[60]).all()
    assert (chance[60] <= chance[90]).all()
    rows, happened = test.rows.assign(p90=chance[90]), left(test.rows)
    return {
        "seed": seed,
        "rows": {"training": len(training.rows), "test": len(rows)},
        "accounts": int(rows.account_id.nunique()),
        "leavers": {str(h): int(happened[h].sum()) for h in protocol.HORIZONS},
        "attention": round(float(rows.attention.mean()), 6),
        "found": {
            str(calls): {way: _found(rows, way, calls) for way in choose.WAYS} for calls in CALLS
        },
        "ratio": {
            str(h): round(float(chance[h].mean() / happened[h].mean()), 6)
            for h in protocol.HORIZONS
        },
        "pr_auc": {
            str(h): round(float(average_precision_score(happened[h], chance[h])), 6)
            for h in protocol.HORIZONS
        },
        "tiers": {str(h): _tiers(chance[h], happened[h], rows) for h in protocol.HORIZONS},
        "groups": _groups(rows, chance[90]),
        "resampled": resampled(rows, protocol.CALLS, seed),
    }
