"""One test file leaves nothing to the next, so the order the files run in changes nothing.

The first test of each pair leaves something behind; the second is the next file's view of it.
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest

from churnsense.api import state
from churnsense.evaluation import release
from tests import conftest


@pytest.fixture(scope="module")
def built_later() -> str:
    """Built after the test before it ended, and before ``_open_ledger`` runs again."""
    return Path(release.LEDGER_FILE).read_text(encoding="utf-8")


def test_a_released_ledger_is_there_for_the_test_that_asks(released_ledger):
    assert released_ledger.read_text(encoding="utf-8") != release.open_ledger_text()


def test_the_next_module_scoped_fixture_finds_it_open_again(built_later):
    assert built_later == release.open_ledger_text()


def test_a_file_that_ends_forgets_the_book_its_service_loaded(monkeypatch):
    monkeypatch.setattr(state, "_built", (None, None, None))
    ending: Iterator[None] = conftest._service_forgets.__wrapped__(None)
    next(ending)
    assert state._built is not None
    assert next(ending, "ended") == "ended"
    assert state._built is None
