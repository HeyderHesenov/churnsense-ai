"""The forecast's proof: its protocol is the one that was fixed before any test seed was made."""

from __future__ import annotations

from datetime import date, timedelta

import numpy as np

from churnsense.saas_forecast import protocol
from churnsense.saas_history import generate


def test_the_protocol_is_the_one_that_was_hashed():
    assert protocol.digest() == protocol.PROTOCOL_SHA256


def test_the_dates_are_the_protocols():
    assert protocol.TRAINING_DAYS[0] == date(2025, 4, 20)
    assert protocol.TRAINING_DAYS[-1] == date(2025, 12, 28)
    assert [d.isoformat() for d in protocol.TEST_DAYS] == [
        "2026-04-19",
        "2026-05-17",
        "2026-06-14",
        "2026-07-12",
    ]
    known = protocol.TRAINING_DAYS[-1] + timedelta(days=max(protocol.HORIZONS))
    assert known == date(2026, 3, 28) < protocol.TEST_DAYS[0]
    last = protocol.TEST_DAYS[-1] + timedelta(days=max(protocol.HORIZONS))
    assert np.datetime64(last) <= generate.AS_OF
