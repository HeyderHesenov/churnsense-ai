"""Synthetic demonstration outcomes for the local workflow preview: illustrative only.

**Not real results.** The preview has no customer to measure, so to let a
reviewer walk through the measurement workflow it generates outcomes for its
own synthetic accounts. Every one is recorded with the source
``synthetic_demo`` and shown under the banner "Synthetic demo outcomes —
illustrative only, not real customer results." None is evidence of model
performance, of a playbook's value or of a campaign's effect.

**Independent of every risk signal and every arm.** ``draw`` reads an account's
identifier, its measurement window, its starting MRR and its currency - nothing
else. It never sees an M2 level, an indicator, a task or an experiment arm, so an
outcome can never be read off an Attention, Watch or No signals classification
and treatment cannot "do better" by construction. It is deterministic: the same
account and window always draw the same result (a SHA-256 of the scenario seed,
the account and the window), which keeps the reset scenario reproducible.

**What the accounts already show is not contradicted.** A window that ends on a
date the synthetic accounts have a snapshot for (the scenario's October window
ends on 31 October, the Workbench's snapshot date) is not drawn:
``from_snapshot`` reads the account's own MRR on that date - retained when it is
above zero, churned when it is zero, as the outcome contract defines them - so
an outcome never says "retained" about an account the Workbench shows canceled.
Whether such a record exists, or knows its ending MRR, is still drawn, with the
same shares and the same unit as ``draw``. Neither function reads a level, an
indicator, a task or an arm.

**Every state, on purpose.** A share of draws is ``missing`` (no record at all)
and a share ``unknown`` (a record with no ending MRR), so the workflow shows
that neither is imputed. ``retained`` ends with MRR above zero - between 80% and
120% of the starting MRR, so both contraction and expansion appear - and
``churned`` ends at exactly zero.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_DOWN, Decimal
from typing import Final, Literal

GENERATOR_VERSION: Final = "synthetic_outcomes.v1"
DEFAULT_SEED: Final = 20_261_201
BANNER: Final = "Synthetic demo outcomes — illustrative only, not real customer results."

#: Shares out of 10,000 draws: missing, then unknown, then churned; the rest are retained.
MISSING_SHARE: Final = 400
UNKNOWN_SHARE: Final = 500
CHURNED_SHARE: Final = 1_200
#: A retained account's ending MRR, as a share of its starting MRR, in hundredths.
RETAINED_FACTOR: Final = (80, 120)

Drawn = Literal["missing", "unknown", "churned", "retained"]
_CENT: Final = Decimal("0.01")


@dataclass(frozen=True, slots=True)
class Draw:
    """One synthetic outcome: ``ending_mrr`` is None for ``missing`` and ``unknown``."""

    status: Drawn
    ending_mrr: Decimal | None


def _unit(seed: int, account_id: str, start: date, end: date, purpose: str) -> int:
    """A number from 0 to 9,999, fixed by the seed, the account, the window and the purpose."""
    text = (
        f"{GENERATOR_VERSION}/{seed}/{purpose}/{account_id}/{start.isoformat()}/{end.isoformat()}"
    )
    return int.from_bytes(hashlib.sha256(text.encode("utf-8")).digest()[:8], "big") % 10_000


def draw(
    account_id: str,
    window_start: date,
    window_end: date,
    starting_mrr: Decimal,
    currency: str,
    *,
    seed: int = DEFAULT_SEED,
) -> Draw:
    """The synthetic outcome of one account's window. Reads no risk signal and no arm.

    ``currency`` is part of the signature so the caller cannot forget that the
    amount is in it; the draw itself does not depend on it.
    """
    del currency
    if starting_mrr <= 0:
        raise ValueError("a synthetic outcome is drawn only for an account paying at the start")
    u = _unit(seed, account_id, window_start, window_end, "status")
    if u < MISSING_SHARE:
        return Draw("missing", None)
    if u < MISSING_SHARE + UNKNOWN_SHARE:
        return Draw("unknown", None)
    if u < MISSING_SHARE + UNKNOWN_SHARE + CHURNED_SHARE:
        return Draw("churned", Decimal(0))
    low, high = RETAINED_FACTOR
    factor = low + _unit(seed, account_id, window_start, window_end, "mrr") % (high - low + 1)
    ending = (starting_mrr * factor / 100).quantize(_CENT, rounding=ROUND_DOWN)
    return Draw("retained", max(ending, _CENT))


def from_snapshot(
    account_id: str,
    window_start: date,
    window_end: date,
    starting_mrr: Decimal,
    ending_mrr: Decimal,
    currency: str,
    *,
    seed: int = DEFAULT_SEED,
) -> Draw:
    """The outcome of a window whose last day the account's own snapshot shows.

    ``ending_mrr`` is the account's MRR in that snapshot. Whether a record exists and
    knows its ending MRR is drawn as in ``draw``; the status and the amount are the
    snapshot's: retained above zero, churned at zero. Reads no risk signal and no arm.
    """
    del currency
    if starting_mrr <= 0:
        raise ValueError("an outcome is recorded only for an account paying at the start")
    if ending_mrr < 0:
        raise ValueError("an ending MRR cannot be negative")
    u = _unit(seed, account_id, window_start, window_end, "status")
    if u < MISSING_SHARE:
        return Draw("missing", None)
    if u < MISSING_SHARE + UNKNOWN_SHARE:
        return Draw("unknown", None)
    return Draw("retained", ending_mrr) if ending_mrr > 0 else Draw("churned", Decimal(0))
