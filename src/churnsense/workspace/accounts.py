"""The one set of accounts a process shows, chosen by its configuration (``deployment.v2_accounts``).

* ``generated`` - the 500 synthetic accounts (``synthetic``), made for each request. The default.
* ``saas_history`` - the generated 104-week history (``saas_site``): about 16,000 accounts, read
  from one file that was worked out when the image was built.

A process shows one set and never both, and every answer that lists accounts says which
(``DatasetInfo``). What needs an account asks ``chosen()``; nothing else reads either source.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Callable, Iterable, Sequence
from datetime import date
from functools import cached_property, lru_cache
from typing import Final, Literal, Protocol

from fastapi import Response

from churnsense.config import load_config
from churnsense.workspace import risk, synthetic, workbench
from churnsense.workspace import workbench_schemas as out
from churnsense.workspace.outcome_schemas import AccountOutcome
from churnsense.workspace.snapshot import Snapshot

Name = Literal["generated", "saas_history"]
GENERATED: Final = "generated"
SAAS_HISTORY: Final = "saas_history"
#: SQL: the outcomes a workspace holds itself, as ``known_outcomes`` gives them.
OWN_OUTCOMES: Final = (
    "SELECT outcome_id, account_id, window_start, window_end, source_system, recorded_at, "
    "record, rowid AS written FROM main.outcomes"
)


class Account:
    """One account: its snapshots oldest first, and each one's assessment as it stood.

    The assessments are made when they are first asked for: most readers want only a name, a
    currency or a renewal date.
    """

    def __init__(
        self,
        account_id: str,
        snapshots: tuple[Snapshot, ...],
        assess: Callable[[], tuple[risk.Assessment, ...]],
    ) -> None:
        self.account_id = account_id
        self.snapshots = snapshots
        self._assess = assess

    @property
    def latest(self) -> Snapshot:
        return self.snapshots[-1]

    @cached_property
    def assessments(self) -> tuple[risk.Assessment, ...]:
        return self._assess()

    @property
    def assessment(self) -> risk.Assessment:
        return self.assessments[-1]


class AccountSet(Protocol):
    """What the pages and the workflow ask of the accounts, whichever set is shown."""

    name: Name
    #: How a workspace says which accounts it is about.
    mark: str
    #: The day the data ends, and so the first "today" of a workspace.
    as_of: date
    #: What a request for an account that is not in the set is told.
    unknown: str

    def dataset(self) -> out.DatasetInfo: ...

    def find(self, account_id: str) -> Account | None: ...

    def paying(self) -> Sequence[str]:
        """The IDs of the accounts with an MRR on the last snapshot, in their order."""
        ...

    def outcomes(self) -> tuple[AccountOutcome, ...]:
        """The outcomes the data itself knows. The generated accounts know none: the starting
        scenario writes theirs into each workspace."""
        ...

    def scenario_book(self) -> Iterable[Account]:
        """The accounts the starting scenario chooses from, in the order of their IDs."""
        ...

    def prepare(self, connection: sqlite3.Connection) -> None:
        """Let a workspace's connection see ``known_outcomes``: every outcome of the workspace,
        in the order written (``written`` above 0), and those of the data that the workspace
        holds no copy of (``written`` 0)."""
        ...

    def summary(self) -> out.PortfolioSummary | Response: ...

    def page(
        self, filters: workbench.Filters, sort: out.SortKey, page: int, page_size: int
    ) -> out.AccountPage: ...

    def detail(self, account_id: str) -> out.AccountDetail | Response | None: ...


class Generated:
    """The 500 accounts, made anew each time they are asked for; nothing is kept."""

    name: Name = GENERATED
    mark = GENERATED
    as_of = synthetic.DEFAULT_AS_OF
    unknown = "No account with that ID."

    def dataset(self) -> out.DatasetInfo:
        return workbench.dataset_info()

    def find(self, account_id: str) -> Account | None:
        found = synthetic.find(account_id)
        return None if found is None else self._held(found)

    def paying(self) -> list[str]:
        return [a.account_id for a in synthetic.iter_accounts() if a.latest.mrr > 0]

    def outcomes(self) -> tuple[AccountOutcome, ...]:
        return ()

    def scenario_book(self) -> Iterable[Account]:
        return (self._held(a) for a in synthetic.iter_accounts())

    def prepare(self, connection: sqlite3.Connection) -> None:
        connection.execute(f"CREATE TEMP VIEW known_outcomes AS {OWN_OUTCOMES}")

    @staticmethod
    def _held(account: synthetic.Account) -> Account:
        return Account(
            account.account_id,
            account.snapshots,
            lambda: risk.assess_history(account.snapshots),
        )

    def summary(self) -> out.PortfolioSummary:
        return workbench.portfolio_summary(workbench.load_book())

    def page(
        self, filters: workbench.Filters, sort: out.SortKey, page: int, page_size: int
    ) -> out.AccountPage:
        return workbench.account_page(workbench.load_book(), filters, sort, page, page_size)

    def detail(self, account_id: str) -> out.AccountDetail | None:
        found = synthetic.find(account_id)
        return None if found is None else workbench.account_detail(found, self.dataset())


@lru_cache(maxsize=2)
def of(name: Name) -> AccountSet:
    """The set with this name. The history's file is checked whole when it is first opened."""
    if name == SAAS_HISTORY:
        from churnsense.saas_site.book import SiteBook  # it alone reads the file

        return SiteBook()
    return Generated()


def chosen() -> AccountSet:
    """The set this process shows."""
    return of(load_config().deployment.v2_accounts)


def history_shown() -> bool:
    return load_config().deployment.v2_accounts == SAAS_HISTORY


def forecast_shown() -> bool:
    """Whether this process answers about the forecast: only ever of the generated history."""
    return load_config().deployment.v2_forecast == "shown"
