"""The workflow preview's SQLite file: where it lives, what it allows, what it refuses.

Every test uses its own temporary file; none opens the preview's own database.
"""

from __future__ import annotations

import contextlib
import hashlib
import os
import sqlite3
import stat
import subprocess
import sys
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from churnsense.workspace import action_schemas as m3
from churnsense.workspace import workflow, workflow_store
from churnsense.workspace.workflow_store import (
    APPLICATION_ID,
    DB_ENV,
    SCHEMA_VERSION,
    StorageBusy,
    Store,
    StoreError,
)
from tests.workflow_v2 import version_2_file
from tests.workflow_v3 import version_3_file

ROOT = Path(__file__).resolve().parents[1]


def test_the_default_file_is_under_an_ignored_local_folder_outside_the_build_context():
    path = workflow_store.DEFAULT_DB_PATH
    assert path.is_relative_to(ROOT / ".local")
    for candidate in (path, path.with_name(path.name + "-wal"), path.with_name(path.name + "-shm")):
        ignored = subprocess.run(
            ["git", "check-ignore", "-q", str(candidate.relative_to(ROOT))],
            cwd=ROOT,
            check=False,
        )
        assert ignored.returncode == 0, candidate
    # The rule names the workflow's own folder, not every SQLite file in the tree.
    for elsewhere in ("data/other.sqlite3", "frontend/other.sqlite3", "other.sqlite3-wal"):
        kept = subprocess.run(
            ["git", "check-ignore", "-q", "--no-index", elsewhere], cwd=ROOT, check=False
        )
        assert kept.returncode == 1, elsewhere
    rules = (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
    assert not [r for r in rules if r.strip().startswith("*.sqlite")]
    sys.path.insert(0, str(ROOT / "scripts"))
    try:
        import verify_deploy_bundle
    finally:
        sys.path.pop(0)
    assert not any(
        entry == ".local" or entry.startswith(".local/")
        for entry in verify_deploy_bundle.DOCKER_CONTEXT
    )


def test_the_path_comes_from_the_environment_when_set():
    assert workflow_store.configured_path({}) == workflow_store.DEFAULT_DB_PATH
    assert workflow_store.configured_path({DB_ENV: "  "}) == workflow_store.DEFAULT_DB_PATH
    assert workflow_store.configured_path({DB_ENV: "/tmp/x.sqlite3"}) == Path("/tmp/x.sqlite3")


def test_a_new_file_is_owner_only_in_an_owner_only_folder(tmp_path):
    path = tmp_path / "private" / "db.sqlite3"
    Store(path)
    if os.name == "posix":
        assert stat.S_IMODE(path.stat().st_mode) == 0o600
        assert stat.S_IMODE(path.parent.stat().st_mode) == 0o700
        for side in path.parent.iterdir():
            assert stat.S_IMODE(side.stat().st_mode) & 0o077 == 0, side


def test_a_symbolic_link_is_refused_not_followed(tmp_path):
    target = tmp_path / "elsewhere.sqlite3"
    target.write_bytes(b"")
    link = tmp_path / "db.sqlite3"
    link.symlink_to(target)
    with pytest.raises(StoreError, match="symbolic link"):
        Store(link)
    folder_link = tmp_path / "linked"
    folder_link.symlink_to(tmp_path / "real", target_is_directory=True)
    with pytest.raises(StoreError, match="symbolic link"):
        Store(folder_link / "db.sqlite3")


def _fingerprint(path: Path) -> tuple[str, int, int]:
    info = path.stat()
    return (
        hashlib.sha256(path.read_bytes()).hexdigest(),
        info.st_mtime_ns,
        stat.S_IMODE(info.st_mode),
    )


def test_the_schema_is_versioned_stamped_and_a_newer_file_is_refused_unchanged(tmp_path):
    path = tmp_path / "db.sqlite3"
    assert Store(path).schema_version() == SCHEMA_VERSION
    with sqlite3.connect(path) as connection:
        assert connection.execute("PRAGMA application_id").fetchone()[0] == APPLICATION_ID
        connection.execute(f"PRAGMA user_version = {SCHEMA_VERSION + 1}")
        connection.execute("PRAGMA journal_mode = DELETE")  # no side files: the bytes say it all
    before = _fingerprint(path)
    with pytest.raises(StoreError, match="newer"):
        Store(path)
    assert _fingerprint(path) == before


def _foreign(path: Path, *, wal: bool = False, mode: int = 0o644, **pragmas: int) -> None:
    """Another application's file, closed: SQLite removes the side files on the last close."""
    with contextlib.closing(sqlite3.connect(path)) as connection, connection:
        if wal:
            connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)")
        connection.execute("INSERT INTO notes (body) VALUES ('another app''s data')")
        for name, value in pragmas.items():
            connection.execute(f"PRAGMA {name} = {value}")
    path.chmod(mode)


@pytest.mark.parametrize(
    "pragmas",
    [{}, {"user_version": 1}, {"application_id": 7}, {"user_version": 9}],
    ids=["plain", "version-1-other-tables", "other-application", "unstamped-newer"],
)
def test_an_unrelated_sqlite_file_is_refused_before_anything_is_written(tmp_path, pragmas):
    path = tmp_path / "other.sqlite3"
    _foreign(path, **pragmas)
    before = _fingerprint(path)
    with pytest.raises(StoreError, match="not changed"):
        Store(path)
    assert _fingerprint(path) == before  # bytes, time and permissions: untouched
    assert sorted(p.name for p in tmp_path.iterdir()) == ["other.sqlite3"]
    with sqlite3.connect(path) as connection:
        assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "delete"


def test_an_unrelated_file_in_write_ahead_mode_keeps_its_bytes(tmp_path):
    path = tmp_path / "other.sqlite3"
    _foreign(path, wal=True)
    before = hashlib.sha256(path.read_bytes()).hexdigest()
    with pytest.raises(StoreError, match="not a workflow database"):
        Store(path)
    assert hashlib.sha256(path.read_bytes()).hexdigest() == before
    assert sorted(p.name for p in tmp_path.iterdir()) == ["other.sqlite3"]  # no side file left


def test_a_file_put_in_place_while_the_store_is_open_is_refused_and_left_as_it_was(tmp_path):
    folder = tmp_path / "private"
    folder.mkdir(mode=0o700)
    path = folder / "db.sqlite3"
    store = Store(path)
    assert store.schema_version() == SCHEMA_VERSION
    other = tmp_path / "other.sqlite3"
    _foreign(other, mode=0o600)
    other.replace(path)  # another program, or a restore, while the preview runs
    for side in ("-wal", "-shm"):
        path.with_name(path.name + side).unlink(missing_ok=True)
    before = _fingerprint(path)
    for attempt in (store.schema_version, lambda: store.read(lambda _: None)):
        with pytest.raises(StoreError, match="not a workflow database"):
            attempt()
    assert _fingerprint(path) == before
    assert sorted(p.name for p in folder.iterdir()) == ["db.sqlite3"]  # no -wal, no -shm
    with sqlite3.connect(path) as connection:
        assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "delete"


def test_a_link_put_in_place_while_the_store_is_open_is_not_followed(tmp_path):
    folder = tmp_path / "private"
    folder.mkdir(mode=0o700)
    path = folder / "db.sqlite3"
    store = Store(path)
    target = tmp_path / "elsewhere.sqlite3"
    path.replace(target)
    for side in ("-wal", "-shm"):
        path.with_name(path.name + side).unlink(missing_ok=True)
    path.symlink_to(target)
    before = _fingerprint(target)
    with pytest.raises(StoreError, match="symbolic link"):
        store.schema_version()
    assert _fingerprint(target) == before


def test_a_damaged_file_is_refused_as_storage_not_as_a_crash(tmp_path):
    path = tmp_path / "db.sqlite3"
    path.write_bytes(b"this is not a database" * 64)
    path.chmod(0o600)
    before = _fingerprint(path)
    with pytest.raises(StoreError) as caught:
        Store(path)
    assert str(path) not in str(caught.value)
    assert _fingerprint(path) == before


def _version_1(path: Path, *, offset: int | None, task: bool = True) -> None:
    """A file as version 1 wrote it: its tables, user_version 1, no stamp, a clock offset."""
    with sqlite3.connect(path) as connection:
        for statement in workflow_store._statements(workflow_store.MIGRATIONS[0]):
            connection.execute(statement)
        connection.execute("PRAGMA user_version = 1")
        if offset is not None:
            connection.execute(
                "INSERT INTO workspace_meta (key, value) VALUES ('clock_offset_seconds', ?)",
                (str(offset),),
            )
        if task:
            connection.execute(
                "INSERT INTO tasks VALUES ('t', 'A', 'payment_resolution', 'proposed', NULL, NULL, "
                "'2026-12-02T09:00:00+00:00', '2026-12-02T09:00:00+00:00', '{}')"
            )
    path.chmod(0o600)


def test_a_version_1_file_keeps_its_effective_simulated_date(tmp_path):
    path = tmp_path / "db.sqlite3"
    machine = datetime(2026, 12, 5, 14, 0, tzinfo=UTC)
    offset = -3 * 86_400 - 5 * 3_600  # version 1 showed 2 December, 09:00
    _version_1(path, offset=offset)
    store = Store(path, now=lambda: machine)
    assert store.schema_version() == SCHEMA_VERSION
    with store.connection() as connection:
        meta = dict(connection.execute("SELECT key, value FROM workspace_meta").fetchall())
        assert connection.execute("PRAGMA application_id").fetchone()[0] == APPLICATION_ID
        assert connection.execute("SELECT COUNT(*) FROM tasks").fetchone()[0] == 1
    effective = machine + timedelta(seconds=offset)
    assert meta == {
        workflow_store.SIMULATED_DATE_KEY: "2026-12-02",
        workflow_store.CLOCK_LAST_KEY: effective.isoformat(),
        workflow_store.CLOCK_ORIGIN_KEY: workflow_store.CLOCK_FROM_V1,
    }
    # Opening it again, later, is a no-op: the date no longer follows the machine.
    Store(path, now=lambda: machine + timedelta(days=30))
    with store.connection() as connection:
        assert dict(connection.execute("SELECT key, value FROM workspace_meta").fetchall()) == meta


def test_an_empty_version_1_file_gets_no_date_until_the_scenario_gives_it_one(tmp_path):
    path = tmp_path / "db.sqlite3"
    _version_1(path, offset=None, task=False)
    store = Store(path)
    with store.connection() as connection:
        assert connection.execute("SELECT COUNT(*) FROM workspace_meta").fetchone()[0] == 0


def _everything(path: Path) -> dict[str, list[tuple]]:
    """Every row of the file, by table; the tasks without the columns of versions 3 and 4."""
    with contextlib.closing(sqlite3.connect(path)) as connection:
        found = {}
        for table in ("tasks", "task_events", "workspace_meta"):
            columns = [
                c[1]
                for c in connection.execute(f"PRAGMA table_info({table})")
                if c[1] not in {"next_call_on", "follows"}
            ]
            found[table] = connection.execute(
                f"SELECT {', '.join(columns)} FROM {table} ORDER BY rowid"
            ).fetchall()
    return found


def test_a_file_made_before_a_call_had_a_result_opens_and_shows_none(tmp_path):
    path = version_2_file(tmp_path / "wf" / "db.sqlite3")
    before = _everything(path)
    assert len(before["tasks"]) == 6 and len(before["task_events"]) > 6
    store = Store(path)
    service = workflow.WorkflowService(store)
    assert not service.ensure_scenario()
    assert store.schema_version() == SCHEMA_VERSION == 4
    assert _everything(path) == before  # not one old row is written again
    notes = set()
    for task in service.tasks(m3.TaskListQuery()).rows:
        detail = service.task(task.task_id)
        assert (task.next_call_on, detail.tries.count, detail.tries.last) == (None, 0, None)
        if task.completed is not None:
            assert task.completed.said is None
        for event in service.task_events(task.task_id, 1, 100).events:
            assert (event.result, event.said, event.next_call_on) == (None, None, None)
            notes.add(event.reason)
    # The notes that say how a call went are still notes, and nothing more.
    assert {"No answer. Call again on Thursday.", "We talked. They plan to stay."} <= notes


def test_an_old_task_in_progress_goes_on_with_a_call(tmp_path):
    service = workflow.WorkflowService(Store(version_2_file(tmp_path / "wf" / "db.sqlite3")))
    old = service.tasks(m3.TaskListQuery(status=("in_progress",))).rows[0]
    today = workflow.SCENARIO_TODAY
    call = m3.RecordCallRequest(result="no_answer", next_call_on=today)
    assert service.record_call(old.task_id, call).task.next_call_on == today
    talk = m3.RecordCallRequest(result="talked", said="plans_to_stay")
    assert service.record_call(old.task_id, talk).task.completed.said == "plans_to_stay"


def test_only_a_task_in_progress_can_hold_the_day_of_a_next_call(tmp_path):
    store = Store(version_2_file(tmp_path / "wf" / "db.sqlite3"))
    with store.connection() as connection:
        connection.execute(
            "UPDATE tasks SET next_call_on = '2026-11-05' WHERE status = 'in_progress'"
        )
        with pytest.raises(sqlite3.IntegrityError, match="CHECK"):
            connection.execute(
                "UPDATE tasks SET next_call_on = '2026-11-05' WHERE status = 'completed'"
            )


def test_a_file_made_before_a_talk_had_a_next_call_opens_and_follows_nothing(tmp_path):
    path = version_3_file(tmp_path / "wf" / "db.sqlite3")
    before = _everything(path)
    store = Store(path)
    service = workflow.WorkflowService(store)
    assert not service.ensure_scenario()
    assert store.schema_version() == SCHEMA_VERSION
    assert _everything(path) == before  # not one old row is written again
    rows = service.tasks(m3.TaskListQuery(page_size=100)).rows
    assert {row.follows for row in rows} == {None}
    # The calls recorded by the old code are read as they are: one asked to be called back.
    counts = service.task_counts()
    assert (counts.agreed, counts.overdue) == (1, 0)
    assert sorted(r.last_contact.result for r in rows if r.last_contact is not None) == [
        "call_back",
        "no_answer",
        "talked",
    ]


def test_a_talk_recorded_by_the_old_code_gets_a_next_call(tmp_path):
    path = version_3_file(tmp_path / "wf" / "db.sqlite3")
    service = workflow.WorkflowService(Store(path))
    talk = next(
        r
        for r in service.tasks(m3.TaskListQuery(status=("completed",))).rows
        if r.completed.said is not None
    )
    request = m3.PlanNextCallRequest(due_date=workflow.SCENARIO_TODAY)
    planned = service.plan_next_call(talk.task_id, request).task
    assert planned.follows == talk.task_id
    with (
        contextlib.closing(sqlite3.connect(path)) as connection,
        pytest.raises(sqlite3.IntegrityError),
    ):
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("UPDATE tasks SET follows = 'no-such-task'")


def test_recorded_facts_are_append_only_and_foreign_keys_hold(tmp_path):
    store = Store(tmp_path / "db.sqlite3")
    with store.connection() as connection:
        assert connection.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute(
                "INSERT INTO task_events (event_id, task_id, sequence, record) "
                "VALUES ('e', 'no-such-task', 1, '{}')"
            )
        connection.execute(
            "INSERT INTO outcomes (outcome_id, account_id, window_start, window_end, source_system, "
            "recorded_at, record) VALUES ('o1', 'A', '2026-01-01', '2026-02-01', 'manual_import', "
            "'x', '{}')"
        )
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute(
                "INSERT INTO outcomes (outcome_id, account_id, window_start, window_end, "
                "source_system, recorded_at, record) VALUES ('o2', 'A', '2026-01-01', "
                "'2026-02-01', 'manual_import', 'x', '{}')"
            )
        for statement in (
            "UPDATE outcomes SET record = '[]'",
            "DELETE FROM outcomes",
        ):
            with pytest.raises(sqlite3.IntegrityError, match="append-only"):
                connection.execute(statement)


def test_a_failed_write_keeps_nothing(tmp_path):
    store = Store(tmp_path / "db.sqlite3")

    def work(connection):
        connection.execute("INSERT INTO workspace_meta (key, value) VALUES ('a', '1')")
        raise RuntimeError("stop")

    with pytest.raises(RuntimeError):
        store.write(work)
    assert store.read(lambda c: c.execute("SELECT COUNT(*) FROM workspace_meta").fetchone()[0]) == 0


def test_reset_drops_every_record_in_one_transaction(tmp_path):
    store = Store(tmp_path / "db.sqlite3")
    store.write(
        lambda c: c.execute(
            "INSERT INTO outcomes (outcome_id, account_id, window_start, window_end, "
            "source_system, recorded_at, record) VALUES ('o', 'A', '2026-01-01', '2026-02-01', "
            "'manual_import', 'x', '{}')"
        )
    )

    def broken_seed(connection):
        raise RuntimeError("the seed failed")

    with pytest.raises(RuntimeError):
        store.reset(broken_seed)
    assert store.read(lambda c: c.execute("SELECT COUNT(*) FROM outcomes").fetchone()[0]) == 1
    store.reset()
    assert store.read(lambda c: c.execute("SELECT COUNT(*) FROM outcomes").fetchone()[0]) == 0
    assert store.schema_version() == SCHEMA_VERSION


# --- permissions ----------------------------------------------------------------------------


@pytest.mark.skipif(os.name != "posix", reason="POSIX permissions")
def test_an_existing_file_and_its_side_files_are_narrowed_to_owner_only(tmp_path):
    folder = tmp_path / "private"
    path = folder / "db.sqlite3"
    Store(path).write(lambda c: c.execute("INSERT INTO workspace_meta VALUES ('k', 'v')"))
    for candidate in (path, *workflow_store._side_files(path)):
        if candidate.exists():
            candidate.chmod(0o644)
    Store(path)
    for candidate in (path, *workflow_store._side_files(path)):
        if candidate.exists():
            assert stat.S_IMODE(candidate.stat().st_mode) == 0o600, candidate


@pytest.mark.skipif(os.name != "posix", reason="POSIX permissions")
def test_a_folder_others_can_open_is_refused_not_changed(tmp_path):
    folder = tmp_path / "shared"
    folder.mkdir(mode=0o755)
    folder.chmod(0o755)
    with pytest.raises(StoreError, match="0700"):
        Store(folder / "db.sqlite3")
    assert stat.S_IMODE(folder.stat().st_mode) == 0o755
    assert list(folder.iterdir()) == []


@pytest.mark.skipif(os.name != "posix", reason="POSIX permissions")
def test_the_default_folder_is_narrowed_to_owner_only(tmp_path, monkeypatch):
    folder = tmp_path / "v2-workflow"
    folder.mkdir(mode=0o755)
    folder.chmod(0o755)
    monkeypatch.setattr(workflow_store, "DEFAULT_DB_PATH", folder / "workflow.sqlite3")
    Store(folder / "workflow.sqlite3")
    assert stat.S_IMODE(folder.stat().st_mode) == 0o700


def test_a_side_file_that_is_a_link_is_refused(tmp_path):
    path = tmp_path / "db.sqlite3"
    Store(path)
    elsewhere = tmp_path / "elsewhere"
    elsewhere.write_bytes(b"")
    wal = path.with_name(path.name + "-wal")
    if wal.exists():
        wal.unlink()
    wal.symlink_to(elsewhere)
    with pytest.raises(StoreError, match="symbolic link"):
        Store(path)


# --- storage failures are reported as storage, and the store recovers -----------------------------


def test_a_lock_held_elsewhere_is_reported_busy_and_the_store_recovers(tmp_path, monkeypatch):
    monkeypatch.setattr(workflow_store, "BUSY_TIMEOUT_MS", 50)
    path = tmp_path / "db.sqlite3"
    store = Store(path)
    holder = sqlite3.connect(path, isolation_level=None)
    holder.execute("BEGIN EXCLUSIVE")
    try:
        with pytest.raises(StorageBusy):
            store.write(lambda c: c.execute("INSERT INTO workspace_meta VALUES ('k', 'v')"))
    finally:
        holder.execute("ROLLBACK")
        holder.close()
    store.write(lambda c: c.execute("INSERT INTO workspace_meta VALUES ('k', 'v')"))
    assert store.read(lambda c: c.execute("SELECT value FROM workspace_meta").fetchone()[0]) == "v"


def test_a_failed_write_is_rolled_back_whole_and_reported_without_a_path(tmp_path):
    path = tmp_path / "db.sqlite3"
    store = Store(path)

    def work(connection):
        connection.execute("INSERT INTO workspace_meta VALUES ('a', '1')")
        connection.execute("INSERT INTO no_such_table VALUES (1)")

    with pytest.raises(StoreError) as caught:
        store.write(work)
    assert str(path) not in str(caught.value) and "no_such_table" not in str(caught.value)
    assert store.read(lambda c: c.execute("SELECT COUNT(*) FROM workspace_meta").fetchone()[0]) == 0


def test_a_damaged_file_under_a_running_store_is_reported_and_recovers_when_restored(tmp_path):
    path = tmp_path / "db.sqlite3"
    store = Store(path)
    store.write(lambda c: c.execute("INSERT INTO workspace_meta VALUES ('k', 'v')"))
    with store.connection() as connection:
        connection.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    good = path.read_bytes()
    path.write_bytes(b"\x00garbage" * 512)
    with pytest.raises(StoreError):
        store.read(lambda c: c.execute("SELECT value FROM workspace_meta").fetchone())
    path.write_bytes(good)
    assert store.read(lambda c: c.execute("SELECT value FROM workspace_meta").fetchone()[0]) == "v"


def test_a_removed_file_is_reported_not_recreated_by_a_request(tmp_path):
    path = tmp_path / "db.sqlite3"
    store = Store(path)
    for candidate in (path, *workflow_store._side_files(path)):
        candidate.unlink(missing_ok=True)
    with pytest.raises(StoreError):
        store.read(lambda c: c.execute("SELECT 1").fetchone())
    assert not path.exists()


def test_concurrent_writers_each_keep_their_change(tmp_path):
    path = tmp_path / "db.sqlite3"
    Store(path)
    barrier = threading.Barrier(6)

    def write(n: int) -> None:
        store = Store(path)
        barrier.wait()
        store.write(lambda c: c.execute("INSERT INTO workspace_meta VALUES (?, 'v')", (str(n),)))

    threads = [threading.Thread(target=write, args=(n,)) for n in range(6)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    store = Store(path)
    assert store.read(lambda c: c.execute("SELECT COUNT(*) FROM workspace_meta").fetchone()[0]) == 6
