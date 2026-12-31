"""Which accounts are called: the calls divided between currencies, then an order inside each.

Three orders choose from the same accounts and with the same division, so they differ in
nothing but the order. Amounts of two currencies are never compared.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Final

import numpy as np
import pandas as pd

WAYS: Final = ("forecast", "simple", "rules")


def divide(calls: int, accounts: Mapping[str, int]) -> dict[str, int]:
    """``calls`` in proportion to the accounts of each currency: whole calls first, the rest to
    the largest remainders; between equal ones to more accounts, then by the currency's code."""
    total = sum(accounts.values())
    if total == 0:
        return dict.fromkeys(accounts, 0)
    # In whole numbers: calls * accounts / total, and what is left of it.
    shares = {c: divmod(calls * n, total) for c, n in accounts.items()}
    given = {c: whole for c, (whole, _) in shares.items()}
    by_remainder = sorted(accounts, key=lambda c: (-shares[c][1], -accounts[c], c))
    for currency in by_remainder[: calls - sum(given.values())]:
        given[currency] += 1
    return given


def order(rows: pd.DataFrame, way: str) -> np.ndarray:
    """The positions of ``rows`` from the first to be called to the last.

    ``rows`` has ``p90``, ``mrr``, ``renews_90`` (billed yearly and renewing within 90 days),
    ``attention`` (by the rules) and ``account_id``, which decides between equals.
    """
    ids = rows.account_id.to_numpy(str)
    mrr = rows.mrr.to_numpy(float)
    # ``lexsort`` sorts by its last key first.
    match way:
        case "forecast":
            keys = (ids, -(rows.p90.to_numpy(float) * mrr))
        case "simple":
            keys = (ids, -mrr, ~rows.renews_90.to_numpy(bool))
        case "rules":
            keys = (ids, -mrr, ~rows.attention.to_numpy(bool))
        case _:
            raise ValueError(f"no way {way!r}")
    return np.lexsort(keys)


def called(rows: pd.DataFrame, way: str, calls: int) -> np.ndarray:
    """Which of ``rows`` (the accounts of one day) are called, as a mask."""
    currency = rows.currency.to_numpy(str)
    names, counts = np.unique(currency, return_counts=True)
    given = divide(calls, dict(zip(names.tolist(), counts.tolist(), strict=True)))
    chosen = np.zeros(len(rows), bool)
    for name, many in given.items():
        mine = np.flatnonzero(currency == name)
        chosen[mine[order(rows.iloc[mine], way)[:many]]] = True
    return chosen
