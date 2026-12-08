"""``make v2-preview-reset``: nothing without confirmation, nothing but the named file, all or nothing.

Every test names its own temporary file in ``CHURNSENSE_V2_WORKFLOW_DB``; the
preview's own file (``.local/v2-workflow``) is never opened, and one test checks
that it was not.
"""

from __future__ import annotations

import contextlib
import hashlib
import os
import re
import shlex
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest

from churnsense.workspace import action_schemas as m3
from churnsense.workspace import workflow, workflow_store
from tests.workflow_v1 import version_1_from_the_scenario as _version_1_from_the_scenario

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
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
    service = _service(path)
    service.ensure_scenario()
    proposed = service.tasks(m3.TaskListQuery(status=("proposed",))).rows[0]
    service.transition(
        proposed.task_id, m3.TransitionTaskRequest(to_status="dismissed", reason="Test.")
    )
    service.advance_clock(workflow.wf.AdvanceClockRequest(days=3))
    return service


def _state(path: Path) -> tuple[str, ...]:
    """The file and its side files, byte for byte, with their times."""
    found = []
    for candidate in (path, *workflow_store._side_files(path)):
        if candidate.exists():
            info = candidate.stat()
            digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
            found.append(f"{candidate.name}:{digest}:{info.st_mtime_ns}")
    return tuple(found)


def test_a_missing_file_is_reported_and_not_created(database, capsys):
    assert reset.main(["--confirm", str(database)]) == 1
    assert not database.exists() and not database.parent.exists()
    assert "nothing to reset" in capsys.readouterr().out


def test_the_dry_run_reads_without_changing_or_migrating_anything(database, capsys):
    service = _changed(database)
    before = _state(database)
    assert reset.main([]) == 2
    out = capsys.readouterr().out
    assert "Nothing was changed" in out
    assert f"CONFIRM={shlex.quote(str(database))}" in out
    assert "6 task(s)" in out
    assert _state(database) == before
    assert service.task_counts().dismissed == 2


def test_the_dry_run_of_a_version_1_file_does_not_migrate_it(database, capsys):
    database.parent.mkdir(mode=0o700)
    with contextlib.closing(sqlite3.connect(database)) as connection, connection:
        for statement in workflow_store._statements(workflow_store.MIGRATIONS[0]):
            connection.execute(statement)
        connection.execute("PRAGMA user_version = 1")
        connection.execute("PRAGMA journal_mode = DELETE")
    before = _state(database)
    assert reset.main([]) == 2
    assert "0 task(s)" in capsys.readouterr().out
    assert _state(database) == before
    with contextlib.closing(sqlite3.connect(database)) as connection, connection:
        assert connection.execute("PRAGMA user_version").fetchone()[0] == 1


@pytest.mark.parametrize("confirm", [None, "--confirm"])
def test_a_damaged_file_is_reported_in_one_line_and_left_alone(database, capsys, confirm):
    database.parent.mkdir(mode=0o700)
    database.write_bytes(b"not a database at all " * 100)
    before = _state(database)
    args = [] if confirm is None else [confirm, str(database)]
    assert reset.main(args) == 1
    out = capsys.readouterr()
    assert "cannot be reset" in out.out and "Nothing was changed" in out.out
    assert "Traceback" not in out.out + out.err
    assert len(out.out.strip().splitlines()) == 1
    assert _state(database) == before


def test_an_unrelated_database_is_never_reset(database, capsys):
    database.parent.mkdir(mode=0o700)
    with contextlib.closing(sqlite3.connect(database)) as connection, connection:
        connection.execute("CREATE TABLE notes (body TEXT)")
        connection.execute("INSERT INTO notes VALUES ('keep me')")
    before = _state(database)
    assert reset.main(["--confirm", str(database)]) == 1
    assert "not a workflow database" in capsys.readouterr().out
    assert _state(database) == before


@pytest.mark.parametrize("named", ["yes", "other.sqlite3"])
def test_a_confirmation_that_does_not_name_the_file_changes_nothing(database, capsys, named):
    service = _changed(database)
    before = _state(database)
    assert reset.main(["--confirm", named]) == 2
    out = capsys.readouterr().out
    assert "Nothing was changed" in out and str(database) in out
    assert _state(database) == before
    assert service.task_counts().dismissed == 2


def test_another_route_to_the_same_file_is_not_its_name(database, capsys):
    service = _changed(database)
    alias = database.parent.parent / "alias"
    alias.symlink_to(database.parent, target_is_directory=True)
    before = _state(database)
    assert reset.main(["--confirm", str(alias / database.name)]) == 2
    assert "Nothing was changed" in capsys.readouterr().out
    assert _state(database) == before
    assert service.task_counts().dismissed == 2


def test_naming_the_file_brings_the_scenario_and_its_date_back(database, capsys):
    service = _changed(database)
    assert service.task_counts().dismissed == 2
    assert reset.main(["--confirm", str(database)]) == 0
    out = capsys.readouterr().out
    assert f"resetting {database}" in out and "demo scenario again" in out
    assert out.index("resetting") < out.index("now holds")
    assert service.task_counts().dismissed == 1
    assert service.status().clock.today == workflow.SCENARIO_TODAY


def test_a_symbolic_link_is_not_followed(tmp_path, monkeypatch):
    real = tmp_path / "real.sqlite3"
    _changed(real)
    link = tmp_path / "link.sqlite3"
    link.symlink_to(real)
    monkeypatch.setenv(workflow_store.DB_ENV, str(link))
    assert reset.main(["--confirm", str(link)]) == 1
    assert _service(real).task_counts().dismissed == 2


def test_make_resets_the_file_the_running_preview_uses_and_no_other(tmp_path):
    """The target reads CHURNSENSE_V2_WORKFLOW_DB exactly as the preview does; the default
    file is never touched."""
    path = tmp_path / "w" / "workflow.sqlite3"
    service = _changed(path)
    default = workflow_store.DEFAULT_DB_PATH
    default_before = _state(default) if default.exists() else None
    env = {**os.environ, workflow_store.DB_ENV: str(path)}

    def make(*args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["make", "--no-print-directory", "v2-preview-reset", *args],
            cwd=ROOT,
            env=env,
            capture_output=True,
            text=True,
            check=False,
            timeout=120,
        )

    dry = make()
    assert str(path) in dry.stdout and "Nothing was changed" in dry.stdout
    assert service.task_counts().dismissed == 2
    assert "Nothing was changed" in make("CONFIRM=yes").stdout
    assert service.task_counts().dismissed == 2
    done = make(f"CONFIRM={path}")
    assert done.returncode == 0, done.stdout + done.stderr
    assert service.task_counts().dismissed == 1
    assert (_state(default) if default.exists() else None) == default_before


@pytest.mark.parametrize(
    "folder",
    ["plain", "with space", "it's", 'it\'s "quoted"', "costs $HOME and $(x)", "a,b (c) #d; e&f"],
    ids=["plain", "space", "apostrophe", "quotes", "dollar", "punctuation"],
)
def test_the_printed_command_resets_exactly_that_file_through_make(tmp_path, folder):
    """The dry run's command, pasted into a shell as printed, names the file exactly."""
    path = tmp_path / folder / "workflow.sqlite3"
    service = _changed(path)
    neighbour = tmp_path / "workflow.sqlite3"  # a file a mangled path could fall back to
    _changed(neighbour)
    neighbour_before = _state(neighbour)
    env = {**os.environ, workflow_store.DB_ENV: str(path)}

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

    dry = shell("make --no-print-directory v2-preview-reset")
    printed = [line.strip() for line in dry.stdout.splitlines() if "CONFIRM=" in line]
    assert printed == [f"make v2-preview-reset {reset.confirm_argument(path)}"], dry.stdout
    assert service.task_counts().dismissed == 2
    done = shell(printed[0].replace("make ", "make --no-print-directory ", 1))
    assert done.returncode == 0, done.stdout + done.stderr
    assert f"resetting {path} " in done.stdout
    assert service.task_counts().dismissed == 1
    assert _state(neighbour) == neighbour_before


def test_only_the_reset_target_runs_it():
    makefile = (ROOT / "Makefile").read_text(encoding="utf-8")
    callers = [line for line in makefile.splitlines() if "v2_workflow_reset.py" in line]
    assert len(callers) == 1 and '$(if $(CONFIRM),--confirm "$$CONFIRM",)' in callers[0]
    targets = re.findall(r"^([\w-]+):[^\n]*\n((?:\t[^\n]*\n)*)", makefile, re.MULTILINE)
    assert [n for n, body in targets if "v2-preview-reset" in body] == []
    assert [n for n, body in targets if "v2_workflow_reset" in body] == ["v2-preview-reset"]


# --- a version 1 file: migrated to a stale date, recovered only by the confirmed reset ---------


def _refused(call) -> str:
    with pytest.raises(workflow.WorkflowError) as caught:
        call()
    return caught.value.code


def test_a_version_1_file_opens_stale_stays_readable_and_only_the_confirmed_reset_recovers(
    database, capsys
):
    from datetime import UTC, date, datetime, timedelta

    from churnsense.workspace import action_playbooks as playbooks
    from churnsense.workspace import experiment_schemas as ex
    from churnsense.workspace import risk, synthetic

    held = _version_1_from_the_scenario(database, offset_seconds=0)
    machine = datetime(2026, 12, 5, 14, 0, tzinfo=UTC)  # what version 1 showed: the machine's day

    # 1. Migrated on open, to the date it showed then: 35 days after the evidence, so stale.
    service = workflow.WorkflowService(workflow_store.Store(database, now=lambda: machine))
    assert service.ensure_scenario() is False  # an existing file is never re-seeded
    status = service.status()
    assert status.schema_version == workflow_store.SCHEMA_VERSION
    assert status.clock.today == date(2026, 12, 5)
    assert status.clock_origin == "migrated_from_v1"
    assert (status.evidence.as_of_date, status.evidence.age_days) == (date(2026, 10, 31), 35)
    assert status.evidence.stale

    # 2. Every record is still there and readable.
    with contextlib.closing(sqlite3.connect(database)) as connection, connection:
        for table, count in held.items():
            assert connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == count
    assert service.task_counts().total == held["tasks"]
    pilot = service.experiments().experiments[0].definition
    analysis = service.analyze(pilot.experiment_id, 1, date(2026, 11, 30))
    assert analysis.control.assigned + analysis.treatment.assigned == held["assignments"]

    # 3. Nothing new is based on the stale evidence: no task, no enrollment.
    account, match = next(
        (a, m[0])
        for a in synthetic.iter_accounts()
        if (m := playbooks.applicable(risk.assess(a.latest, a.snapshots[:-1])))
    )
    request = m3.CreateTaskRequest(
        account_id=account.account_id, playbook_id=match.playbook.playbook_id
    )
    assert _refused(lambda: service.propose(request)) == "stale_assessment"
    design = ex.CreateExperimentRequest(
        name="After the migration",
        objective="Describe logo retention by arm.",
        hypothesis="The two arms show different logo retention.",
        arms=(
            ex.ArmDesign(arm="control", allocation_percent=50, description="As usual."),
            ex.ArmDesign(arm="treatment", allocation_percent=50, description="A check-in."),
        ),
        enrollment_start=date(2026, 12, 5),
        enrollment_end=date(2026, 12, 11),
        outcome_window_days=30,
    )
    later = service.create_experiment(design).versions[-1].definition
    eligible = service.eligible_accounts(later.experiment_id, 1, 1, 10)
    assert eligible.rows == () and eligible.excluded.stale_assessment > 0
    enroll = workflow.wf.EnrollAccountsRequest(account_ids=(account.account_id,))
    assert _refused(lambda: service.enroll(later.experiment_id, 1, enroll)) == "stale_assessment"

    # 4. The date is never rewritten to make the evidence fresh: not by time, not by a reopen.
    reopened = workflow.WorkflowService(
        workflow_store.Store(database, now=lambda: machine + timedelta(days=90))
    )
    assert reopened.status().clock.today == date(2026, 12, 5)
    assert reopened.status().evidence.stale

    # 5. A dry run changes nothing; the confirmed reset brings the scenario back, fresh.
    before = _state(database)
    assert reset.main([]) == 2
    assert _state(database) == before
    capsys.readouterr()
    assert reset.main(["--confirm", str(database)]) == 0
    recovered = _service(database).status()
    assert recovered.clock.today == workflow.SCENARIO_TODAY
    assert recovered.clock_origin == "scenario"
    assert not recovered.evidence.stale and recovered.evidence.age_days == 0
    assert _service(database).propose(request).task.status == "proposed"


def test_an_unknown_clock_origin_in_the_file_is_a_storage_error_not_a_guess(database):
    database.parent.mkdir(mode=0o700)
    service = _service(database)
    service.ensure_scenario()
    with contextlib.closing(sqlite3.connect(database)) as connection, connection:
        connection.execute(
            "INSERT INTO workspace_meta (key, value) VALUES (?, 'edited by hand')",
            (workflow_store.CLOCK_ORIGIN_KEY,),
        )
    with pytest.raises(workflow_store.StoreError) as caught:
        service.status()
    assert str(database) not in str(caught.value)
