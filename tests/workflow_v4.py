"""A V2 workflow file as schema version 4 left it: a recorded outcome cannot be corrected.

``fixtures/workflow_v4.sql`` was written by the code of that version, never by today's: its
demo scenario, a talk with the next call planned after it, and the October pilot. Of the
pilot's accounts and outcomes it keeps a few, every unknown and missing one among them.
"""

from __future__ import annotations

import contextlib
import sqlite3
from pathlib import Path

from churnsense.workspace import workflow_store

DUMP = Path(__file__).parent / "fixtures" / "workflow_v4.sql"


def version_4_file(path: Path) -> Path:
    path.parent.mkdir(mode=0o700, exist_ok=True)
    with contextlib.closing(sqlite3.connect(path)) as connection:
        connection.executescript(DUMP.read_text(encoding="utf-8"))
        connection.execute(f"PRAGMA application_id = {workflow_store.APPLICATION_ID}")
        connection.execute("PRAGMA user_version = 4")
        connection.commit()
    path.chmod(0o600)
    return path
