"""``make v2-preview-backup`` / ``v2-preview-restore`` and the copy the reset keeps first.

A copy is whole or absent; a restore keeps the state it replaces; nothing is dropped
before it is kept. Every test uses its own temporary file in ``CHURNSENSE_V2_WORKFLOW_DB``.
"""

from __future__ import annotations

import contextlib
import os
import re
import sqlite3
import stat
import subprocess
import sys
from datetime import timedelta
from pathlib import Path

import pytest

from churnsense.workspace import action_schemas as m3
from churnsense.workspace import workflow, workflow_store
from tests.workflow_v1 import version_1_from_the_scenario

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import v2_workflow_backup as backup_cli  # noqa: E402
import v2_workflow_reset as reset  # noqa: E402

sys.path.pop(0)


@pytest.fixture
def database(tmp_path, monkeypatch) -> Path:
    path = tmp_path / "w" / "workflow.sqlite3"
    monkeypatch.setenv(workflow_store.DB_ENV, str(path))
    return path


def _service(path: Path) -> workflow.WorkflowService:
    return workflow.WorkflowService(workflow_store.Store(path))


def _changed(path: Path) -> workflow.WorkflowService:
    """The scenario with one task dismissed by hand and the date moved three days."""
    service = _service(path)
    service.ensure_scenario()
    proposed = service.tasks(m3.TaskListQuery(status=("proposed",))).rows[0]
    service.transition(
        proposed.task_id, m3.TransitionTaskRequest(to_status="dismissed", reason="Test.")
    )
    service.advance_clock(workflow.wf.AdvanceClockRequest(days=3))
    return service


def _mode(path: Path) -> int:
    return stat.S_IMODE(path.stat().st_mode)


def _rows(path: Path) -> dict[str, list[tuple]]:
    """Every row of every table, read without changing the file: none of a table that an older
    version does not have."""
    uri = f"{path.as_uri()}?mode=ro"
    with contextlib.closing(sqlite3.connect(uri, uri=True)) as connection, connection:
        there = {r[0] for r in connection.execute("SELECT name FROM sqlite_master")}
        return {
            table: sorted(connection.execute(f"SELECT * FROM {table}").fetchall(), key=repr)
            if table in there
            else []
            for table in workflow_store._TABLES
        }


# --- the copy ------------------------------------------------------------------------------


def test_a_copy_holds_every_row_owner_only_and_the_file_is_unchanged(database):
    _changed(database)
    rows = _rows(database)
    copy, held = workflow_store.backup(database)
    assert copy.parent == workflow_store.backup_folder(database) == database.parent / "backups"
    assert (_mode(copy), _mode(copy.parent)) == (0o600, 0o700)
    assert _rows(copy) == rows == _rows(database)  # every row, the audit history included
    assert held == workflow_store.holdings(copy) == workflow_store.holdings(database)
    assert held.tasks and held.events and held.outcomes and held.assignments
    assert held.experiment_versions >= held.experiments == 1
    assert workflow_store.backups(database) == [copy]
    with contextlib.closing(sqlite3.connect(copy)) as connection, connection:
        assert connection.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "delete"


def test_copies_are_listed_newest_first_and_never_overwrite_one_another(database):
    _changed(database)
    clock = iter(workflow.SCENARIO_RECORDED + timedelta(seconds=s) for s in (5, 1, 9))
    made = [workflow_store.backup(database, now=lambda: next(clock))[0] for _ in range(3)]
    assert len(set(made)) == 3
    assert workflow_store.backups(database) == sorted(made, reverse=True)
    same = workflow.SCENARIO_RECORDED + timedelta(seconds=9)
    with pytest.raises(workflow_store.StoreError):
        workflow_store.backup(database, now=lambda: same)  # the name exists: refused
    assert len(workflow_store.backups(database)) == 3


def test_a_version_1_file_is_copied_as_it_is_never_migrated(database):
    version_1_from_the_scenario(database, offset_seconds=0)
    copy, _ = workflow_store.backup(database)
    for path in (database, copy):
        assert workflow_store.inspect(path) == workflow_store.Identity(1, stamped=False)


@pytest.mark.parametrize("kind", ["foreign", "damaged"])
def test_no_copy_is_made_of_a_file_that_is_not_a_workflow_database(database, kind):
    database.parent.mkdir(mode=0o700)
    if kind == "foreign":
        with contextlib.closing(sqlite3.connect(database)) as connection, connection:
            connection.execute("CREATE TABLE notes (body TEXT)")
    else:
        database.write_bytes(b"not a database at all" * 100)
    with pytest.raises(workflow_store.StoreError):
        workflow_store.backup(database)
    assert list(workflow_store.backup_folder(database).iterdir()) == []


def test_a_copy_that_fails_its_check_is_removed(database, monkeypatch):
    _changed(database)
    real = workflow_store._holdings
    calls = iter(range(10))

    def counted(connection):
        found = real(connection)
        return found if next(calls) == 0 else workflow_store.Holdings(found.header, 0, *([0] * 6))

    monkeypatch.setattr(workflow_store, "_holdings", counted)
    with pytest.raises(workflow_store.StoreError, match="does not hold"):
        workflow_store.backup(database)
    assert list(workflow_store.backup_folder(database).iterdir()) == []


@pytest.mark.parametrize("shape", ["link", "open folder"])
def test_a_backup_folder_that_is_a_link_or_open_to_others_is_refused(database, tmp_path, shape):
    _changed(database)
    folder = workflow_store.backup_folder(database)
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir(mode=0o700)
    if shape == "link":
        folder.symlink_to(elsewhere)
    else:
        folder.mkdir(mode=0o755)
        folder.chmod(0o755)
    with pytest.raises(workflow_store.StoreError):
        workflow_store.backup(database)
    assert list(elsewhere.iterdir()) == []
    if shape == "open folder":
        assert list(folder.iterdir()) == []


# --- the reset keeps a copy first ----------------------------------------------------------


def test_the_confirmed_reset_keeps_a_whole_copy_before_dropping_anything(database, capsys):
    _changed(database)
    rows = _rows(database)
    assert reset.main([]) == 2
    assert workflow_store.backups(database) == []  # the dry run keeps nothing either
    assert "backups" in capsys.readouterr().out
    assert reset.main(["--confirm", str(database)]) == 0
    out = capsys.readouterr().out
    [copy] = workflow_store.backups(database)
    assert out.index(str(copy)) < out.index("resetting") < out.index("now holds")
    assert _rows(copy) == rows
    assert _service(database).task_counts().dismissed == 1  # the scenario again


def test_no_copy_means_no_reset(database, capsys, tmp_path):
    service = _changed(database)
    rows = _rows(database)
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir(mode=0o700)
    workflow_store.backup_folder(database).symlink_to(elsewhere)
    assert reset.main(["--confirm", str(database)]) == 1
    assert "no copy could be kept" in capsys.readouterr().out
    assert _rows(database) == rows
    assert service.task_counts().dismissed == 2


# --- the restore ---------------------------------------------------------------------------


def test_a_restore_brings_every_row_back_with_its_own_dates_and_keeps_what_it_replaced(
    database, capsys
):
    service = _changed(database)  # also the running preview: it reads the file per request
    rows = _rows(database)
    today = service.status().clock.today
    assert reset.main(["--confirm", str(database)]) == 0
    [copy] = workflow_store.backups(database)
    reset_rows = _rows(database)
    assert service.task_counts().dismissed == 1

    assert backup_cli.main(["--restore", str(copy)]) == 2  # says what it would do
    assert _rows(database) == reset_rows
    assert backup_cli.main(["--restore", str(copy), "--confirm", str(database)]) == 0
    assert "still expired" in capsys.readouterr().out
    assert _rows(database) == rows
    assert service.task_counts().dismissed == 2
    assert service.status().clock.today == today  # never moved to make anything look fresh
    kept = [c for c in workflow_store.backups(database) if c != copy]
    assert len(kept) == 1 and _rows(kept[0]) == reset_rows


def _in_order(path: Path) -> dict[str, list[tuple]]:
    """Every row of every table with its rowid, in the order it was written."""
    uri = f"{path.as_uri()}?mode=ro"
    with contextlib.closing(sqlite3.connect(uri, uri=True)) as connection, connection:
        return {
            table: connection.execute(f"SELECT rowid, * FROM {table} ORDER BY rowid").fetchall()
            for table in workflow_store._TABLES
        }


def test_the_restore_keeps_its_copy_under_its_write_lock(database, monkeypatch):
    """No write can land between the restore's copy of the current file and its replacement:
    the kept copy is exactly what the restore replaces, and a writer waits for it."""
    service = _changed(database)
    copy, _ = workflow_store.backup(database)
    service.reset_scenario()
    replaced = _rows(database)
    real_backup = workflow_store.backup
    tried: list[str] = []

    def backup_while_a_writer_tries(path, **kwargs):
        writer = sqlite3.connect(path, timeout=0.2)
        try:
            writer.execute("BEGIN IMMEDIATE")
            tried.append("wrote")  # the lock was free: the restore did not hold it
        except sqlite3.OperationalError as exc:
            tried.append(str(exc))
        finally:
            writer.close()
        return real_backup(path, **kwargs)

    monkeypatch.setattr(workflow_store, "backup", backup_while_a_writer_tries)
    kept, _ = workflow_store.restore(copy, database)
    assert tried == ["database is locked"]
    assert kept is not None and _rows(kept) == replaced


def test_a_restore_keeps_every_record_in_the_order_it_was_written(database):
    _changed(database)
    copy, _ = workflow_store.backup(database)
    written = _in_order(copy)
    _service(database).reset_scenario()
    workflow_store.restore(copy, database)
    assert _in_order(database) == written
    assert written["outcomes"] and written["task_events"]


def test_a_restored_version_1_copy_is_migrated_as_the_preview_would(database):
    version_1_from_the_scenario(database, offset_seconds=0)
    copy, held = workflow_store.backup(database)
    _service(database).reset_scenario()
    workflow_store.restore(copy, database)
    assert workflow_store.inspect(database).schema_version == workflow_store.SCHEMA_VERSION
    restored = _service(database)
    assert restored.status().clock_origin == "migrated_from_v1"
    assert workflow_store.holdings(database).tasks == held.tasks


@pytest.mark.parametrize("kind", ["foreign", "damaged", "missing"])
def test_a_copy_that_is_not_a_workflow_database_is_never_restored(database, tmp_path, capsys, kind):
    _changed(database)
    rows = _rows(database)
    copy = tmp_path / "copy.sqlite3"
    if kind == "foreign":
        with contextlib.closing(sqlite3.connect(copy)) as connection, connection:
            connection.execute("CREATE TABLE notes (body TEXT)")
    elif kind == "damaged":
        copy.write_bytes(b"not a database at all" * 100)
    assert backup_cli.main(["--restore", str(copy), "--confirm", str(database)]) == 1
    assert "Nothing was changed" in capsys.readouterr().out
    assert _rows(database) == rows
    assert workflow_store.backups(database) == []


def test_the_current_file_is_never_replaced_unless_it_is_a_workflow_database(database, tmp_path):
    _changed(database)
    copy, _ = workflow_store.backup(database)
    other = tmp_path / "other" / "notes.sqlite3"
    other.parent.mkdir(mode=0o700)
    with contextlib.closing(sqlite3.connect(other)) as connection, connection:
        connection.execute("CREATE TABLE notes (body TEXT)")
    before = other.read_bytes()
    with pytest.raises(workflow_store.StoreError):
        workflow_store.restore(copy, other)
    assert other.read_bytes() == before


@pytest.mark.parametrize("named", ["yes", "../workflow.sqlite3", "other.sqlite3"])
def test_a_restore_whose_confirmation_does_not_name_the_file_changes_nothing(
    database, capsys, named
):
    _changed(database)
    copy, _ = workflow_store.backup(database)
    _service(database).reset_scenario()
    rows = _rows(database)
    assert backup_cli.main(["--restore", str(copy), "--confirm", named]) == 2
    assert "Nothing was changed" in capsys.readouterr().out
    assert _rows(database) == rows
    assert workflow_store.backups(database) == [copy]


def test_confirm_without_restore_is_refused(database):
    _changed(database)
    assert backup_cli.main(["--confirm", str(database)]) == 2
    assert workflow_store.backups(database) == []


# --- through make ---------------------------------------------------------------------------


@pytest.mark.parametrize("folder", ["plain", 'it\'s "quoted" $HOME'], ids=["plain", "quoted"])
def test_make_backs_up_lists_and_restores_exactly_the_named_files(tmp_path, folder):
    path = tmp_path / folder / "workflow.sqlite3"
    service = _changed(path)
    rows = _rows(path)
    env = {**os.environ, workflow_store.DB_ENV: str(path)}
    default = workflow_store.DEFAULT_DB_PATH
    default_before = default.read_bytes() if default.exists() else None

    def shell(command: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["/bin/sh", "-c", command],
            cwd=ROOT,
            env=env,
            capture_output=True,
            text=True,
            check=False,
            timeout=120,
        )

    made = shell("make --no-print-directory v2-preview-backup")
    assert made.returncode == 0, made.stdout + made.stderr
    [copy] = workflow_store.backups(path)
    service.reset_scenario()
    listed = shell("make --no-print-directory v2-preview-restore")
    assert listed.returncode == 0 and copy.name in listed.stdout
    dry = shell(
        f"make --no-print-directory v2-preview-restore {reset.confirm_argument(copy, 'COPY')}"
    )
    printed = [line.strip() for line in dry.stdout.splitlines() if "CONFIRM=" in line]
    assert dry.returncode == 2 and len(printed) == 1, dry.stdout
    done = shell(printed[0].replace("make ", "make --no-print-directory ", 1))
    assert done.returncode == 0, done.stdout + done.stderr
    assert _rows(path) == rows
    assert (default.read_bytes() if default.exists() else None) == default_before


# --- what the review asked for -------------------------------------------------------------


@pytest.mark.parametrize("kind", ["zero bytes", "empty database"])
def test_an_empty_copy_is_never_restored_over_the_records(database, tmp_path, capsys, kind):
    _changed(database)
    rows = _rows(database)
    copy = tmp_path / "empty.sqlite3"
    if kind == "zero bytes":
        copy.touch()
    else:
        sqlite3.connect(copy).close()
    with pytest.raises(workflow_store.StoreError, match="no workflow data"):
        workflow_store.restore(copy, database)
    assert backup_cli.main(["--restore", str(copy)]) == 1
    assert backup_cli.main(["--restore", str(copy), "--confirm", str(database)]) == 1
    assert "holds no workflow data" in capsys.readouterr().out
    assert _rows(database) == rows
    assert workflow_store.backups(database) == []
    assert [p.name for p in workflow_store.backup_folder(database).iterdir()] == []


def test_the_file_itself_is_never_its_own_copy(database):
    _changed(database)
    rows = _rows(database)
    for named in (database, database.parent / "." / database.name):
        with pytest.raises(workflow_store.StoreError, match="itself"):
            workflow_store.restore(named, database)
    assert _rows(database) == rows
    assert workflow_store.backups(database) == []


def test_a_missing_file_is_restored_from_a_copy_with_nothing_to_keep(database, capsys):
    _changed(database)
    rows = _rows(database)
    copy, _ = workflow_store.backup(database)
    for side in (database, *workflow_store._side_files(database)):
        side.unlink(missing_ok=True)
    assert backup_cli.main(["--restore", str(copy), "--confirm", str(database)]) == 0
    assert "nothing needed keeping" in capsys.readouterr().out
    assert _rows(database) == rows
    assert _mode(database) == 0o600
    assert workflow_store.backups(database) == [copy]


def test_a_damaged_current_file_is_refused_and_left_as_it_is(database, tmp_path):
    _changed(database)
    copy, _ = workflow_store.backup(database)
    for side in workflow_store._side_files(database):
        side.unlink(missing_ok=True)
    database.write_bytes(b"damaged" * 1000)
    with pytest.raises(workflow_store.StoreError):
        workflow_store.restore(copy, database)
    assert database.read_bytes() == b"damaged" * 1000
    assert workflow_store.backups(database) == [copy]


def test_a_restore_whose_result_does_not_match_keeps_the_replaced_state(database, monkeypatch):
    _changed(database)
    copy, _ = workflow_store.backup(database)
    _service(database).reset_scenario()
    reset_rows = _rows(database)
    real = workflow_store._whole

    def checked(path):
        found = real(path)
        if path == database.absolute():
            return workflow_store.Holdings(found.header, *([0] * 7))
        return found

    monkeypatch.setattr(workflow_store, "_whole", checked)
    with pytest.raises(workflow_store.StoreError, match="replaced state is kept"):
        workflow_store.restore(copy, database)
    kept = [c for c in workflow_store.backups(database) if c != copy]
    assert len(kept) == 1 and _rows(kept[0]) == reset_rows


def test_no_staging_file_is_left_behind_and_none_is_listed(database, tmp_path):
    _changed(database)
    copy, _ = workflow_store.backup(database)
    workflow_store.restore(copy, database)
    bad = tmp_path / "bad.sqlite3"
    bad.write_bytes(b"x" * 4096)
    with pytest.raises(workflow_store.StoreError):
        workflow_store.restore(bad, database)
    names = sorted(p.name for p in workflow_store.backup_folder(database).iterdir())
    assert all(name.startswith("workflow-") and name.endswith(".sqlite3") for name in names)
    assert len(names) == 2


def test_no_copy_of_a_missing_file_creates_any_folder(tmp_path):
    missing = tmp_path / "absent" / "workflow.sqlite3"
    with pytest.raises(workflow_store.StoreError):
        workflow_store.backup(missing)
    assert not (tmp_path / "absent").exists()


def test_copies_of_a_file_whose_name_has_glob_characters_are_listed(tmp_path):
    path = tmp_path / "w" / "my[1]*.sqlite3"
    _changed(path)
    copy, _ = workflow_store.backup(path)
    assert workflow_store.backups(path) == [copy]


def test_confirm_with_the_list_is_refused(database, capsys):
    _changed(database)
    assert backup_cli.main(["--list", "--confirm", str(database)]) == 2
    assert "CONFIRM needs COPY" in capsys.readouterr().out


def test_the_list_says_how_much_the_copies_take(database, capsys):
    _changed(database)
    workflow_store.backup(database)
    assert backup_cli.main(["--list"]) == 0
    out = capsys.readouterr().out
    assert re.search(r"1 kept copy, \d+\.\d MB in .*None is ever deleted for you, the newest", out)


def test_every_new_copy_says_how_many_are_kept_and_none_is_ever_removed(database, capsys):
    """Retention: copies are kept until a person deletes one; the newest is never touched."""
    _changed(database)
    made = []
    for _ in range(3):
        assert backup_cli.main([]) == 0
        made.append(workflow_store.backups(database)[0])
    kept = workflow_store.backups(database)
    assert set(made) <= set(kept)
    usage = workflow_store.backup_usage(database)
    assert usage.copies == len(kept) >= 3
    assert usage.size_bytes == sum(c.stat().st_size for c in kept)
    out = capsys.readouterr().out
    assert f"{usage.copies} kept copies" in out
    assert "None is ever deleted for you" in out
    assert reset.main(["--confirm", str(database)]) == 0  # keeps one more, removes none
    after_reset = workflow_store.backups(database)
    assert set(kept) < set(after_reset) and len(after_reset) == len(kept) + 1
    assert "none is ever deleted for you" in capsys.readouterr().out
    # a person may delete a copy by hand; the rest, the newest included, still restore
    after_reset[-1].unlink()
    workflow_store.restore(after_reset[0], database)  # keeps the replaced state too
    assert workflow_store.backup_usage(database).copies == len(after_reset)


def test_a_restored_version_1_copy_changes_only_the_clock_and_never_freshens_evidence(database):
    """Restoring a version 1 copy writes the simulated clock (it kept none) and nothing else:
    every record, every task, audit, outcome and experiment date, stays exactly as copied, and
    the M2 evidence keeps its own date, so it is only ever as old or older, never fresher."""
    from datetime import UTC, date, datetime

    from churnsense.workspace import synthetic

    version_1_from_the_scenario(database, offset_seconds=3 * 86_400)  # v1 had moved 3 days
    copy, _ = workflow_store.backup(database)
    copied = _rows(copy)
    _service(database).reset_scenario()
    for restored_at, shown in (
        (datetime(2026, 11, 2, 9, 0, tzinfo=UTC), date(2026, 11, 5)),
        (datetime(2026, 12, 20, 9, 0, tzinfo=UTC), date(2026, 12, 23)),
    ):
        workflow_store.restore(copy, database, now=lambda at=restored_at: at)
        restored = _rows(database)
        for table in workflow_store._TABLES:
            if table == "tasks":  # one column each of versions 3 and 4, empty on every old task
                assert restored[table] == [(*row, None, None) for row in copied[table]]
            elif table != "workspace_meta":
                assert restored[table] == copied[table], table
        meta_before = dict(copied["workspace_meta"])
        meta_after = dict(restored["workspace_meta"])
        changed = {
            k
            for k in meta_before.keys() | meta_after.keys()
            if meta_before.get(k) != meta_after.get(k)
        }
        assert changed == {
            "clock_offset_seconds",  # the version 1 key, replaced by the three below
            workflow_store.SIMULATED_DATE_KEY,
            workflow_store.CLOCK_LAST_KEY,
            workflow_store.CLOCK_ORIGIN_KEY,
        }
        status = _service(database).status()
        assert status.clock.today == shown
        assert status.clock_origin == "migrated_from_v1"
        assert status.evidence.as_of_date == synthetic.DEFAULT_AS_OF == date(2026, 10, 31)
        assert status.evidence.age_days == (shown - synthetic.DEFAULT_AS_OF).days
        assert status.evidence.stale == (status.evidence.age_days > 30)


@pytest.mark.parametrize("named", ["", "  ", "folder", "link", "missing.sqlite3"])
def test_a_copy_that_is_not_one_file_is_refused_by_name(database, tmp_path, capsys, named):
    _changed(database)
    before = _rows(database)
    (tmp_path / "folder").mkdir()
    workflow_store.backup(database)
    (tmp_path / "link").symlink_to(workflow_store.backups(database)[0])
    argument = named if not named.strip() else str(tmp_path / named)
    assert backup_cli.main(["--restore", argument, "--confirm", str(database)]) == 1
    assert "is not a kept copy: name one file" in capsys.readouterr().out
    assert _rows(database) == before


def test_a_copy_named_as_the_list_prints_it_is_found_in_the_backups(database, capsys, monkeypatch):
    service = _changed(database)
    copy, held = workflow_store.backup(database)
    service.reset_scenario()
    monkeypatch.chdir(database.parent.parent)  # anywhere but the backups folder
    assert backup_cli.main(["--list"]) == 0
    assert f"  {copy.name}\n" in capsys.readouterr().out
    assert backup_cli.main(["--restore", copy.name, "--confirm", str(database)]) == 0
    assert workflow_store.holdings(database) == held
    # a name that is no kept copy is still refused, and so is a name with a folder part
    assert backup_cli.main(["--restore", "workflow-none.sqlite3", "--confirm", str(database)]) == 1
    assert backup_cli.main(["--restore", f"x/{copy.name}", "--confirm", str(database)]) == 1


def test_a_copy_with_no_task_outcome_or_experiment_is_never_restored(database, tmp_path, capsys):
    """An empty workspace holds nothing to put back; the preview would seed it on its start."""
    _changed(database)
    before = _rows(database)
    empty = tmp_path / "empty" / "workflow.sqlite3"
    empty.parent.mkdir(mode=0o700)
    workflow_store.Store(empty)  # this application's file, current schema, no records
    copy, held = workflow_store.backup(empty)
    assert held.empty and held.header.schema_version == workflow_store.SCHEMA_VERSION
    with pytest.raises(workflow_store.StoreError, match="no task, outcome or experiment"):
        workflow_store.restore(copy, database)
    assert backup_cli.main(["--restore", str(copy)]) == 1  # the dry run says so too
    assert backup_cli.main(["--restore", str(copy), "--confirm", str(database)]) == 1
    assert "holds no workflow data (no task, outcome or experiment)" in capsys.readouterr().out
    assert _rows(database) == before


def test_the_reset_keeps_its_copy_under_its_write_lock(database, capsys, monkeypatch):
    """No write can land between the reset's copy and its drop: the copy is exactly what goes."""
    _changed(database)
    real_backup = workflow_store.backup
    tried: list[str] = []

    def backup_while_a_writer_tries(path, **kwargs):
        writer = sqlite3.connect(path, timeout=0.2)
        try:
            writer.execute("BEGIN IMMEDIATE")
            tried.append("wrote")  # the lock was free: the reset did not hold it
        except sqlite3.OperationalError as exc:
            tried.append(str(exc))
        finally:
            writer.close()
        return real_backup(path, **kwargs)

    monkeypatch.setattr(workflow_store, "backup", backup_while_a_writer_tries)
    held = workflow_store.holdings(database)
    assert reset.main(["--confirm", str(database)]) == 0
    assert tried == ["database is locked"]
    kept = workflow_store.backups(database)[0]
    assert workflow_store.holdings(kept).describe() == held.describe()
    assert f"kept a copy of {held.describe()}" in capsys.readouterr().out


def test_a_reset_whose_copy_fails_drops_nothing_even_inside_its_transaction(database, monkeypatch):
    _changed(database)
    before = _rows(database)

    def fails(path, **kwargs):
        raise workflow_store.StoreError("the disk is full")

    monkeypatch.setattr(workflow_store, "backup", fails)
    with pytest.raises(workflow_store.StoreError, match="the disk is full"):
        _service(database).reset_scenario(lambda: workflow_store.backup(database))
    assert _rows(database) == before


@pytest.mark.parametrize("version", [2, 3, 4])
def test_an_older_copy_is_kept_as_it_is_and_restored_as_todays_version(tmp_path, version):
    """The way back that is made before the new code opens a file (make v2-preview-backup)."""
    from tests.workflow_v2 import version_2_file
    from tests.workflow_v3 import version_3_file
    from tests.workflow_v4 import version_4_file

    make = {2: version_2_file, 3: version_3_file, 4: version_4_file}[version]
    path = make(tmp_path / "wf" / "workflow.sqlite3")
    copy, held = workflow_store.backup(path)
    assert workflow_store.inspect(copy).schema_version == held.header.schema_version == version
    workflow_store.Store(path)
    assert workflow_store.inspect(path).schema_version == workflow_store.SCHEMA_VERSION
    assert workflow_store.inspect(copy).schema_version == version
    workflow_store.restore(copy, path)
    restored = workflow_store.holdings(path)
    assert restored.header.schema_version == workflow_store.SCHEMA_VERSION
    assert restored.describe() == held.describe()


def test_a_restored_file_keeps_which_talk_a_task_follows(tmp_path):
    from churnsense.workspace import action_schemas as m3
    from tests.workflow_v3 import version_3_file

    path = version_3_file(tmp_path / "wf" / "workflow.sqlite3")
    service = _service(path)
    talk = next(
        r
        for r in service.tasks(m3.TaskListQuery(status=("completed",))).rows
        if r.completed.said is not None
    )
    planned = service.plan_next_call(
        talk.task_id, m3.PlanNextCallRequest(due_date=service.status().clock.today)
    ).task
    copy, _ = workflow_store.backup(path)
    service.reset_scenario()
    workflow_store.restore(copy, path)
    assert _service(path).task(planned.task_id).task == planned
