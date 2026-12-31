"""The proof's rules as numbers: ``docs/V2_FORECAST_PROOF.md`` (part 1) says them in words.

That part was written, hashed and committed before any test seed was generated.
``PROTOCOL_SHA256`` pins it, and ``tests/test_saas_forecast.py`` compares it with the file.
"""

from __future__ import annotations

import hashlib
from datetime import date, timedelta
from pathlib import Path
from typing import Final

from churnsense.config import PROJECT_ROOT

DOCUMENT: Final = PROJECT_ROOT / "docs/V2_FORECAST_PROOF.md"
END_OF_PROTOCOL: Final = "<!-- end of protocol -->"
PROTOCOL_SHA256: Final = "09481c24a157980748e75100aacb421f8aff5312019b68d429b4c0d8d73d3246"

HORIZONS: Final = (30, 60, 90)
TRAINING_DAYS: Final = tuple(date(2025, 4, 20) + timedelta(weeks=4 * i) for i in range(10))
TEST_DAYS: Final = tuple(date(2026, 4, 19) + timedelta(weeks=4 * i) for i in range(4))
CALLS: Final = 25
BUILD_SEEDS: Final = (777, 101, 202)
TEST_SEEDS: Final = tuple(range(2001, 2011))
#: Used only if a fault of the code is found after the test seeds were opened.
SECOND_TEST_SEEDS: Final = tuple(range(2011, 2021))
SCALE: Final = 4
SITE_SEED: Final = 777

#: (a): leavers more than the simple way, in 100 calls, on the mean of the test seeds.
LEAST_GAIN: Final = 5.0
#: (d): the mean forecast over the share that left.
RATIO_WITHIN: Final = (0.8, 1.25)


def digest(path: Path = DOCUMENT) -> str:
    """The SHA-256 of the protocol: everything before its end marker."""
    text = path.read_text(encoding="utf-8")
    protocol, marker, _ = text.partition(END_OF_PROTOCOL)
    if not marker:
        raise ValueError(f"{path.name} has no end-of-protocol marker")
    return hashlib.sha256(protocol.encode()).hexdigest()
