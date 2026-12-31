"""The rules' level of each account, by the repository's own engine (``workspace.risk``).

The history has usage by week, not by 30 days, so the engine is given what it can compare: the
average week of the last 4 against the average week of the 4 before, on snapshots 28 days
apart. Everything else is the engine's: its thresholds, its levels, its exact arithmetic.
Averages go in as hundredths, and so do the seats they are compared with, because the engine
takes whole numbers and only ever compares two of a kind.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal
from typing import Final

import numpy as np

from churnsense.saas_forecast.features import DAY, Facts, _d, _mean, next_renewal, paying
from churnsense.workspace.risk import Rules, assess
from churnsense.workspace.snapshot import Snapshot

RULES: Final = Rules(trend_min_gap_days=28, trend_max_gap_days=28)


def _whole(value: float) -> int | None:
    return None if np.isnan(value) else round(value * 100)


def attention(known: Facts, day: date, who: np.ndarray) -> np.ndarray:
    """Whether the rules put each account of ``who`` at the level Attention at the end of ``day``."""
    t = np.datetime64(day, "D")
    now = paying(known, day).loc[who]
    bills = known.invoices[_d(known.invoices.issued_at) <= t]
    paid = _d(bills.paid_at)
    late = np.unique(bills.i.to_numpy()[(np.isnat(paid) | (paid > t)) & (_d(bills.due_at) < t)])
    past_due = np.isin(who, late)
    renewal = next_renewal(known, day, who)
    over = int(((known.weeks + 6 * DAY) <= t).sum())
    usage = known.usage[who, :over]
    weeks = {
        back: np.column_stack(
            [_mean(usage[:, over - 4 * back - 4 : over - 4 * back, k]) for k in range(3)]
        )
        for back in (0, 1)
    }
    active = usage[:, :, 0] > 0
    last = np.where(active.any(axis=1), over - 1 - np.argmax(active[:, ::-1], axis=1), -1)
    found = np.zeros(len(who), bool)
    for k in range(len(who)):
        terms = now.iloc[k]

        def snapshot(back: int, k: int = k, terms=terms) -> Snapshot:
            users, sessions, actions = (_whole(x) for x in weeks[back][k])
            present = back == 0
            return Snapshot(
                account_external_id=str(who[k]),
                as_of_date=day - timedelta(days=28 * back),
                status="past_due" if present and past_due[k] else "active",
                mrr=Decimal(str(terms.mrr)),
                currency=terms.currency,
                renewal_date=(renewal[k].item() if present and not np.isnat(renewal[k]) else None),
                active_users=users,
                seats_purchased=int(terms.seats) * 100,
                sessions_30d=sessions,
                key_actions_30d=actions,
                last_activity_at=(
                    (known.weeks[last[k]] + 6 * DAY).item() if last[k] >= 0 else None
                ),
            )

        found[k] = assess(snapshot(0), [snapshot(1)], RULES).level == "attention"
    return found
