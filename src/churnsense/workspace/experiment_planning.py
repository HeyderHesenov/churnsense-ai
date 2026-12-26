"""What an experiment can show, before it is declared: pure arithmetic, no clock, no store.

**The question.** With this many accounts, how far apart must the two arms' shares of
leavers be before the difference would probably be seen? The usual two-share formula
answers it, at ``POWER_PERCENT`` power and a two-sided level of ``LEVEL_PERCENT``: with
``p`` the share expected to leave and ``q = p - d`` the treatment arm's,

    d = z * sqrt(p (1 - p) / control + q (1 - q) / treatment)

The smallest ``d`` that satisfies it is the answer, rounded up to 0.1 of a point, so the
page never names a smaller difference than the formula gives.

**It is not a test.** It says what the size of an experiment allows, not what the
experiment found; the analysis stays descriptive (``experiment_analysis``).
"""

from __future__ import annotations

import math
from decimal import Decimal
from fractions import Fraction
from statistics import NormalDist
from typing import Final

POWER_PERCENT: Final = 80
LEVEL_PERCENT: Final = 5
#: The two quantiles added: about 2.8016.
_Z: Final = NormalDist().inv_cdf(1 - LEVEL_PERCENT / 200) + NormalDist().inv_cdf(
    POWER_PERCENT / 100
)


def smallest_points(leaving: Fraction, accounts: int, control_percent: int) -> Decimal | None:
    """The smallest difference, in percentage points, that ``accounts`` can probably show.

    None when there is none: nobody is expected to leave, an arm would have no account, or
    not even the largest fall there can be, to a treatment arm that nobody leaves, would show.
    """
    control = accounts * control_percent / 100
    treatment = accounts - control
    p = float(leaving)
    if not 0 < p <= 1 or control < 1 or treatment < 1:
        return None

    def needed(d: float) -> float:
        q = p - d
        return _Z * math.sqrt(p * (1 - p) / control + q * (1 - q) / treatment)

    low, high = 0.0, p
    if needed(high) > high:
        return None
    for _ in range(60):  # halved until the float cannot tell the two apart
        middle = (low + high) / 2
        if needed(middle) > middle:
            low = middle
        else:
            high = middle
    return Decimal(math.ceil(round(high * 1000, 6))).scaleb(-1)
