"""``scripts/measure_workspace_room.py`` measures what it says it does, on the application's
own store, and its sums are those the deployment check holds the memory to."""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from scripts import measure_workspace_room as room
from scripts import verify_deploy_bundle as bundle

from churnsense.workspace.public_sessions import Limits
from churnsense.workspace.workflow_store import PUBLIC_PAGE_SIZE


@pytest.fixture
def workspace(tmp_path: Path) -> room.Workspace:
    return room.Workspace(tmp_path / "one" / "workflow.sqlite3")


def _rows(workspace: room.Workspace, sql: str) -> list[tuple]:
    with sqlite3.connect(workspace.path) as connection:
        return connection.execute(sql).fetchall()


def test_a_call_is_seven_events_of_one_completed_task(workspace):
    before = {row[0] for row in _rows(workspace, "SELECT task_id FROM tasks")}
    workspace.call(room.LONGEST_NOTE)
    tasks = _rows(workspace, "SELECT task_id, status, record FROM tasks")
    [(task_id, status, task)] = [row for row in tasks if row[0] not in before]
    assert status == "completed"
    events = _rows(workspace, f"SELECT record FROM task_events WHERE task_id = '{task_id}'")
    assert len(events) == 7
    # A note on each try, and the talk's again with the task it completed.
    assert sum(room.LONGEST_NOTE in record for (record,) in events) == 2
    assert room.LONGEST_NOTE in task


def test_a_message_is_one_row_with_a_place_for_every_account(workspace):
    workspace.message(2150)
    [(accounts, arms, enrolled, outcomes, starting, ending)] = _rows(
        workspace,
        "SELECT accounts, arms, enrolled, outcomes, starting_mrr, ending_mrr FROM message_lots",
    )
    assert len(set(accounts.split(","))) == 2150
    assert len(outcomes) == len(starting.split(",")) == len(ending.split(",")) == 2150
    assert len(arms) * 4 >= 2150
    assert len(enrolled) == len(arms)


def test_the_largest_journal_of_a_change_is_seen(workspace):
    assert workspace.store.largest_journal == 0
    workspace.call(room.TYPICAL_NOTE)
    # At least one page as it was, with its number and checksum, and never the whole file.
    assert PUBLIC_PAGE_SIZE < workspace.store.largest_journal < workspace.size


def test_a_full_workspace_refuses_the_call_that_does_not_fit(tmp_path):
    scenario = room.Workspace(tmp_path / "one" / "workflow.sqlite3").size // PUBLIC_PAGE_SIZE
    fit = room.calls_that_fit(
        tmp_path / "two" / "workflow.sqlite3", scenario + 12, 0, room.TYPICAL_NOTE
    )
    assert 0 < fit < 25


def test_the_limits_are_the_applications_own():
    assert Limits().max_pages == room.TODAY_PAGES
    assert room.worst_shared(room.TODAY_PAGES) == bundle.WORKSPACE_WORST_BYTES
    assert len(room.TYPICAL_NOTE) == room.NOTE
