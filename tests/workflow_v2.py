"""A V2 workflow file as schema version 2 left it: before a call had a result.

``fixtures/workflow_v2.sql`` was written by the code of that version (main at 84ee076),
never by today's: its demo scenario, and two tasks a person worked on. Their notes say "No
answer. Call again on Thursday." and "We talked. They plan to stay.", so a test can show
that nothing is read out of them. Outcomes and experiments are left out.
"""

from __future__ import annotations

import contextlib
import sqlite3
from pathlib import Path

from churnsense.workspace import workflow_store

DUMP = Path(__file__).parent / "fixtures" / "workflow_v2.sql"


def version_2_file(path: Path) -> Path:
    path.parent.mkdir(mode=0o700, exist_ok=True)
    with contextlib.closing(sqlite3.connect(path)) as connection:
        connection.executescript(DUMP.read_text(encoding="utf-8"))
        connection.execute(f"PRAGMA application_id = {workflow_store.APPLICATION_ID}")
        connection.execute("PRAGMA user_version = 2")
        connection.commit()
    path.chmod(0o600)
    return path
