"""How much of a visitor's workspace the work of V2.5 takes, before any of it is built.

    python scripts/measure_workspace_room.py

Everything is written by the application's own code, into workspaces of a temporary folder with
the public demo's settings (``workflow_store.public_profile``), and every size is read from the
files. Nothing of the application is changed, and nothing outside that folder is written.
The accounts are those the configuration names (``deployment.v2_accounts``).

* **A call** is what a manager does about one account: a task proposed and given to somebody,
  approved, tried once without an answer, and talked about the next time: seven events, a note
  on each try. Notes are 120 characters; ``longest notes`` are the 500 the form allows, in
  letters of two bytes, on both tries.
* **A message** is one row, which no table of today can hold, so the measured copy gets one: the
  list of its accounts and a string of bits, one for each account's arm. Its enrollment (a bit
  each) and its outcomes (a letter, the starting and the ending MRR each) are added to that row
  afterwards. Its experiment is declared by the application as any other.

For each case it prints the database file, the largest rollback journal of any one change (read
inside the transaction, just before its commit), and the two together. Then what fits: today's
cap is ``Limits.max_pages`` pages, and past it a change is refused whole. ``THREE_MB`` is the most
one workspace may take with its journal, and ``SHARED_MB`` what all of them may.
"""

from __future__ import annotations

import json
import random
import sqlite3
import sys
import tempfile
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path
from typing import Final

from churnsense.workspace import accounts as accounts_of
from churnsense.workspace import action_schemas as m3
from churnsense.workspace import experiment_schemas as ex
from churnsense.workspace import synthetic
from churnsense.workspace.public_sessions import Limits
from churnsense.workspace.workflow import ASSIGNEES, WorkflowService
from churnsense.workspace.workflow_store import (
    PUBLIC_PAGE_SIZE,
    StorageFull,
    Store,
    public_profile,
)

CALLS: Final = (25, 100)
MESSAGES: Final = (500, 1000, 2150)
TODAY_PAGES: Final = Limits().max_pages
SESSIONS: Final = Limits().max_sessions
#: The stricter reading of the limits: a megabyte is a million bytes.
THREE_MB: Final = 3_000_000
SHARED_MB: Final = 100_000_000
#: Far above anything measured here, so that a size is read and not refused.
ROOMY_PAGES: Final = 4096
NOTE: Final = 120
LONGEST: Final = m3.REASON_MAX_LENGTH

LOTS: Final = """
CREATE TABLE message_lots (
    experiment_id TEXT NOT NULL,
    version       INTEGER NOT NULL,
    record        TEXT NOT NULL,
    accounts      TEXT NOT NULL,
    arms          TEXT NOT NULL,
    enrolled      TEXT,
    outcomes      TEXT,
    starting_mrr  TEXT,
    ending_mrr    TEXT,
    PRIMARY KEY (experiment_id, version)
)"""


class MeasuredStore(Store):
    """The application's store, which also keeps the largest journal a change of it wrote."""

    largest_journal = 0

    def write[T](self, work: Callable[[sqlite3.Connection], T]) -> T:
        journal = self.path.with_name(self.path.name + "-journal")

        def seen(connection: sqlite3.Connection) -> T:
            result = work(connection)
            if journal.exists():
                self.largest_journal = max(self.largest_journal, journal.stat().st_size)
            return result

        return super().write(seen)


@dataclass
class Workspace:
    """One visitor's workspace with the starting scenario, and the work done in it."""

    path: Path
    pages: int = ROOMY_PAGES
    rng: random.Random = field(default_factory=lambda: random.Random(20))
    calls: int = 0

    def __post_init__(self) -> None:
        self.store = MeasuredStore(self.path, profile=public_profile(self.pages))
        self.service = WorkflowService(self.store, rng=self.rng)
        self.service.ensure_scenario()
        #: What opening the workspace wrote is not a visitor's change.
        self.store.largest_journal = 0

    @property
    def size(self) -> int:
        return self.path.stat().st_size

    def _today(self) -> date:
        return self.service.status().clock.today

    def call(self, note: str) -> None:
        """One account's call, from the plan to the talk."""
        service, today = self.service, self._today()
        for _ in range(len(ACCOUNTS)):
            account_id = ACCOUNTS[self.calls % len(ACCOUNTS)]
            self.calls += 1
            offer = service.account_playbooks(account_id)
            if offer.applicable and all(p.open_task_id is None for p in offer.applicable):
                break
        else:
            raise RuntimeError("no account is left to plan a call for")
        task_id = service.propose(
            m3.CreateTaskRequest(
                account_id=account_id,
                playbook_id=offer.applicable[0].playbook.playbook_id,
                due_date=today + timedelta(days=1),
                assignee_id=ASSIGNEES[self.calls % len(ASSIGNEES)].member_id,
            )
        ).task.task_id
        service.transition(task_id, m3.TransitionTaskRequest(to_status="approved"))
        for request in (
            m3.RecordCallRequest(result="no_answer", next_call_on=today, note=note),
            m3.RecordCallRequest(result="talked", said="plans_to_stay", note=note),
        ):
            detail = service.record_call(task_id, request)
        assert detail.task.status == "completed"

    def message(self, accounts: int) -> None:
        """A message to that many accounts: declared, drawn, enrolled, and what came of it."""
        today = self._today()
        made = self.service.create_experiment(
            ex.CreateExperimentRequest(
                name="Price increase message to small accounts",
                objective="Whether a message about the new price, sent before the renewal, keeps "
                "more of the small accounts that are too many to call.",
                hypothesis="More of the accounts that get the message still pay 30 days later.",
                arms=(
                    ex.ArmDesign(arm="control", allocation_percent=50, description="No message."),
                    ex.ArmDesign(
                        arm="treatment", allocation_percent=50, description="The message."
                    ),
                ),
                enrollment_start=today,
                enrollment_end=today + timedelta(days=6),
                outcome_window_days=30,
            )
        )
        key = (str(made.experiment_id), made.versions[-1].definition.version)
        ids = sorted(self.rng.sample(range(1, 16_000), accounts))
        text = "Hello, your price changes with your next renewal. " * 20  # 1,000 characters

        def bits() -> str:
            return f"{self.rng.getrandbits(accounts):0{(accounts + 3) // 4}x}"

        def amounts() -> str:
            return ",".join(str(self.rng.randrange(2_900, 5_000_000)) for _ in range(accounts))

        def draw(connection: sqlite3.Connection) -> None:
            connection.execute(LOTS)
            connection.execute(
                "INSERT INTO message_lots (experiment_id, version, record, accounts, arms) "
                "VALUES (?, ?, ?, ?, ?)",
                (
                    *key,
                    json.dumps({"message": text, "drawn_on": today.isoformat()}),
                    ",".join(f"SYN-{n:05d}" for n in ids),
                    bits(),
                ),
            )

        self.store.write(draw)
        where = "WHERE experiment_id = ? AND version = ?"
        self.store.write(
            lambda c: c.execute(f"UPDATE message_lots SET enrolled = ? {where}", (bits(), *key))
        )
        letters = "".join(self.rng.choices("rcu", weights=(90, 6, 4), k=accounts))
        self.store.write(
            lambda c: c.execute(
                f"UPDATE message_lots SET outcomes = ?, starting_mrr = ?, ending_mrr = ? {where}",
                (letters, amounts(), amounts(), *key),
            )
        )


ACCOUNTS: Final = (
    tuple(accounts_of.chosen().paying())
    if accounts_of.history_shown()
    else tuple(account.account_id for account in synthetic.iter_accounts())
)
TYPICAL_NOTE: Final = ("Asked about the seats they do not use; wants an offer in writing. " * 9)[
    :NOTE
]
LONGEST_NOTE: Final = "ə" * LONGEST


def worst_shared(pages: int) -> int:
    """What all workspaces can take at once, if each may grow to ``pages`` pages: the sum
    ``verify_deploy_bundle`` holds the deployment's memory to."""
    page, slots = PUBLIC_PAGE_SIZE, Limits().db_slots
    return SESSIONS * pages * page + slots * (page + pages * (page + 8)) + (SESSIONS + 1) * page


def calls_that_fit(path: Path, pages: int, accounts: int, note: str) -> int:
    """How many calls fit before one is refused, beside a message to ``accounts``."""
    workspace = Workspace(path, pages)
    if accounts:
        workspace.message(accounts)
    done = 0
    try:
        while True:
            workspace.call(note)
            done += 1
    except StorageFull:
        return done


def main() -> int:
    cases: list[tuple[str, int, int, str]] = [("the starting scenario", 0, 0, TYPICAL_NOTE)]
    cases += [(f"{n} calls", n, 0, TYPICAL_NOTE) for n in CALLS]
    cases += [("100 calls, longest notes", 100, 0, LONGEST_NOTE)]
    cases += [(f"a message to {n:,}", 0, n, TYPICAL_NOTE) for n in MESSAGES]
    cases += [
        ("100 calls and a message to 2,150", 100, 2150, TYPICAL_NOTE),
        ("the same, longest notes", 100, 2150, LONGEST_NOTE),
    ]
    today = TODAY_PAGES * PUBLIC_PAGE_SIZE
    print(f"today a workspace may have {TODAY_PAGES} pages, {today:,} bytes\n")
    print(f"{'':34}{'pages':>6}{'file':>12}{'journal':>11}{'together':>12}  today  3 MB")
    with tempfile.TemporaryDirectory(prefix="churnsense-room-") as folder:
        for n, (name, calls, accounts, note) in enumerate(cases):
            workspace = Workspace(Path(folder) / f"case-{n}" / "workflow.sqlite3")
            if accounts:
                workspace.message(accounts)
            for _ in range(calls):
                workspace.call(note)
            size, journal = workspace.size, workspace.store.largest_journal
            print(
                f"{name:34}{size // PUBLIC_PAGE_SIZE:>6}{size:>12,}{journal:>11,}"
                f"{size + journal:>12,}  {'fits ' if size <= today else 'FULL '}"
                f"  {'fits' if size + journal <= THREE_MB else 'FULL'}"
            )
        roomier = max(p for p in range(TODAY_PAGES, 1000) if worst_shared(p) <= SHARED_MB)
        print(
            f"\nall {SESSIONS} workspaces at their cap, with a full journal for each database slot: "
            f"{worst_shared(TODAY_PAGES):,} bytes; {SHARED_MB:,} would allow {roomier} pages each"
        )
        print("\ncalls that fit before one is refused:")
        n = 0
        for pages, cap in ((TODAY_PAGES, "today"), (roomier, f"{roomier} pages")):
            for accounts in (0, max(MESSAGES)):
                for note, kind in (
                    (TYPICAL_NOTE, "typical notes"),
                    (LONGEST_NOTE, "longest notes"),
                ):
                    n += 1
                    path = Path(folder) / f"fit-{n}" / "workflow.sqlite3"
                    beside = f"beside a message to {accounts:,}" if accounts else "no message"
                    fit = calls_that_fit(path, pages, accounts, note)
                    print(f"  {cap:10} {beside:28} {kind:14} {fit}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
