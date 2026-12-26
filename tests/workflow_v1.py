"""A V2 workflow file as schema version 1 left it, for the migration, reset and backup tests."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from unittest import mock

from churnsense.workspace import workflow, workflow_store


def version_1_from_the_scenario(path: Path, offset_seconds: int) -> dict[str, int]:
    """A version 1 file as that version left it: the scenario's records but for the tasks with
    a call, which that version could not record, no application stamp, user_version 1, and a clock kept as an offset from the machine's clock."""
    path.parent.mkdir(mode=0o700)
    results = {"no_answer", "call_back", "talked"}
    uncalled = tuple(
        example
        for example in workflow._SCENARIO_TASKS
        if not results & {what for _, what, _ in example.steps}
    )
    with mock.patch.object(workflow, "_SCENARIO_TASKS", uncalled):
        workflow.WorkflowService(workflow_store.Store(path)).ensure_scenario()
    with sqlite3.connect(path) as connection:
        connection.execute("PRAGMA journal_mode = DELETE")
        connection.execute(
            "DELETE FROM workspace_meta WHERE key IN (?, ?)",
            (workflow_store.SIMULATED_DATE_KEY, workflow_store.CLOCK_LAST_KEY),
        )
        connection.execute(
            "INSERT INTO workspace_meta (key, value) VALUES ('clock_offset_seconds', ?)",
            (str(offset_seconds),),
        )
        connection.execute("DROP TABLE outcome_corrections")  # version 5's, triggers and all
        connection.execute("DROP INDEX tasks_by_follows")  # version 4's, and its column
        connection.execute("ALTER TABLE tasks DROP COLUMN follows")
        connection.execute("ALTER TABLE tasks DROP COLUMN next_call_on")  # version 3's
        connection.execute("PRAGMA application_id = 0")
        connection.execute("PRAGMA user_version = 1")
        counts = {
            table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
            for table in ("tasks", "task_events", "outcomes", "experiments", "assignments")
        }
    path.chmod(0o600)
    return counts
