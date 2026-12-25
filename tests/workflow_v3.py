"""A V2 workflow file as schema version 3 left it: calls have results, no task follows a talk.

``fixtures/workflow_v3.sql`` was written by the code of that version, never by today's: its
demo scenario, a try nobody answered, a customer who asked to be called back, and a talk.
Outcomes and experiments are left out.
"""

from __future__ import annotations

import contextlib
import sqlite3
from pathlib import Path

from churnsense.workspace import workflow_store

DUMP = Path(__file__).parent / "fixtures" / "workflow_v3.sql"


def version_3_file(path: Path) -> Path:
    path.parent.mkdir(mode=0o700, exist_ok=True)
    with contextlib.closing(sqlite3.connect(path)) as connection:
        connection.executescript(DUMP.read_text(encoding="utf-8"))
        connection.execute(f"PRAGMA application_id = {workflow_store.APPLICATION_ID}")
        connection.execute("PRAGMA user_version = 3")
        connection.commit()
    path.chmod(0o600)
    return path
