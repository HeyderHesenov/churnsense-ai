"""The local workflow preview's service: M3's tasks and M4's outcomes and experiments, operational.

Every test runs on its own temporary SQLite file (``tmp_path``) with a seeded
random source: never the preview's own database. Time moves only as the preview
moves it, through ``advance_clock``: the service never reads the machine's clock. The contracts'
rules are tested where they live (``test_workspace_action_center``,
``test_workspace_retention_impact``, ``test_workspace_experiments``); here, that the
service applies them to stored state, derives what only the server may derive,
writes all of a change or none of it, and infers nothing.
"""

from __future__ import annotations

import ast
import contextlib
import dataclasses
import functools
import inspect
import itertools
import random
import sqlite3
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from churnsense.workspace import action_playbooks as playbooks
from churnsense.workspace import action_schemas as m3
from churnsense.workspace import experiment_schemas as ex
from churnsense.workspace import outcome_schemas as m4
from churnsense.workspace import synthetic, synthetic_outcomes, workbench, workflow
from churnsense.workspace import workflow_schemas as wf
from churnsense.workspace.workflow import PRINCIPAL, WorkflowError, WorkflowService
from churnsense.workspace.workflow_store import Store

ROOT = Path(__file__).resolve().parents[1]
#: An empty workspace opens on the scenario's date, the M2 snapshot date; its first change is
#: stamped at the day's start.
TODAY = workflow.SCENARIO_TODAY
START = datetime.combine(TODAY, workflow.DAY_START)


@pytest.fixture
def svc(tmp_path) -> WorkflowService:
    """An empty workspace: no scenario, on the scenario's date."""
    return WorkflowService(Store(tmp_path / "wf" / "db.sqlite3"), rng=random.Random(7))


def _advance(svc: WorkflowService, days: int) -> date:
    return svc.advance_clock(wf.AdvanceClockRequest(days=days)).today


@functools.cache
def _book() -> workbench.Book:
    return workbench.load_book()


def _with_playbook(level: str | None = None) -> list[tuple[str, tuple[playbooks.Match, ...]]]:
    return [
        (e.latest.account_external_id, matches)
        for e in _book().entries
        if (matches := playbooks.applicable(e.assessment))
        and (level is None or e.assessment.level == level)
    ]


def _first(predicate) -> str:
    return next(e.latest.account_external_id for e in _book().entries if predicate(e))


def _propose(
    svc, account: str | None = None, playbook: str | None = None, **extra
) -> m3.TaskDetail:
    if account is None:
        account, matches = _with_playbook("attention")[0]
        playbook = playbook or matches[0].playbook.playbook_id
    return svc.propose(
        m3.CreateTaskRequest(account_id=account, playbook_id=playbook, **extra)  # type: ignore[arg-type]
    )


def _refusal(call) -> WorkflowError:
    with pytest.raises(WorkflowError) as caught:
        call()
    return caught.value


# --- M3: proposing a task ------------------------------------------------------------------------


def test_a_proposed_task_records_the_servers_evidence_creator_and_time(svc):
    account, matches = _with_playbook("attention")[0]
    match = matches[0]
    detail = _propose(svc, account, match.playbook.playbook_id)
    task = detail.task
    assert task.status == "proposed"
    assert task.evidence == m3.task_evidence(match)
    assert task.created == m3.Stamp(by=PRINCIPAL.member_id, at=START)
    assert task.playbook.version == match.playbook.version
    assert detail.next_statuses == ("approved", "dismissed", "cancelled")
    events = svc.task_events(task.task_id, 1, 100).events
    assert [(e.action, e.to_status, e.actor_id) for e in events] == [
        ("task_proposed", "proposed", PRINCIPAL.member_id)
    ]


def test_a_task_with_an_assignee_records_the_assignment_too(svc):
    assignee = workflow.ASSIGNEES[0].member_id
    task = _propose(svc, assignee_id=assignee).task
    events = svc.task_events(task.task_id, 1, 100).events
    assert [(e.action, e.assignee_id) for e in events] == [
        ("task_proposed", None),
        ("task_assigned", assignee),
    ]


def test_a_playbook_that_does_not_apply_is_refused(svc):
    account, matches = _with_playbook()[0]
    applies = {m.playbook.playbook_id for m in matches}
    other = next(p.playbook_id for p in playbooks.CATALOG if p.playbook_id not in applies)
    error = _refusal(lambda: _propose(svc, account, other))
    assert (error.status, error.code) == (422, "playbook_not_applicable")


@pytest.mark.parametrize(
    ("predicate", "code"),
    [
        (lambda e: not e.assessment.assessed, "account_not_assessed"),
        (lambda e: e.assessment.level == "no_signals", "playbook_not_applicable"),
    ],
)
def test_an_account_no_playbook_applies_to_gets_no_task(svc, predicate, code):
    error = _refusal(lambda: _propose(svc, _first(predicate), "payment_resolution"))
    assert (error.status, error.code) == (422, code)
    assert svc.task_counts().total == 0


def test_an_unknown_account_and_an_unknown_assignee_are_refused(svc):
    assert _refusal(lambda: _propose(svc, "DEMO-ACC-999999", "payment_resolution")).status == 404
    error = _refusal(lambda: _propose(svc, assignee_id=workflow._NAMESPACE))
    assert (error.status, error.code) == (422, "unknown_assignee")


@pytest.mark.parametrize(
    ("due", "code"),
    [
        (TODAY - timedelta(days=1), "due_date_in_past"),
        (TODAY + timedelta(days=367), "due_date_too_far"),
    ],
)
def test_a_due_date_is_checked_against_the_previews_date(svc, due, code):
    assert _refusal(lambda: _propose(svc, due_date=due)).code == code
    assert _propose(svc, due_date=TODAY).task.due_date == TODAY


def test_a_second_open_task_from_the_same_playbook_is_refused_until_the_first_closes(svc):
    first = _propose(svc).task
    error = _refusal(lambda: _propose(svc))
    assert (error.status, error.code) == (409, "duplicate_open_task")
    svc.transition(
        first.task_id, m3.TransitionTaskRequest(to_status="dismissed", reason="Not now.")
    )
    assert _propose(svc).task.task_id != first.task_id


def test_an_open_task_is_found_however_many_tasks_the_account_has(svc):
    account, matches = next((a, m) for a, m in _with_playbook() if len(m) >= 2)
    kept, churned = matches[0].playbook.playbook_id, matches[1].playbook.playbook_id
    oldest_open = _propose(svc, account, kept).task
    closed = wf.MAX_PAGE_SIZE + 5  # more closed tasks than one page holds, all newer
    for _ in range(closed):
        task = _propose(svc, account, churned).task
        svc.transition(
            task.task_id, m3.TransitionTaskRequest(to_status="dismissed", reason="Not now.")
        )
    found = svc.account_playbooks(account)
    open_ids = {o.playbook.playbook_id: o.open_task_id for o in found.applicable}
    assert open_ids[kept] == oldest_open.task_id  # older than every task on the page
    assert open_ids[churned] is None
    assert found.tasks_total == closed + 1
    assert len(found.tasks) == wf.MAX_PAGE_SIZE
    assert oldest_open.task_id not in {t.task_id for t in found.tasks}
    stamps = [t.created.at for t in found.tasks]
    assert stamps == sorted(stamps, reverse=True)  # the newest page, newest first
    assert _refusal(lambda: _propose(svc, account, kept)).code == "duplicate_open_task"


def test_a_request_cannot_carry_what_the_server_derives():
    account, matches = _with_playbook("attention")[0]
    base = {"account_id": account, "playbook_id": matches[0].playbook.playbook_id}
    for field, value in (
        ("status", "approved"),
        ("evidence", {}),
        ("actor_id", str(PRINCIPAL.member_id)),
        ("created_at", START.isoformat()),
        ("level", "attention"),
        ("mrr", "100"),
    ):
        with pytest.raises(ValidationError):
            m3.CreateTaskRequest.model_validate({**base, field: value})


# --- M3: the lifecycle ---------------------------------------------------------------------------


def test_work_never_starts_before_a_person_approves(svc):
    task = _propose(svc).task
    error = _refusal(
        lambda: svc.transition(task.task_id, m3.TransitionTaskRequest(to_status="in_progress"))
    )
    assert (error.status, error.code) == (422, "approval_required")
    assert svc.task(task.task_id).task.status == "proposed"
    stamps = []
    for target in ("approved", "in_progress", "completed"):
        detail = svc.transition(task.task_id, m3.TransitionTaskRequest(to_status=target))
        stamps.append(detail.task.updated_at)
    done = detail.task
    # One second apart, on a day that does not move: the history stays in order.
    assert stamps == [START + timedelta(seconds=n) for n in (1, 2, 3)]
    assert done.status == "completed" and detail.next_statuses == ()
    assert (done.approved.at, done.started.at, done.completed.at) == tuple(stamps)
    assert {done.approved.by, done.started.by, done.completed.by} == {PRINCIPAL.member_id}
    events = svc.task_events(task.task_id, 1, 100).events
    assert [(e.sequence, e.from_status, e.to_status) for e in events] == [
        (1, None, "proposed"),
        (2, "proposed", "approved"),
        (3, "approved", "in_progress"),
        (4, "in_progress", "completed"),
    ]


@pytest.mark.parametrize("target", ["dismissed", "cancelled"])
def test_closing_without_completing_needs_a_reason_and_records_it(svc, target):
    task = _propose(svc).task
    with pytest.raises(ValidationError):
        m3.TransitionTaskRequest(to_status=target)
    with pytest.raises(ValidationError):
        m3.TransitionTaskRequest(to_status=target, reason="   ")
    closed = svc.transition(
        task.task_id, m3.TransitionTaskRequest(to_status=target, reason="Covered elsewhere.")
    ).task
    assert closed.closed.reason == "Covered elsewhere."
    assert svc.task_events(task.task_id, 1, 100).events[-1].reason == "Covered elsewhere."


def test_a_terminal_task_is_never_reopened_or_reassigned(svc):
    task = _propose(svc, assignee_id=workflow.ASSIGNEES[0].member_id).task
    svc.transition(task.task_id, m3.TransitionTaskRequest(to_status="cancelled", reason="Stop."))
    assert (
        _refusal(
            lambda: svc.transition(task.task_id, m3.TransitionTaskRequest(to_status="approved"))
        ).code
        == "terminal_status"
    )
    for assignee in (None, workflow.ASSIGNEES[1].member_id):
        error = _refusal(
            lambda a=assignee: svc.assign(task.task_id, m3.AssignTaskRequest(assignee_id=a))
        )
        assert error.code == "terminal_status"
    assert svc.task(task.task_id).task.assignee_id == workflow.ASSIGNEES[0].member_id


def test_assignment_and_unassignment_are_audited_and_a_no_op_is_refused(svc):
    task = _propose(svc).task
    one, two = (p.member_id for p in workflow.ASSIGNEES[:2])
    svc.assign(task.task_id, m3.AssignTaskRequest(assignee_id=one))
    assert _refusal(
        lambda: svc.assign(task.task_id, m3.AssignTaskRequest(assignee_id=one))
    ).code == ("no_op_assignment")
    svc.assign(task.task_id, m3.AssignTaskRequest(assignee_id=two))
    svc.assign(task.task_id, m3.AssignTaskRequest(assignee_id=None))
    events = svc.task_events(task.task_id, 1, 100).events
    assert [(e.action, e.assignee_id, e.previous_assignee_id) for e in events][1:] == [
        ("task_assigned", one, None),
        ("task_assigned", two, one),  # a reassignment says from whom
        ("task_unassigned", None, two),
    ]
    assert svc.task(task.task_id).task.assignee_id is None


def test_an_unknown_task_is_not_found(svc):
    assert _refusal(lambda: svc.task(workflow._NAMESPACE)).status == 404


def test_the_list_filters_sorts_and_counts(svc):
    pairs = _with_playbook()[:3]
    made = []
    for account, matches in pairs:
        made.append(_propose(svc, account, matches[0].playbook.playbook_id).task)
    svc.transition(made[0].task_id, m3.TransitionTaskRequest(to_status="approved"))
    newest = svc.tasks(m3.TaskListQuery(sort="created_desc"))
    assert [t.task_id for t in newest.rows] == [t.task_id for t in reversed(made)]
    approved = svc.tasks(m3.TaskListQuery(status=("approved",)))
    assert [t.task_id for t in approved.rows] == [made[0].task_id]
    by_account = svc.tasks(m3.TaskListQuery(account_id=made[1].account_id))
    assert [t.task_id for t in by_account.rows] == [made[1].task_id]
    counts = svc.task_counts()
    assert (counts.total, counts.proposed, counts.approved) == (3, 2, 1)


# --- M3: storage holds together ------------------------------------------------------------------


def test_a_failed_audit_write_leaves_no_task_and_no_event(svc, monkeypatch):
    def broken(*_args, **_kwargs):
        raise RuntimeError("the audit write failed")

    monkeypatch.setattr(WorkflowService, "_event", broken)
    with pytest.raises(RuntimeError):
        _propose(svc)
    monkeypatch.undo()
    assert svc.task_counts().total == 0
    with svc.store.connection() as connection:
        assert connection.execute("SELECT COUNT(*) FROM task_events").fetchone()[0] == 0


def test_a_failed_transition_leaves_the_task_as_it_was(svc, monkeypatch):
    task = _propose(svc).task

    def broken(*_args, **_kwargs):
        raise RuntimeError("the audit write failed")

    monkeypatch.setattr(WorkflowService, "_event", broken)
    with pytest.raises(RuntimeError):
        svc.transition(task.task_id, m3.TransitionTaskRequest(to_status="approved"))
    monkeypatch.undo()
    assert svc.task(task.task_id).task == task
    assert len(svc.task_events(task.task_id, 1, 100).events) == 1


def test_concurrent_proposals_of_one_playbook_create_one_task(tmp_path):
    path = tmp_path / "db.sqlite3"
    Store(path)
    results: list[object] = []
    barrier = threading.Barrier(6)

    def propose() -> None:
        service = WorkflowService(Store(path))
        barrier.wait()
        try:
            results.append(_propose(service).task.task_id)
        except WorkflowError as error:
            results.append(error.code)

    threads = [threading.Thread(target=propose) for _ in range(6)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert sum(1 for r in results if not isinstance(r, str)) == 1
    assert {r for r in results if isinstance(r, str)} <= {"duplicate_open_task", "conflict"}


def test_tasks_and_their_history_survive_a_new_service_on_the_same_file(tmp_path):
    path = tmp_path / "db.sqlite3"
    first = WorkflowService(Store(path))
    task = _propose(first).task
    first.transition(task.task_id, m3.TransitionTaskRequest(to_status="approved"))
    again = WorkflowService(Store(path))
    assert again.task(task.task_id).task.status == "approved"
    assert len(again.task_events(task.task_id, 1, 100).events) == 2


# --- M4: outcomes ---------------------------------------------------------------------------------


def _paying() -> list[tuple[str, Decimal, str]]:
    return [
        (e.latest.account_external_id, e.latest.mrr, e.latest.currency)
        for e in _book().entries
        if e.latest.mrr > 0
    ]


def _currency(account: str) -> str:
    found = synthetic.find(account)
    return found.latest.currency if found is not None else "USD"


def _of(currency: str) -> list[str]:
    return [a for a, _, c in _paying() if c == currency]


def _fact(
    account: str,
    status: str,
    start: date,
    end: date,
    starting: str | None = None,
    ending="100.00",
    currency: str | None = None,
):
    """A person's outcome: in the account's own currency, starting at its snapshot's MRR where
    one is dated on the window's first day, unless a test says otherwise."""
    currency = currency or _currency(account)
    if starting is None:
        found = synthetic.find(account)
        snap = next((s for s in found.snapshots if s.as_of_date == start), None) if found else None
        starting = str(snap.mrr) if snap is not None else "100.00"
    return m4.OutcomeSubmission(
        account_id=account,
        window_start=start,
        window_end=end,
        observed_on=end,
        status=status,
        currency=currency,
        starting_mrr=starting,
        ending_mrr=None if status == "unknown" else ("0" if status == "churned" else ending),
    )


#: A window that ended before the workspace's date, so its outcomes are already observed.
#: It starts between the accounts' snapshots (1 September and 1 October), so the starting MRR
#: a test enters is not contradicted by a snapshot of that day.
WINDOW = (date(2026, 9, 2), date(2026, 10, 2))


def test_a_submitted_outcome_is_a_manual_import_recorded_by_the_server(svc):
    account = _of("EUR")[0]
    fact = _fact(
        account, "retained", *WINDOW, starting="1250.50", ending="1300.1234", currency="EUR"
    )
    (recorded,) = svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(fact,))).recorded
    assert recorded.provenance.source_system == "manual_import"
    assert recorded.provenance.recorded == m3.Stamp(by=PRINCIPAL.member_id, at=START)
    stored = svc.outcomes(wf.OutcomeFilters(account_id=account), 1, 25).rows[0]
    name = workflow._name_of(account)
    assert name and stored == wf.OutcomeRow(**recorded.model_dump(), account_name=name)
    assert (stored.starting_mrr, stored.ending_mrr, stored.currency) == (
        Decimal("1250.50"),
        Decimal("1300.1234"),
        "EUR",
    )
    assert '"ending_mrr":"1300.1234"' in stored.model_dump_json()


def test_a_client_cannot_choose_or_forge_the_source(svc):
    account = _paying()[0][0]
    data = _fact(account, "retained", *WINDOW).model_dump(mode="json")
    for field, value in (
        ("source_system", "synthetic_demo"),
        ("provenance", {"source_system": "billing_system"}),
        ("recorded_at", START.isoformat()),
        ("outcome_id", str(workflow._NAMESPACE)),
    ):
        with pytest.raises(ValidationError):
            m4.OutcomeSubmission.model_validate({**data, field: value})


def test_duplicate_outcomes_are_refused_and_nothing_of_the_batch_is_kept(svc):
    one, two = (a for a, _, _ in _paying()[:2])
    svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(_fact(one, "retained", *WINDOW),)))
    batch = m4.OutcomeImportRequest(
        outcomes=(_fact(two, "churned", *WINDOW), _fact(one, "churned", *WINDOW))
    )
    error = _refusal(lambda: svc.record_outcomes(batch))
    assert (error.status, error.code) == (422, "outcomes_refused")
    assert svc.outcomes(wf.OutcomeFilters(), 1, 25).total == 1
    with pytest.raises(ValidationError):
        m4.OutcomeImportRequest(outcomes=(_fact(two, "retained", *WINDOW),) * 2)


def test_an_outcome_is_refused_for_an_unknown_account_or_an_observation_in_the_future(svc):
    error = _refusal(
        lambda: svc.record_outcomes(
            m4.OutcomeImportRequest(outcomes=(_fact("DEMO-ACC-999999", "retained", *WINDOW),))
        )
    )
    assert error.code == "unknown_account"
    account = _paying()[0][0]
    later = _fact(account, "retained", TODAY, TODAY + timedelta(days=30))
    assert (
        _refusal(lambda: svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(later,)))).code
        == "outcomes_refused"
    )
    with pytest.raises(ValidationError):
        _fact("someone@example.com", "retained", *WINDOW)


def test_retention_metrics_count_unknown_outcomes_nowhere_and_never_mix_currencies(svc):
    accounts = [*_of("USD")[:3], _of("EUR")[0]]
    facts = (
        _fact(accounts[0], "retained", *WINDOW, starting="100", ending="120", currency="USD"),
        _fact(accounts[1], "churned", *WINDOW, starting="100", currency="USD"),
        _fact(accounts[2], "unknown", *WINDOW, starting="50", currency="USD"),
        _fact(accounts[3], "retained", *WINDOW, starting="200", ending="150", currency="EUR"),
    )
    svc.record_outcomes(m4.OutcomeImportRequest(outcomes=facts))
    metrics = svc.metrics(
        m4.RetentionMetricsQuery(window_start=WINDOW[0], window_end=WINDOW[1], as_of=TODAY)
    )
    assert (metrics.logo_retention.numerator, metrics.logo_retention.denominator) == (2, 3)
    counts = metrics.coverage.counts
    assert (counts.matured, counts.unknown, counts.observed) == (4, 1, 3)
    by_currency = {r.currency: r for r in metrics.revenue}
    assert set(by_currency) == {"EUR", "USD"}
    usd = by_currency["USD"]
    assert (usd.grr.numerator, usd.grr.denominator, usd.grr.percent) == (
        Decimal(100),
        Decimal(200),
        Decimal("50.0"),
    )
    assert (usd.nrr.numerator, usd.nrr.percent) == (Decimal(120), Decimal("60.0"))
    assert usd.unknown_starting_mrr == Decimal(50)
    assert by_currency["EUR"].grr.percent == Decimal("75.0")
    windows = svc.outcome_windows().windows
    assert [(w.window_start, w.records, w.manual_import, w.synthetic_demo) for w in windows] == [
        (WINDOW[0], 4, 4, 0)
    ]


def test_a_list_cut_short_says_how_many_there_are_in_all(svc):
    account = _of("USD")[0]
    windows = wf.MAX_WINDOWS_LISTED + 3
    starts = [date(2026, 1, 2) + timedelta(days=n) for n in range(windows)]
    for chunk in range(0, windows, 50):
        facts = tuple(
            _fact(account, "retained", s, s + timedelta(days=30))
            for s in starts[chunk : chunk + 50]
        )
        svc.record_outcomes(m4.OutcomeImportRequest(outcomes=facts))
    listed = svc.outcome_windows()
    assert (len(listed.windows), listed.total) == (wf.MAX_WINDOWS_LISTED, windows)
    assert listed.windows[0].window_start == starts[-1]  # the latest first
    _experiment(svc)
    _experiment(svc)
    assert svc.experiments().total == 2
    assert svc.associations().total == 0


def test_metrics_of_a_window_without_outcomes_say_why_rather_than_show_zero(svc):
    metrics = svc.metrics(
        m4.RetentionMetricsQuery(window_start=WINDOW[0], window_end=WINDOW[1], as_of=TODAY)
    )
    assert metrics.logo_retention.percent is None
    assert metrics.logo_retention.unavailable_reason
    assert metrics.revenue == ()


# --- M4: experiments ------------------------------------------------------------------------------


def _design(start: date = TODAY, *, days: int = 30, control: int = 50, name: str = "Pilot"):
    return ex.CreateExperimentRequest(
        name=name,
        objective="Describe logo retention by arm.",
        hypothesis="The two arms show different logo retention.",
        arms=(
            ex.ArmDesign(arm="control", allocation_percent=control, description="As usual."),
            ex.ArmDesign(
                arm="treatment", allocation_percent=100 - control, description="A check-in."
            ),
        ),
        enrollment_start=start,
        enrollment_end=start + timedelta(days=6),
        outcome_window_days=days,
    )


_NAMES = itertools.count(1)


def _experiment(svc, **design) -> ex.ExperimentDefinition:
    """A new experiment: each with a name of its own, as the service requires."""
    design.setdefault("name", f"Pilot {next(_NAMES)}")
    return svc.create_experiment(_design(**design)).versions[-1].definition


def test_an_experiment_is_declared_before_its_enrollment_and_never_edited(svc):
    error = _refusal(lambda: svc.create_experiment(_design(TODAY - timedelta(days=1))))
    assert error.code == "enrollment_start_in_past"
    first = _experiment(svc)
    assert (first.version, first.created.by, first.created.at) == (1, PRINCIPAL.member_id, START)
    second = svc.create_experiment(_design(name="Pilot, revised"), first.experiment_id)
    assert [v.definition.version for v in second.versions] == [1, 2]
    assert second.versions[0].definition == first
    with (
        contextlib.closing(sqlite3.connect(svc.store.path)) as connection,
        connection,
        pytest.raises(sqlite3.IntegrityError),
    ):
        connection.execute("UPDATE experiments SET record = '{}'")


def _revision(base: int, **design) -> ex.ReviseExperimentRequest:
    return ex.ReviseExperimentRequest(**_design(**design).model_dump(), base_version=base)


def test_a_second_experiment_of_the_same_name_is_refused_as_a_double_submit(svc):
    first = _experiment(svc, name="Renewal pilot")
    for same in ("Renewal pilot", "  renewal PILOT "):
        error = _refusal(lambda same=same: svc.create_experiment(_design(name=same)))
        assert (error.status, error.code) == (409, "experiment_exists")
    assert [e.definition.experiment_id for e in svc.experiments().experiments] == [
        first.experiment_id
    ]
    svc.create_experiment(_revision(1, name="Renewal pilot, wider"), first.experiment_id)
    error = _refusal(lambda: svc.create_experiment(_design(name="Renewal pilot, wider")))
    assert error.code == "experiment_exists"  # the newest version's name counts


def test_a_revision_must_change_the_newest_version_it_names(svc):
    first = _experiment(svc, name="Pilot A")
    same = _refusal(
        lambda: svc.create_experiment(_revision(1, name="Pilot A"), first.experiment_id)
    )
    assert (same.status, same.code) == (422, "unchanged_design")
    svc.create_experiment(_revision(1, name="Pilot A", days=14), first.experiment_id)
    stale = _refusal(
        lambda: svc.create_experiment(_revision(1, name="Pilot A", days=21), first.experiment_id)
    )
    assert (stale.status, stale.code) == (409, "version_conflict")
    assert [v.definition.version for v in svc.experiment(first.experiment_id).versions] == [1, 2]


def test_a_version_that_cannot_enroll_offers_no_account(svc):
    later = _experiment(svc, start=TODAY + timedelta(days=2), name="Pilot C")
    early = svc.eligible_accounts(later.experiment_id, 1, 1, 10)
    assert (early.closed, early.total, early.rows) == ("enrollment_not_started", 0, ())
    _advance(svc, 2)
    open_ = svc.eligible_accounts(later.experiment_id, 1, 1, 10)
    assert open_.closed is None and open_.total > 0
    svc.create_experiment(
        _revision(1, start=TODAY + timedelta(days=2), name="Pilot C", days=14), later.experiment_id
    )
    old = svc.eligible_accounts(later.experiment_id, 1, 1, 10)
    assert (old.closed, old.total) == ("version_superseded", 0)
    assert svc.eligible_accounts(later.experiment_id, 2, 1, 10).closed is None
    _advance(svc, 7)
    assert svc.eligible_accounts(later.experiment_id, 2, 1, 10).closed == "enrollment_closed"


def test_concurrent_identical_revisions_record_one_version(tmp_path):
    path = tmp_path / "wf" / "db.sqlite3"
    first = _experiment(WorkflowService(Store(path)), name="Pilot B")
    answers: list[str] = []
    barrier = threading.Barrier(4)

    def revise() -> None:
        svc = WorkflowService(Store(path))
        barrier.wait()
        try:
            svc.create_experiment(_revision(1, name="Pilot B", days=14), first.experiment_id)
            answers.append("201")
        except WorkflowError as error:
            answers.append(error.code)

    threads = [threading.Thread(target=revise) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert sorted(answers) == ["201", *["version_conflict"] * 3]
    versions = WorkflowService(Store(path)).experiment(first.experiment_id).versions
    assert [v.definition.version for v in versions] == [1, 2]


def test_enrollment_assigns_arms_on_the_server_from_the_baseline_snapshot(svc):
    definition = _experiment(svc)
    accounts = _paying()[:40]
    made = svc.enroll(
        definition.experiment_id,
        1,
        wf.EnrollAccountsRequest(account_ids=tuple(a for a, _, _ in accounts)),
    ).assignments
    assert {a.arm for a in made} == {"control", "treatment"}
    assert {a.assignment_method for a in made} == {"server_randomized"}
    for assignment, (account, mrr, currency) in zip(made, accounts, strict=True):
        assert assignment.account_id == account
        assert assignment.eligibility.baseline_mrr == mrr
        assert assignment.eligibility.currency == currency
        assert assignment.eligibility.snapshot_date == _book().dataset.as_of_date
        assert assignment.assigned_at == START + timedelta(seconds=1)
    # The same seed gives the same arms: the random source is the server's, and injectable.
    rng = random.Random(7)
    expected = ["control" if rng.randrange(100) < 50 else "treatment" for _ in accounts]
    assert [a.arm for a in made] == expected
    with pytest.raises(ValidationError):
        wf.EnrollAccountsRequest.model_validate(
            {"account_ids": [accounts[0][0]], "arm": "treatment"}
        )


def test_an_ineligible_or_repeated_account_is_refused_and_nothing_is_enrolled(svc):
    definition = _experiment(svc)
    paying = _paying()[0][0]
    zero = _first(lambda e: e.latest.mrr == 0)
    error = _refusal(
        lambda: svc.enroll(
            definition.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=(paying, zero))
        )
    )
    assert (error.code, len(error.problems)) == ("not_eligible", 1)
    assert svc.assignments(definition.experiment_id, 1, 1, 25).total == 0
    svc.enroll(definition.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=(paying,)))
    error = _refusal(
        lambda: svc.enroll(
            definition.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=(paying,))
        )
    )
    assert (error.status, error.code) == (409, "already_enrolled")
    eligible = svc.eligible_accounts(definition.experiment_id, 1, 1, 100)
    assert paying not in {r.account_id for r in eligible.rows}
    assert zero not in {r.account_id for r in eligible.rows}
    assert eligible.total == len(_paying()) - 1


def test_enrollment_happens_only_inside_its_period_and_on_the_newest_version(svc):
    later = _experiment(svc, start=TODAY + timedelta(days=3))
    account = (_paying()[0][0],)
    assert (
        _refusal(
            lambda: svc.enroll(
                later.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=account)
            )
        ).code
        == "enrollment_not_started"
    )
    today = _advance(svc, 10)
    assert (
        _refusal(
            lambda: svc.enroll(
                later.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=account)
            )
        ).code
        == "enrollment_closed"
    )
    current = _experiment(svc, start=today)
    svc.create_experiment(_design(today, name="v2"), current.experiment_id)
    assert (
        _refusal(
            lambda: svc.enroll(
                current.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=account)
            )
        ).code
        == "version_superseded"
    )


def test_synthetic_outcomes_wait_for_the_window_and_are_never_imputed(svc):
    definition = _experiment(svc, days=30)
    ids = tuple(a for a, _, _ in _paying()[:60])
    svc.enroll(definition.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=ids))
    early = svc.generate_synthetic_outcomes(definition.experiment_id, 1)
    assert (early.recorded, early.immature) == (0, 60)
    today = _advance(svc, 30)
    made = svc.generate_synthetic_outcomes(definition.experiment_id, 1)
    assert made.banner == synthetic_outcomes.BANNER
    assert made.recorded + made.left_missing == 60
    assert made.left_missing > 0
    again = svc.generate_synthetic_outcomes(definition.experiment_id, 1)
    assert (again.recorded, again.already_recorded) == (0, made.recorded)
    rows = svc.outcomes(wf.OutcomeFilters(source_system="synthetic_demo"), 1, 100).rows
    assert len(rows) == made.recorded
    assert {r.provenance.source_system for r in rows} == {"synthetic_demo"}
    analysis = svc.analyze(definition.experiment_id, 1, today)
    assert analysis.analysis_type == "descriptive"
    assert analysis.causal_interpretation == "not_established"
    assert analysis.statistical_inference == "not_performed"
    missing = analysis.control.missing + analysis.treatment.missing
    assert missing == made.left_missing
    assert analysis.control.matured + analysis.treatment.matured == 60
    if missing or analysis.control.unknown or analysis.treatment.unknown:
        assert analysis.itt_retention_rate_difference.treatment_minus_control_pp is None
    links = svc.experiment_outcomes(definition.experiment_id, 1)
    assert (len(links.links), links.without_outcome) == (made.recorded, made.left_missing)


def test_complete_outcome_data_gives_each_arm_an_itt_rate(svc):
    definition = _experiment(svc, days=7)
    accounts = _paying()[:6]
    made = svc.enroll(
        definition.experiment_id,
        1,
        wf.EnrollAccountsRequest(account_ids=tuple(a for a, _, _ in accounts)),
    ).assignments
    _advance(svc, 7)
    start, end = TODAY, TODAY + timedelta(days=7)
    facts = tuple(
        _fact(
            a.account_id,
            "retained" if n % 2 else "churned",
            start,
            end,
            starting=str(a.eligibility.baseline_mrr),
            ending=str(a.eligibility.baseline_mrr),
            currency=a.eligibility.currency,
        )
        for n, a in enumerate(made)
    )
    svc.record_outcomes(m4.OutcomeImportRequest(outcomes=facts))
    analysis = svc.analyze(definition.experiment_id, 1, end)
    for arm in (analysis.control, analysis.treatment):
        if arm.matured:
            assert arm.itt_retention_rate.percent is not None
            assert (arm.missing, arm.unknown) == (0, 0)


def test_an_outcome_that_contradicts_an_assignments_baseline_is_refused(svc):
    definition = _experiment(svc, days=7)
    account, mrr, currency = _paying()[0]
    svc.enroll(definition.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=(account,)))
    _advance(svc, 7)
    wrong = _fact(
        account,
        "retained",
        TODAY,
        TODAY + timedelta(days=7),
        starting=str(mrr + 1),
        ending="1",
        currency=currency,
    )
    error = _refusal(lambda: svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(wrong,))))
    # The window starts on the snapshot the baseline was taken from: that snapshot refuses it.
    assert error.code == "contradicts_snapshot"
    assert "starting MRR" in error.problems[0]


def test_an_outcome_between_snapshots_is_still_held_to_the_assignments_baseline(svc):
    definition = _experiment(svc, days=7)
    account, mrr, currency = _paying()[0]
    _advance(svc, 1)  # assigned on 1 November: no snapshot is dated that day
    svc.enroll(definition.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=(account,)))
    _advance(svc, 7)
    start = TODAY + timedelta(days=1)
    wrong = _fact(
        account, "retained", start, start + timedelta(days=7), str(mrr + 1), "1", currency
    )
    error = _refusal(lambda: svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(wrong,))))
    assert error.code == "outcomes_refused"
    assert "baseline" in error.problems[0]


def test_an_outcome_in_another_currency_or_off_its_snapshot_is_refused(svc):
    usd = _of("USD")[0]
    found = synthetic.find(usd)
    assert found is not None
    first = found.snapshots[1]  # 1 September
    cases = (
        _fact(usd, "retained", *WINDOW, currency="JPY"),
        _fact(usd, "retained", first.as_of_date, WINDOW[1], starting=str(first.mrr + 1)),
    )
    for fact in cases:
        error = _refusal(
            lambda fact=fact: svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(fact,)))
        )
        assert (error.status, error.code) == (422, "contradicts_snapshot")
    same = _fact(usd, "retained", first.as_of_date, WINDOW[1], starting=str(first.mrr))
    assert svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(same,))).recorded


def test_an_analysis_dated_before_the_assignments_is_refused(svc):
    definition = _experiment(svc)
    svc.enroll(
        definition.experiment_id, 1, wf.EnrollAccountsRequest(account_ids=(_paying()[0][0],))
    )
    error = _refusal(lambda: svc.analyze(definition.experiment_id, 1, TODAY - timedelta(days=1)))
    assert error.code == "as_of_before_assignment"


# --- synthetic outcomes read no signal and no arm -------------------------------------------------


def test_the_synthetic_draw_reads_no_level_indicator_task_or_arm():
    parameters = set(inspect.signature(synthetic_outcomes.draw).parameters)
    assert parameters == {
        "account_id",
        "window_start",
        "window_end",
        "starting_mrr",
        "currency",
        "seed",
    }
    tree = ast.parse(Path(synthetic_outcomes.__file__).read_text(encoding="utf-8"))
    imported = {
        node.module for node in ast.walk(tree) if isinstance(node, ast.ImportFrom) and node.module
    } | {a.name for node in ast.walk(tree) if isinstance(node, ast.Import) for a in node.names}
    assert not {m for m in imported if m.startswith("churnsense")}


def test_the_synthetic_draw_is_deterministic_and_covers_every_state():
    accounts = _paying()
    drawn = [synthetic_outcomes.draw(a, *WINDOW, mrr, c) for a, mrr, c in accounts]
    assert drawn == [synthetic_outcomes.draw(a, *WINDOW, mrr, c) for a, mrr, c in accounts]
    assert {d.status for d in drawn} == {"missing", "unknown", "churned", "retained"}
    for d, (_, mrr, _) in zip(drawn, accounts, strict=True):
        if d.status == "retained":
            assert Decimal(0) < d.ending_mrr <= mrr * Decimal("1.2")
    with pytest.raises(ValueError, match="paying"):
        synthetic_outcomes.draw("DEMO-ACC-000001", *WINDOW, Decimal(0), "USD")


# --- a task and an outcome, in time ---------------------------------------------------------------


def _completed_task(svc) -> m3.RetentionTask:
    task = _propose(svc).task
    for target in ("approved", "in_progress", "completed"):
        task = svc.transition(task.task_id, m3.TransitionTaskRequest(to_status=target)).task
    return task


def _outcome_for(svc, task, status, start, end) -> m4.AccountOutcome:
    fact = _fact(task.account_id, status, start, end)
    return svc.record_outcomes(m4.OutcomeImportRequest(outcomes=(fact,))).recorded[0]


def test_a_completed_task_links_to_a_later_observed_outcome_as_a_temporal_association(svc):
    task = _completed_task(svc)
    completed_on = task.completed.at.date()
    _advance(svc, 40)
    outcome = _outcome_for(svc, task, "retained", completed_on, completed_on + timedelta(days=30))
    candidates = svc.link_candidates(task.task_id)
    assert [c.outcome.outcome_id for c in candidates.candidates] == [outcome.outcome_id]
    link = svc.link(m4.LinkTaskOutcomeRequest(task_id=task.task_id, outcome_id=outcome.outcome_id))
    assert link.interpretation == "observed_temporal_association"
    assert link.relationship == "task_completed_during_window"
    assert link.created.by == PRINCIPAL.member_id
    name = workflow._name_of(task.account_id)
    assert name
    listed = wf.LinkRow(**link.model_dump(), account_name=name)
    assert svc.associations().associations == (listed,)
    assert "does not show that the task changed the outcome" in svc.associations().note
    error = _refusal(
        lambda: svc.link(
            m4.LinkTaskOutcomeRequest(task_id=task.task_id, outcome_id=outcome.outcome_id)
        )
    )
    assert (error.status, error.code) == (409, "already_linked")


def test_a_link_naming_a_task_or_outcome_that_does_not_exist_is_not_found(svc):
    """The request names existing records by ID: one that does not exist is 404, not a link."""
    task = _completed_task(svc)
    day = task.completed.at.date()
    _advance(svc, 40)
    outcome = _outcome_for(svc, task, "retained", day, day + timedelta(days=30))
    missing = uuid.UUID(int=0xDEAD)
    for task_id, outcome_id, what in (
        (missing, outcome.outcome_id, "task"),
        (task.task_id, missing, "outcome"),
    ):
        error = _refusal(
            lambda t=task_id, o=outcome_id: svc.link(
                m4.LinkTaskOutcomeRequest(task_id=t, outcome_id=o)
            )
        )
        assert (error.status, error.code) == (404, "not_found")
        assert what in str(error)
    assert svc.associations().associations == ()


def test_a_link_is_refused_for_an_unknown_outcome_an_open_task_or_another_account(svc):
    task = _completed_task(svc)
    day = task.completed.at.date()
    open_task = _propose(
        svc, *next((a, m[0].playbook.playbook_id) for a, m in _with_playbook()[1:2])
    ).task
    _advance(svc, 40)
    unknown = _outcome_for(svc, task, "unknown", day, day + timedelta(days=30))
    before = _outcome_for(svc, task, "retained", day - timedelta(days=60), day - timedelta(days=30))
    for task_id, outcome_id, code in (
        (task.task_id, unknown.outcome_id, "outcome_not_observed"),
        (task.task_id, before.outcome_id, "task_after_window"),
        (open_task.task_id, before.outcome_id, "account_mismatch"),
    ):
        error = _refusal(
            lambda t=task_id, o=outcome_id: svc.link(
                m4.LinkTaskOutcomeRequest(task_id=t, outcome_id=o)
            )
        )
        assert (error.status, error.code) == (422, code)
    candidates = svc.link_candidates(task.task_id)
    assert {n.code for n in candidates.not_linkable} == {
        "outcome_not_observed",
        "task_after_window",
    }
    assert svc.associations().associations == ()


# --- the simulated date -------------------------------------------------------------------------


def test_the_simulated_date_only_moves_forward(svc):
    assert svc.status().clock.today == TODAY
    moved = svc.advance_clock(wf.AdvanceClockRequest(days=30))
    assert moved.today == TODAY + timedelta(days=30)
    assert svc.status().clock.today == TODAY + timedelta(days=30)
    for days in (0, -1, wf.MAX_CLOCK_ADVANCE_DAYS + 1):
        with pytest.raises(ValidationError):
            wf.AdvanceClockRequest(days=days)


def test_a_date_moved_from_the_day_a_person_saw_moves_once(svc):
    """A second press, or a request sent again after its answer was lost."""
    week = wf.AdvanceClockRequest(days=7, from_day=TODAY)
    for _ in range(3):
        assert svc.advance_clock(week).today == TODAY + timedelta(days=7)
    # A page still on the first day asks for less than has passed: the date does not go back.
    late = wf.AdvanceClockRequest(days=1, from_day=TODAY)
    assert svc.advance_clock(late).today == TODAY + timedelta(days=7)
    # And for more: to its own day, not a week and a month on.
    month = wf.AdvanceClockRequest(days=30, from_day=TODAY)
    assert svc.advance_clock(month).today == TODAY + timedelta(days=30)
    assert svc.status().clock.today == TODAY + timedelta(days=30)
    # Without the day, as ever: each request moves it.
    assert _advance(svc, 1) == TODAY + timedelta(days=31)
    assert _advance(svc, 1) == TODAY + timedelta(days=32)


def test_two_moves_from_one_day_at_once_move_the_date_once(svc):
    request = wf.AdvanceClockRequest(days=7, from_day=TODAY)
    with ThreadPoolExecutor(8) as pool:
        moved = list(pool.map(svc.advance_clock, [request] * 16))
    assert {m.today for m in moved} == {TODAY + timedelta(days=7)}
    assert svc.status().clock.today == TODAY + timedelta(days=7)


def test_a_move_from_a_day_the_workspace_has_not_reached_is_refused(svc):
    """The page showed another workspace: one that has started again since."""
    ahead = wf.AdvanceClockRequest(days=1, from_day=TODAY + timedelta(days=1))
    error = _refusal(lambda: svc.advance_clock(ahead))
    assert (error.status, error.code) == (409, "clock_changed")
    assert svc.status().clock.today == TODAY


def test_the_status_says_local_preview_without_authentication(svc):
    status = svc.status()
    assert (status.mode, status.authentication, status.tenant_isolation) == (
        "local_preview",
        "none",
        "none",
    )
    assert status.principal == PRINCIPAL
    assert all("fictional" in p.display_name for p in status.assignees)


# --- the deterministic scenario -------------------------------------------------------------------


def _dump(path: Path) -> dict[str, list[tuple]]:
    with contextlib.closing(sqlite3.connect(path)) as connection, connection:
        return {
            table: sorted(connection.execute(f"SELECT * FROM {table}").fetchall())
            for table in ("tasks", "task_events", "outcomes", "experiments", "assignments")
        }


def test_a_new_database_gets_the_scenario_once_and_an_existing_one_is_left_alone(tmp_path):
    service = WorkflowService(Store(tmp_path / "a.sqlite3"))
    assert service.ensure_scenario()
    assert not service.ensure_scenario()
    status = service.status()
    assert status.scenario_version == workflow.SCENARIO_VERSION
    assert status.clock.today == workflow.SCENARIO_TODAY == synthetic.DEFAULT_AS_OF
    counts = service.task_counts()
    assert (counts.total, counts.completed) == (16, 3)
    used = WorkflowService(Store(tmp_path / "b.sqlite3"))
    _propose(used)
    assert not used.ensure_scenario()
    assert used.task_counts().total == 1


def test_the_scenario_is_the_same_on_every_seed_and_reset_restores_it(tmp_path):
    one = WorkflowService(Store(tmp_path / "one.sqlite3"))
    two = WorkflowService(Store(tmp_path / "two.sqlite3"))
    one.ensure_scenario()
    two.ensure_scenario()
    seeded, opened = _dump(one.store.path), one.status().clock
    assert seeded == _dump(two.store.path)
    assert two.status().clock == opened
    _propose(one, *next((a, m[0].playbook.playbook_id) for a, m in _with_playbook("watch")[:1]))
    one.advance_clock(wf.AdvanceClockRequest(days=5))
    one.reset_scenario()
    assert _dump(one.store.path) == seeded
    assert one.status().clock == opened


def _all_outcomes(service: WorkflowService) -> list[m4.AccountOutcome]:
    rows, page = [], 1
    while True:
        found = service.outcomes(wf.OutcomeFilters(), page, 100)
        rows += found.rows
        if page >= found.pages:
            return rows
        page += 1


def test_the_scenario_happens_on_or_before_its_date_with_fresh_evidence(tmp_path):
    service = WorkflowService(Store(tmp_path / "s.sqlite3"))
    service.ensure_scenario()
    today = service.status().clock.today
    assert today == synthetic.DEFAULT_AS_OF
    with contextlib.closing(sqlite3.connect(service.store.path)) as connection, connection:
        stamps = [
            row[0]
            for sql in (
                "SELECT created_at FROM tasks",
                "SELECT updated_at FROM tasks",
                "SELECT recorded_at FROM outcomes",
                "SELECT created_at FROM experiments",
                "SELECT assigned_at FROM assignments",
            )
            for row in connection.execute(sql)
        ]
    assert stamps and max(datetime.fromisoformat(s).date() for s in stamps) <= today
    assert max(datetime.fromisoformat(s) for s in stamps) <= service.status().clock.now
    for task in service.tasks(m3.TaskListQuery(page_size=100)).rows:
        assert not workflow.evidence_freshness(task.evidence.assessment_as_of_date, today).stale
        assert service.account_playbooks(task.account_id).evidence.stale is False


def test_the_scenario_shows_a_week_of_work(tmp_path):
    """S25: sixteen tasks, two of them to continue, and one of those on a day a customer named."""
    service = WorkflowService(Store(tmp_path / "s.sqlite3"))
    service.ensure_scenario()
    today = service.status().clock.today
    counts = service.task_counts()
    assert counts.model_dump() == {
        "total": 16,
        "proposed": 4,
        "approved": 4,
        "in_progress": 3,
        "completed": 3,
        "dismissed": 1,
        "cancelled": 1,
        "agreed": 1,
        "agreed_overdue": 0,
        "overdue": 0,
        "examples": 16,
    }
    first = service.tasks(m3.TaskListQuery(to_continue=True)).rows
    assert [(r.status, r.last_contact.result, r.agreed) for r in first] == [
        ("in_progress", "no_answer", False),
        ("in_progress", "call_back", True),
    ]
    rows = service.tasks(m3.TaskListQuery(page_size=100)).rows
    assert len({r.account_id for r in rows}) == 16
    week, before = [], []
    for row in rows:
        assert today <= row.due_date <= today + timedelta(days=14)
        # No evidence is younger than its task, and no event older.
        assert row.evidence.assessment_as_of_date == date(2026, 10, 1) <= row.created.at.date()
        events = service.task_events(row.task_id, 1, 100).events
        times = [e.occurred_at for e in events]
        assert row.created.at == times[0] and times == sorted(times)
        assert row.updated_at == times[-1]
        for event in events:
            ago = (today - event.occurred_at.date()).days
            if event.action == "contact_tried" and ago < 7:
                week.append((event.result, event.said))
            if 7 <= ago < 14:
                before.append(event.action)
            # Every note and every reason says that it is made up.
            assert event.reason is None or event.reason.endswith("(synthetic).")
        # The signal the task began with is still there on the account's own page.
        offered = service.account_playbooks(row.account_id).applicable
        assert row.playbook.playbook_id in {a.playbook.playbook_id for a in offered}
        for day in (row.due_date, row.next_call_on):
            assert day is None or day.weekday() < 5
            renewal = workflow._account(row.account_id).account.latest.renewal_date
            assert day is None or renewal is None or day < renewal
    assert {said for result, said in week if result == "talked"} == {
        "plans_to_stay",
        "not_sure",
        "plans_to_leave",
    }
    assert before.count("contact_tried") >= 2


def test_a_scenario_task_is_worked_on_like_any_other(tmp_path):
    """Its record is what the service itself would have written: every next step works."""
    service = WorkflowService(Store(tmp_path / "s.sqlite3"))
    service.ensure_scenario()
    day = workflow.SCENARIO_TODAY + timedelta(days=9)
    for row in service.tasks(m3.TaskListQuery(page_size=100)).rows:
        for target in service.task(row.task_id).next_statuses:
            if target in {"approved", "in_progress"}:
                service.transition(row.task_id, m3.TransitionTaskRequest(to_status=target))
        task = service.task(row.task_id).task
        if task.status == "approved" or task.status == "in_progress":
            assert service.record_call(row.task_id, _call("talked", said="not_sure")).task.completed
        if row.status == "completed" or task.status in {"approved", "in_progress"}:
            planned = service.plan_next_call(row.task_id, _next(day))
            assert (planned.task.status, planned.task.follows) == ("approved", row.task_id)


def test_the_scenarios_outcomes_never_contradict_the_accounts_own_snapshots(tmp_path):
    service = WorkflowService(Store(tmp_path / "s.sqlite3"))
    service.ensure_scenario()
    start, end = workflow.SCENARIO_OUTCOME_WINDOW
    rows = _all_outcomes(service)
    assert {r.provenance.source_system for r in rows} == {"synthetic_demo"}
    assert {(r.window_start, r.window_end, r.observed_on) for r in rows} == {(start, end, end)}
    by_account = {r.account_id: r for r in rows}
    statuses = set()
    for account in synthetic.iter_accounts():
        first, last = workflow._snapshot_on(account, start), workflow._snapshot_on(account, end)
        got = by_account.get(account.account_id)
        if first.mrr <= 0:
            assert got is None
            continue
        expected = synthetic_outcomes.from_snapshot(
            account.account_id, start, end, first.mrr, last.mrr, first.currency
        )
        statuses.add(expected.status)
        if expected.status == "missing":
            assert got is None
            continue
        assert (got.status, got.ending_mrr, got.starting_mrr) == (
            expected.status,
            expected.ending_mrr,
            first.mrr,
        )
        if got.status != "unknown":  # what the Workbench shows on 31 October
            assert got.ending_mrr == last.mrr
            assert (got.status == "churned") == (last.mrr == 0)
    assert statuses == {"missing", "unknown", "churned", "retained"}
    detail = service.experiments().experiments[0]
    assert detail.assigned == workflow.SCENARIO_ENROLLED
    assignments = service.assignments(detail.definition.experiment_id, 1, 1, 100).rows
    assert {a.eligibility.snapshot_date for a in assignments} == {start}
    analysis = service.analyze(detail.definition.experiment_id, 1, end)
    assert analysis.causal_interpretation == "not_established"
    assert analysis.control.immature + analysis.treatment.immature == 0


# --- one experiment at a time per account: overlapping outcome windows ----------------------------


def _enroll(svc, definition: ex.ExperimentDefinition, *accounts: str):
    return svc.enroll(
        definition.experiment_id, definition.version, wf.EnrollAccountsRequest(account_ids=accounts)
    )


def test_an_account_is_never_in_two_experiments_whose_windows_overlap(svc):
    account = _paying()[0][0]
    first = _experiment(svc, name="First pilot")
    second = _experiment(svc, name="Second pilot")
    _enroll(svc, first, account)
    error = _refusal(lambda: _enroll(svc, second, account, _paying()[1][0]))
    assert (error.status, error.code) == (409, "enrolled_elsewhere")
    assert error.problems == [f"{account}: an overlapping experiment assignment exists"]
    # Nothing of the other experiment is told: not its ID, its name or its version.
    told = " ".join([error.message, *error.problems])
    assert str(first.experiment_id) not in told and "First pilot" not in told
    assert svc.assignments(second.experiment_id, 1, 1, 25).total == 0  # all or none


def test_an_account_is_never_in_two_versions_whose_windows_overlap(svc):
    account = _paying()[0][0]
    first = _experiment(svc)
    _enroll(svc, first, account)
    second = svc.create_experiment(_design(name="Pilot, revised"), first.experiment_id)
    newest = second.versions[-1].definition
    error = _refusal(lambda: _enroll(svc, newest, account))
    assert (error.status, error.code) == (409, "enrolled_elsewhere")
    # The same version still answers a repeat as before.
    other = _experiment(svc, name="Other")
    _enroll(svc, other, _paying()[1][0])
    error = _refusal(lambda: _enroll(svc, other, _paying()[1][0]))
    assert (error.status, error.code) == (409, "already_enrolled")


def test_a_window_that_has_ended_does_not_block_a_later_assignment(svc):
    account = _paying()[0][0]
    short = _experiment(svc, days=7, name="Short")
    (made,) = _enroll(svc, short, account).assignments
    _, ends = workflow.analysis.outcome_window(short, made)
    assert ends == TODAY + timedelta(days=7)
    # On the window's last day the windows still meet: refused.
    _advance(svc, 7)
    on_the_last_day = _experiment(svc, start=ends, name="Same day")
    assert _refusal(lambda: _enroll(svc, on_the_last_day, account)).code == "enrolled_elsewhere"
    # The day after, the account is free again: no permanent ban.
    later = _advance(svc, 1)
    after = _experiment(svc, start=later, name="Later")
    (again,) = _enroll(svc, after, account).assignments
    assert again.assigned_on == later


def test_an_account_with_an_overlapping_assignment_is_not_offered(svc):
    account = _paying()[0][0]
    first = _experiment(svc, name="First")
    second = _experiment(svc, name="Second")
    _enroll(svc, first, account)
    eligible = svc.eligible_accounts(second.experiment_id, 1, 1, 100)
    assert account not in {r.account_id for r in eligible.rows}
    assert eligible.excluded.overlapping_assignment == 1
    assert eligible.excluded.already_in_this_version == 0
    here = svc.eligible_accounts(first.experiment_id, 1, 1, 100)
    assert (here.excluded.already_in_this_version, here.excluded.overlapping_assignment) == (1, 0)
    assert eligible.total == len(_paying()) - 1
    assert all(r.snapshot_age_days == 0 for r in eligible.rows)


def test_concurrent_enrollments_into_two_experiments_cannot_both_win(tmp_path):
    path = tmp_path / "db.sqlite3"
    setup = WorkflowService(Store(path))
    designs = [_experiment(setup, name=f"Pilot {n}") for n in range(4)]
    account = _paying()[0][0]
    results: list[str] = []
    barrier = threading.Barrier(len(designs))

    def enroll(definition: ex.ExperimentDefinition) -> None:
        service = WorkflowService(Store(path))
        barrier.wait()
        try:
            _enroll(service, definition, account)
            results.append("enrolled")
        except WorkflowError as error:
            results.append(error.code)

    threads = [threading.Thread(target=enroll, args=(d,)) for d in designs]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert sorted(results) == ["enrolled", *["enrolled_elsewhere"] * (len(designs) - 1)]
    with contextlib.closing(sqlite3.connect(path)) as connection, connection:
        assert connection.execute(
            "SELECT COUNT(*) FROM assignments WHERE account_id = ?", (account,)
        ).fetchone() == (1,)


def test_the_overlap_rule_leaves_recorded_assignments_and_their_analysis_as_they_were(tmp_path):
    service = WorkflowService(Store(tmp_path / "s.sqlite3"), rng=random.Random(3))
    service.ensure_scenario()
    pilot = service.experiments().experiments[0].definition
    before = service.analyze(pilot.experiment_id, 1, TODAY)
    rows = service.assignments(pilot.experiment_id, 1, 1, 100).rows
    enrolled = rows[0].account_id
    # On 31 October the pilot's windows (1 to 31 October) still meet a new one.
    fresh = _experiment(service, name="November pilot")
    assert _refusal(lambda: _enroll(service, fresh, enrolled)).code == "enrolled_elsewhere"
    offered = service.eligible_accounts(fresh.experiment_id, 1, 1, 100)
    paying_now = {a for a, _, _ in _paying()}
    assert offered.excluded.overlapping_assignment == sum(r.account_id in paying_now for r in rows)
    assert not {r.account_id for r in rows} & {r.account_id for r in offered.rows}
    # From 1 November they are free, and joining a new experiment changes nothing recorded.
    later = _advance(service, 1)
    november = _experiment(service, start=later, name="November pilot, again")
    _enroll(service, november, enrolled)
    assert service.analyze(pilot.experiment_id, 1, TODAY) == before
    assert service.assignments(pilot.experiment_id, 1, 1, 100).rows == rows


# --- the simulated clock is kept, never read from the machine ---------------------------------


def test_reading_the_date_again_and_again_never_moves_it(svc):
    first = svc.status().clock
    for _ in range(5):
        assert svc.status().clock == first
    assert first.today == TODAY and first.now == START


def test_the_service_never_reads_the_machines_clock():
    """Waiting or a changed system date cannot move the preview: nothing asks for the time."""
    for module in (workflow,):
        tree = ast.parse(Path(module.__file__).read_text(encoding="utf-8"))
        calls = {
            node.func.attr
            for node in ast.walk(tree)
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute)
        }
        assert not calls & {"now", "today", "utcnow", "time", "monotonic", "perf_counter"}


def test_a_changed_system_clock_leaves_the_date_where_it_was(svc, monkeypatch):
    before = svc.status().clock

    class Later(datetime):
        @classmethod
        def now(cls, tz=None):  # noqa: ARG003 - the machine's clock jumps a year ahead
            return datetime(2027, 12, 1, tzinfo=UTC)

    monkeypatch.setattr(workflow, "datetime", Later)
    assert svc.status().clock == before
    task = _propose(svc).task
    assert task.created.at.date() == before.today


def test_only_moving_forward_changes_the_date_and_a_restart_keeps_it(tmp_path):
    path = tmp_path / "db.sqlite3"
    service = WorkflowService(Store(path))
    service.ensure_scenario()
    opened = service.status().clock
    moved = service.advance_clock(wf.AdvanceClockRequest(days=3))
    assert moved.today == opened.today + timedelta(days=3)
    assert moved.now == datetime.combine(moved.today, workflow.DAY_START)
    restarted = WorkflowService(Store(path))
    assert restarted.ensure_scenario() is False
    assert restarted.status().clock == moved
    # The first change of a new day is stamped at its start, then one second apart.
    task = _propose(
        restarted, *next((a, m[0].playbook.playbook_id) for a, m in _with_playbook()[5:6])
    ).task
    assert task.created.at == datetime.combine(moved.today, workflow.DAY_START)


def test_concurrent_moves_forward_are_each_counted(tmp_path):
    path = tmp_path / "db.sqlite3"
    WorkflowService(Store(path))
    barrier = threading.Barrier(8)
    failures: list[BaseException] = []

    def move() -> None:
        service = WorkflowService(Store(path))
        barrier.wait()
        try:
            service.advance_clock(wf.AdvanceClockRequest(days=1))
        except BaseException as error:  # noqa: BLE001 - reported below
            failures.append(error)

    threads = [threading.Thread(target=move) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert failures == []
    assert WorkflowService(Store(path)).status().clock.today == TODAY + timedelta(days=8)


def test_stamps_never_go_back_even_on_a_long_day():
    late = datetime.combine(TODAY, datetime.max.time(), tzinfo=UTC)
    clock = workflow.SimulatedClock(TODAY, late)
    assert clock.next_stamp() == late and clock.now == late
    assert workflow.SimulatedClock(TODAY, None).next_stamp() == START
    nearly = workflow.SimulatedClock(TODAY, late - timedelta(microseconds=1))
    assert nearly.next_stamp() == late
    assert workflow.SimulatedClock(TODAY + timedelta(days=1), late).next_stamp() == (
        START + timedelta(days=1)
    )


# --- stale evidence: shown with its age, never acted on -----------------------------------------


def _playbook_case() -> tuple[str, str]:
    account, matches = _with_playbook("attention")[0]
    return account, matches[0].playbook.playbook_id


def test_evidence_thirty_days_old_still_proposes_a_task(svc):
    account, playbook = _playbook_case()
    _advance(svc, workflow.MAX_EVIDENCE_AGE_DAYS)
    freshness = svc.account_playbooks(account).evidence
    assert (freshness.age_days, freshness.stale) == (30, False)
    assert _propose(svc, account, playbook).task.evidence.assessment_as_of_date == TODAY


def test_evidence_thirty_one_days_old_proposes_nothing(svc):
    account, playbook = _playbook_case()
    _advance(svc, workflow.MAX_EVIDENCE_AGE_DAYS + 1)
    found = svc.account_playbooks(account)
    assert (found.evidence.age_days, found.evidence.stale) == (31, True)
    assert found.applicable  # still shown, with its date and age
    error = _refusal(lambda: _propose(svc, account, playbook))
    assert (error.status, error.code) == (422, "stale_assessment")
    assert svc.task_counts().total == 0


def test_existing_tasks_and_assignments_stay_readable_when_their_evidence_goes_stale(svc):
    task = _propose(svc).task
    definition = _experiment(svc)
    _enroll(svc, definition, _paying()[0][0])
    _advance(svc, 45)
    assert svc.task(task.task_id).task == task
    assert svc.assignments(definition.experiment_id, 1, 1, 25).total == 1
    assert svc.transition(task.task_id, m3.TransitionTaskRequest(to_status="approved"))


@pytest.mark.parametrize(("days", "allowed"), [(30, True), (31, False)])
def test_enrollment_on_a_baseline_snapshot_is_refused_after_thirty_days(svc, days, allowed):
    today = _advance(svc, days)
    definition = _experiment(svc, start=today)
    eligible = svc.eligible_accounts(definition.experiment_id, 1, 1, 100)
    account = _paying()[0][0]
    if allowed:
        assert eligible.total == len(_paying())
        assert {r.snapshot_age_days for r in eligible.rows} == {30}
        assert _enroll(svc, definition, account).assignments
    else:
        assert eligible.total == 0
        assert eligible.excluded.stale_assessment == len(_paying())
        error = _refusal(lambda: _enroll(svc, definition, account))
        assert (error.status, error.code) == (422, "stale_assessment")
        assert svc.assignments(definition.experiment_id, 1, 1, 25).total == 0


# --- the measurement date is never after the simulated date --------------------------------------


@pytest.mark.parametrize(
    ("offset", "allowed"), [(-1, True), (0, True), (1, False)], ids=["before", "on", "after"]
)
def test_a_measurement_date_after_the_simulated_date_is_refused(svc, offset, allowed):
    definition = _experiment(svc, days=7)
    _enroll(svc, definition, _paying()[0][0])
    today = _advance(svc, 10)
    as_of = today + timedelta(days=offset)
    query = m4.RetentionMetricsQuery(window_start=WINDOW[0], window_end=WINDOW[1], as_of=as_of)
    calls = (
        lambda: svc.metrics(query),
        lambda: svc.coverage(query),
        lambda: svc.analyze(definition.experiment_id, 1, as_of),
    )
    for call in calls:
        if allowed:
            call()
        else:
            error = _refusal(call)
            assert (error.status, error.code) == (422, "as_of_after_today")


def test_a_window_that_has_not_matured_is_immature_never_missing(svc):
    definition = _experiment(svc, days=30)
    ids = tuple(a for a, _, _ in _paying()[:10])
    _enroll(svc, definition, *ids)
    today = _advance(svc, 29)
    analysis = svc.analyze(definition.experiment_id, 1, today)
    assert analysis.control.immature + analysis.treatment.immature == 10
    assert analysis.control.missing + analysis.treatment.missing == 0
    far = today + timedelta(days=30)
    assert _refusal(lambda: svc.analyze(definition.experiment_id, 1, far)).code == (
        "as_of_after_today"
    )


# --- M3: how a call went -------------------------------------------------------------------------


def _started(svc, *steps: str) -> m3.RetentionTask:
    task = _propose(svc, due_date=TODAY + timedelta(days=21)).task
    for target in steps:
        task = svc.transition(task.task_id, m3.TransitionTaskRequest(to_status=target)).task
    return task


def _call(result: str, **fields) -> m3.RecordCallRequest:
    return m3.RecordCallRequest(result=result, **fields)


@pytest.mark.parametrize("result", ["no_answer", "call_back"])
def test_a_call_without_a_talk_keeps_the_task_in_progress_until_its_next_day(svc, result):
    task = _started(svc, "approved", "in_progress")
    day = TODAY + timedelta(days=4)
    detail = svc.record_call(task.task_id, _call(result, next_call_on=day, note="Line busy."))
    assert (detail.task.status, detail.task.next_call_on) == ("in_progress", day)
    assert detail.task.due_date == task.due_date  # never changes with it
    assert detail.next_statuses == ("completed", "cancelled")
    assert detail.tries == m3.Tries(count=1, last=m3.LastTry(on=TODAY, result=result))
    event = svc.task_events(task.task_id, 1, 100).events[-1]
    assert (event.action, event.result, event.next_call_on, event.reason, event.said) == (
        "contact_tried",
        result,
        day,
        "Line busy.",
        None,
    )
    # Read again from the file, and in the list.
    assert svc.task(task.task_id) == detail
    (row,) = svc.tasks(m3.TaskListQuery()).rows
    account = _latest(task.account_id)
    assert row.model_dump() == {
        **detail.task.model_dump(),
        "agreed": result == "call_back",
        "last_contact": {"on": TODAY, "result": result, "said": None},
        "account_name": account.account_name,
        "mrr": account.mrr,
        "currency": account.currency,
    }


def test_each_try_is_an_event_of_its_own_and_only_the_day_is_replaced(svc):
    task = _started(svc, "approved", "in_progress")
    svc.record_call(task.task_id, _call("no_answer", next_call_on=TODAY + timedelta(days=2)))
    first = svc.task_events(task.task_id, 1, 100).events
    _advance(svc, 7)
    detail = svc.record_call(
        task.task_id, _call("call_back", next_call_on=TODAY + timedelta(days=8))
    )
    assert detail.task.next_call_on == TODAY + timedelta(days=8)
    assert detail.tries == m3.Tries(
        count=2, last=m3.LastTry(on=TODAY + timedelta(days=7), result="call_back")
    )
    assert svc.task_events(task.task_id, 1, 100).events[:-1] == first


def test_an_approved_task_starts_by_the_call(svc):
    task = _started(svc, "approved")
    detail = svc.record_call(task.task_id, _call("no_answer", next_call_on=TODAY))
    assert detail.task.status == "in_progress" and detail.task.started is not None
    events = svc.task_events(task.task_id, 1, 100).events
    assert [(e.action, e.to_status) for e in events][-2:] == [
        ("status_changed", "in_progress"),
        ("contact_tried", None),
    ]


@pytest.mark.parametrize("said", ["plans_to_stay", "not_sure", "plans_to_leave"])
@pytest.mark.parametrize("steps", [("approved",), ("approved", "in_progress")])
def test_a_talk_completes_the_task_and_keeps_what_was_said(svc, said, steps):
    task = _started(svc, *steps)
    if len(steps) == 2:  # a promised day goes with the task's end; the history keeps it
        svc.record_call(task.task_id, _call("no_answer", next_call_on=TODAY + timedelta(days=1)))
    detail = svc.record_call(task.task_id, _call("talked", said=said, note="A new price first."))
    done = detail.task
    assert (done.status, done.next_call_on, detail.next_statuses) == ("completed", None, ())
    assert (done.completed.said, done.completed.note) == (said, "A new price first.")
    assert detail.tries.last == m3.LastTry(on=TODAY, result="talked", said=said)
    tried, moved = svc.task_events(task.task_id, 1, 100).events[-2:]
    assert (tried.action, tried.result, tried.said, tried.reason) == (
        "contact_tried",
        "talked",
        said,
        "A new price first.",
    )
    assert (moved.action, moved.from_status, moved.to_status) == (
        "status_changed",
        "in_progress",
        "completed",
    )
    assert svc.outcomes(wf.OutcomeFilters(), 1, 25).total == 0  # what was said is no outcome


@pytest.mark.parametrize(
    ("fields", "code"),
    [
        ({"result": "no_answer"}, "next_call_required"),
        ({"result": "call_back"}, "next_call_required"),
        ({"result": "no_answer", "next_call_on": TODAY - timedelta(days=1)}, "next_call_in_past"),
        ({"result": "no_answer", "next_call_on": TODAY + timedelta(days=367)}, "next_call_too_far"),
        ({"result": "talked"}, "said_required"),
        ({"result": "no_answer", "next_call_on": TODAY, "said": "not_sure"}, "said_not_allowed"),
        ({"result": "talked", "said": "not_sure", "next_call_on": TODAY}, "next_call_not_allowed"),
    ],
)
def test_a_call_that_says_too_little_or_too_much_changes_nothing(svc, fields, code):
    task = _started(svc, "approved")
    events = svc.task_events(task.task_id, 1, 100)
    refused = _refusal(lambda: svc.record_call(task.task_id, m3.RecordCallRequest(**fields)))
    assert (refused.status, refused.code) == (422, code)
    assert svc.task(task.task_id).task == task  # not started either
    assert svc.task_events(task.task_id, 1, 100) == events


@pytest.mark.parametrize("days", [0, 366])
def test_the_first_and_the_last_day_a_next_call_may_have(svc, days):
    """Also far past the renewal: the customer may have named the day."""
    task = _started(svc, "approved", "in_progress")
    day = TODAY + timedelta(days=days)
    detail = svc.record_call(task.task_id, _call("call_back", next_call_on=day))
    assert detail.task.next_call_on == day


def test_no_call_is_recorded_on_a_task_nobody_approved_or_on_a_closed_one(svc):
    task = _propose(svc).task
    call = _call("talked", said="not_sure")
    assert _refusal(lambda: svc.record_call(task.task_id, call)).code == "approval_required"
    svc.transition(task.task_id, m3.TransitionTaskRequest(to_status="approved"))
    svc.record_call(task.task_id, call)
    assert _refusal(lambda: svc.record_call(task.task_id, call)).code == "terminal_status"
    assert _refusal(lambda: svc.record_call(workflow._NAMESPACE, call)).status == 404


@pytest.mark.parametrize(
    "request_",
    [
        {"to_status": "completed"},
        {"to_status": "completed", "reason": "Findings recorded."},
        {"to_status": "cancelled", "reason": "Stop."},
    ],
)
def test_a_move_without_a_result_is_still_allowed_and_shows_none(svc, request_):
    """The page of before asks for no result: what was allowed stays allowed."""
    task = _started(svc, "approved", "in_progress")
    svc.record_call(task.task_id, _call("no_answer", next_call_on=TODAY))
    done = svc.transition(task.task_id, m3.TransitionTaskRequest(**request_)).task
    assert (done.status, done.next_call_on) == (request_["to_status"], None)
    if done.completed is not None:
        assert (done.completed.said, done.completed.note) == (None, request_.get("reason"))
    last = svc.task_events(task.task_id, 1, 100).events[-1]
    assert (last.action, last.result, last.said) == ("status_changed", None, None)


def test_a_failed_part_of_a_call_leaves_nothing_of_it(svc, monkeypatch):
    task = _started(svc, "approved")
    events = svc.task_events(task.task_id, 1, 100)
    real, calls = WorkflowService._event, []

    def third_fails(self, *args, **kwargs):
        calls.append(args[2])
        if len(calls) == 3:
            raise RuntimeError("the audit write failed")
        return real(self, *args, **kwargs)

    monkeypatch.setattr(WorkflowService, "_event", third_fails)
    with pytest.raises(RuntimeError):
        svc.record_call(task.task_id, _call("talked", said="not_sure"))
    monkeypatch.undo()
    assert calls == ["status_changed", "contact_tried", "status_changed"]
    assert svc.task(task.task_id).task == task
    assert svc.task_events(task.task_id, 1, 100) == events


# --- M3: the next call after a talk, and the calls agreed with a customer --------------------------


def _next(due: date, assignee: uuid.UUID | None = None) -> m3.PlanNextCallRequest:
    return m3.PlanNextCallRequest(due_date=due, assignee_id=assignee)


def _talked(svc, said: str = "not_sure") -> m3.RetentionTask:
    task = _started(svc, "approved", "in_progress")
    return svc.record_call(task.task_id, _call("talked", said=said)).task


def _list(svc, **query) -> list[uuid.UUID]:
    return [r.task_id for r in svc.tasks(m3.TaskListQuery(page_size=100, **query)).rows]


def test_the_next_call_after_a_talk_is_an_approved_task_that_leads_back_to_it(svc):
    talk = _talked(svc)
    day, who = TODAY + timedelta(days=14), workflow.ASSIGNEES[1].member_id
    detail = svc.plan_next_call(talk.task_id, _next(day, who))
    task = detail.task
    assert task.task_id != talk.task_id
    assert (task.status, task.due_date, task.assignee_id) == ("approved", day, who)
    assert (task.account_id, task.playbook) == (talk.account_id, talk.playbook)
    assert task.evidence == talk.evidence  # copied with its own date
    assert task.follows == talk.task_id
    assert task.approved.by == PRINCIPAL.member_id
    assert detail.tries == m3.Tries(count=0, last=None)
    assert detail.last_contact == m3.LastTry(on=TODAY, result="talked", said="not_sure")
    events = svc.task_events(task.task_id, 1, 100).events
    assert [(e.action, e.to_status) for e in events] == [
        ("task_proposed", "proposed"),
        ("task_assigned", None),
        ("status_changed", "approved"),
    ]
    before = svc.task(talk.task_id)
    assert before.task == talk  # the talk stays as it was
    assert before.followed_by == m3.NextCall(
        task_id=task.task_id, status="approved", on=day, assignee_id=who
    )


def test_a_next_call_needs_neither_fresh_evidence_nor_a_signal_nor_a_day_before_the_renewal(
    svc, monkeypatch
):
    talk = _talked(svc)
    today = _advance(svc, workflow.MAX_EVIDENCE_AGE_DAYS + 1)
    monkeypatch.setattr(workflow.playbooks, "applicable", lambda _: ())
    detail = svc.plan_next_call(talk.task_id, _next(today + timedelta(days=300)))
    assert detail.task.status == "approved"
    assert detail.task.evidence.assessment_as_of_date == TODAY


@pytest.mark.parametrize(
    ("steps", "call"),
    [
        ((), None),
        (("approved", "in_progress"), None),
        (("approved", "in_progress", "completed"), None),
    ],
)
def test_a_next_call_is_planned_only_after_a_talk(svc, steps, call):
    task = _started(svc, *steps)
    error = _refusal(lambda: svc.plan_next_call(task.task_id, _next(TODAY)))
    assert (error.status_code, error.code) == (422, "talk_required")
    assert _list(svc) == [task.task_id]


@pytest.mark.parametrize(("days", "code"), [(-1, "next_call_in_past"), (367, "next_call_too_far")])
def test_the_day_of_a_planned_call_has_the_limits_of_any_next_call(svc, days, code):
    talk = _talked(svc)
    error = _refusal(lambda: svc.plan_next_call(talk.task_id, _next(TODAY + timedelta(days=days))))
    assert (error.status_code, error.code) == (422, code)
    for allowed in (0, 366):
        done = svc.plan_next_call(talk.task_id, _next(TODAY + timedelta(days=allowed))).task
        svc.transition(
            done.task_id, m3.TransitionTaskRequest(to_status="cancelled", reason="Again.")
        )


def test_a_next_call_is_refused_beside_an_open_task_and_for_an_account_that_left(svc, monkeypatch):
    talk = _talked(svc)
    svc.plan_next_call(talk.task_id, _next(TODAY))
    error = _refusal(lambda: svc.plan_next_call(talk.task_id, _next(TODAY)))
    assert (error.status_code, error.code) == (409, "duplicate_open_task")
    left = next(a for a in synthetic.iter_accounts() if a.latest.status == "canceled")
    monkeypatch.setattr(workflow.synthetic, "find", lambda _: left)
    error = _refusal(lambda: svc.plan_next_call(talk.task_id, _next(TODAY)))
    assert (error.status_code, error.code) == (422, "account_left")


def test_an_unknown_assignee_plans_nothing(svc):
    talk = _talked(svc)
    error = _refusal(lambda: svc.plan_next_call(talk.task_id, _next(TODAY, uuid.uuid4())))
    assert error.code == "unknown_assignee"
    assert _list(svc) == [talk.task_id]


# --- M3: a save sent again after its answer was lost ------------------------------------------------


def _again(request, **changes):
    """The same request with some of its content changed, under the same ID."""
    return request.model_copy(update=changes)


@pytest.mark.parametrize(
    "fields",
    [
        {"result": "no_answer", "next_call_on": TODAY + timedelta(days=2), "note": " Line busy. "},
        {"result": "call_back", "next_call_on": TODAY + timedelta(days=7)},
        {"result": "talked", "said": "not_sure", "note": "Asked for a quote."},
    ],
    ids=lambda f: f["result"],
)
@pytest.mark.parametrize("steps", [("approved",), ("approved", "in_progress")])
def test_a_call_sent_again_under_its_id_is_written_once(svc, fields, steps):
    task = _started(svc, *steps)
    call = m3.RecordCallRequest(**fields, request_id=uuid.uuid4())
    first = svc.record_call(task.task_id, call)
    events, clock = svc.task_events(task.task_id, 1, 100), svc.status().clock
    assert svc.record_call(task.task_id, call) == first
    assert svc.task_events(task.task_id, 1, 100) == events
    assert svc.status().clock == clock
    assert first.tries.count == 1
    assert [e.event_id for e in events.events if e.action == "contact_tried"] == [call.request_id]


def test_a_call_sent_again_later_answers_with_the_task_as_it_is_now(svc):
    task = _started(svc, "approved", "in_progress")
    day = TODAY + timedelta(days=1)
    call = _call("no_answer", next_call_on=day, request_id=uuid.uuid4())
    svc.record_call(task.task_id, call)
    _advance(svc, 5)  # the day it named has passed: a new request could not name it
    done = svc.record_call(task.task_id, _call("talked", said="plans_to_stay"))
    assert svc.record_call(task.task_id, call) == done
    assert done.tries.count == 2


def test_two_calls_that_say_the_same_are_two_tries_unless_they_share_an_id(svc):
    task = _started(svc, "approved", "in_progress")
    same = {"next_call_on": TODAY + timedelta(days=2)}
    for request_id in (None, None, uuid.uuid4(), uuid.uuid4()):
        detail = svc.record_call(task.task_id, _call("no_answer", **same, request_id=request_id))
    assert detail.tries.count == 4


def test_an_id_already_used_for_something_else_is_refused_and_writes_nothing(svc):
    one, other = _several(svc, 2)
    day = TODAY + timedelta(days=2)
    call = _call("no_answer", next_call_on=day, note="Line busy.", request_id=uuid.uuid4())
    svc.record_call(one.task_id, call)
    talk = _call("talked", said="not_sure", request_id=uuid.uuid4())
    before = [svc.task_events(t.task_id, 1, 100) for t in (one, other)]
    proposed = before[0].events[0].event_id
    for task_id, request in (
        (one.task_id, _again(call, result="call_back")),
        (one.task_id, _again(call, next_call_on=day + timedelta(days=1))),
        (one.task_id, _again(call, note=None)),
        (one.task_id, _again(talk, request_id=call.request_id)),
        (other.task_id, call),
        (one.task_id, _again(call, request_id=proposed)),
    ):
        error = _refusal(lambda t=task_id, r=request: svc.record_call(t, r))
        assert (error.status_code, error.code) == (409, "request_id_reused")
    assert [svc.task_events(t.task_id, 1, 100) for t in (one, other)] == before


@pytest.mark.parametrize("who", [None, workflow.ASSIGNEES[1].member_id], ids=["nobody", "someone"])
def test_a_next_call_sent_again_under_its_id_is_planned_once(svc, who):
    talk = _talked(svc)
    asked = _again(_next(TODAY + timedelta(days=14), who), request_id=uuid.uuid4())
    first = svc.plan_next_call(talk.task_id, asked)
    assert svc.plan_next_call(talk.task_id, asked) == first
    assert svc.task_events(first.task.task_id, 1, 100).events[0].event_id == asked.request_id
    assert svc.task_counts().total == 2
    # Also after the task went on: given to another person, and closed.
    task_id = first.task.task_id
    svc.assign(task_id, m3.AssignTaskRequest(assignee_id=workflow.ASSIGNEES[2].member_id))
    now = svc.transition(task_id, m3.TransitionTaskRequest(to_status="cancelled", reason="Left."))
    assert svc.plan_next_call(talk.task_id, asked) == now
    assert svc.task_counts().total == 2


def test_the_id_of_a_next_call_names_one_day_one_person_and_one_talk(svc):
    first, second = _several(svc, 2)
    call = _call("talked", said="not_sure", request_id=uuid.uuid4())
    svc.record_call(first.task_id, call)
    svc.record_call(second.task_id, _call("talked", said="not_sure"))
    day = TODAY + timedelta(days=14)
    asked = _again(_next(day), request_id=uuid.uuid4())
    svc.plan_next_call(first.task_id, asked)
    total = svc.task_counts().total
    for task_id, request in (
        (first.task_id, _again(asked, due_date=day + timedelta(days=1))),
        (first.task_id, _again(asked, assignee_id=workflow.ASSIGNEES[0].member_id)),
        (second.task_id, asked),
        (second.task_id, _again(asked, request_id=call.request_id)),
    ):
        error = _refusal(lambda t=task_id, r=request: svc.plan_next_call(t, r))
        assert (error.status_code, error.code) == (409, "request_id_reused")
    assert svc.task_counts().total == total


def test_the_same_save_sent_at_once_from_several_threads_is_written_once(tmp_path):
    svc = WorkflowService(Store(tmp_path / "db.sqlite3"))
    task = _started(svc, "approved", "in_progress")
    call = _call("talked", said="not_sure", request_id=uuid.uuid4())
    asked = _again(_next(TODAY + timedelta(days=14)), request_id=uuid.uuid4())
    barrier = threading.Barrier(8)

    def save(_):
        barrier.wait()
        talk = svc.record_call(task.task_id, call)
        return talk.tries.count, svc.plan_next_call(task.task_id, asked).task.task_id

    with ThreadPoolExecutor(8) as pool:
        answers = set(pool.map(save, range(8)))
    assert len(answers) == 1
    assert svc.task_counts().total == 2


def _several(svc, count: int) -> list[m3.RetentionTask]:
    """``count`` tasks in progress on accounts of their own, due in three weeks."""
    made = []
    for account, matches in _with_playbook("attention")[:count]:
        task = _propose(
            svc, account, matches[0].playbook.playbook_id, due_date=TODAY + timedelta(days=21)
        ).task
        for target in ("approved", "in_progress"):
            task = svc.transition(task.task_id, m3.TransitionTaskRequest(to_status=target)).task
        made.append(task)
    return made


def test_agreed_is_a_day_the_customer_or_the_talk_gave_and_never_one_after_no_answer(svc):
    called_back, no_answer, talked, untouched = _several(svc, 4)
    day = TODAY + timedelta(days=3)
    svc.record_call(called_back.task_id, _call("call_back", next_call_on=day))
    svc.record_call(no_answer.task_id, _call("no_answer", next_call_on=day))
    svc.record_call(talked.task_id, _call("talked", said="not_sure"))
    planned = svc.plan_next_call(talked.task_id, _next(day)).task
    rows = {r.task_id: r for r in svc.tasks(m3.TaskListQuery(page_size=100)).rows}
    assert {k for k, r in rows.items() if r.agreed} == {called_back.task_id, planned.task_id}
    assert set(_list(svc, agreed=True)) == {called_back.task_id, planned.task_id}
    assert svc.task_counts().agreed == 2
    # What happened last time: the task's own last try, else the talk it follows.
    assert rows[no_answer.task_id].last_contact.result == "no_answer"
    assert rows[planned.task_id].last_contact == m3.LastTry(
        on=TODAY, result="talked", said="not_sure"
    )
    assert rows[untouched.task_id].last_contact is None
    # Nobody answered on the agreed day: the new day is the caller's, not a promise.
    svc.record_call(planned.task_id, _call("no_answer", next_call_on=day + timedelta(days=1)))
    assert _list(svc, agreed=True) == [called_back.task_id]
    # A closed task holds no promise.
    svc.transition(
        called_back.task_id, m3.TransitionTaskRequest(to_status="cancelled", reason="Left.")
    )
    assert svc.task_counts().agreed == 0


def test_overdue_is_an_open_task_whose_day_is_before_the_workspaces_date(svc):
    late, moved, closed = _several(svc, 3)
    svc.record_call(late.task_id, _call("no_answer", next_call_on=TODAY + timedelta(days=1)))
    svc.record_call(closed.task_id, _call("no_answer", next_call_on=TODAY + timedelta(days=1)))
    svc.record_call(moved.task_id, _call("call_back", next_call_on=TODAY + timedelta(days=40)))
    _advance(svc, 1)
    assert svc.task_counts().overdue == 0  # the day itself is not late
    _advance(svc, 1)
    svc.record_call(closed.task_id, _call("talked", said="plans_to_stay"))
    assert _list(svc, overdue=True) == [late.task_id]
    assert svc.task_counts().overdue == 1
    _advance(svc, 28)  # past every due date: the next call's day is the one that counts
    assert _list(svc, overdue=True) == [late.task_id]
    assert svc.tasks(m3.TaskListQuery(overdue=True)).filters.overdue is True


def test_the_order_of_calls_is_the_next_call_else_the_due_date_then_the_renewal(svc):
    first, second, third, fourth = _several(svc, 4)
    svc.record_call(third.task_id, _call("no_answer", next_call_on=TODAY + timedelta(days=2)))
    renewal = {
        t.task_id: synthetic.find(t.account_id).latest.renewal_date or date.max
        for t in (first, second, fourth)
    }
    rest = sorted(renewal, key=lambda k: renewal[k])
    listed = _list(svc, sort="call_day_asc")
    assert listed[0] == third.task_id
    assert [renewal[k] for k in listed[1:]] == [renewal[k] for k in rest]
    assert _list(svc, sort="due_date_asc")[0] == first.task_id  # as before


def test_what_to_continue_first_is_late_or_promised_this_week_with_planned_calls_on_top(svc):
    # SCENARIO_TODAY is a Saturday: the week that counts ends on the next Friday.
    this_week, next_week, late, untouched = _several(svc, 4)
    svc.record_call(this_week.task_id, _call("call_back", next_call_on=TODAY + timedelta(days=6)))
    svc.record_call(next_week.task_id, _call("call_back", next_call_on=TODAY + timedelta(days=7)))
    assert _list(svc, to_continue=True) == [this_week.task_id]
    account, matches = _with_playbook("attention")[4]
    other = _propose(
        svc, account, matches[0].playbook.playbook_id, due_date=TODAY + timedelta(days=1)
    ).task
    _advance(svc, 2)
    # An overdue task with no call behind it comes after the promised ones.
    assert _list(svc, to_continue=True) == [this_week.task_id, other.task_id]
    assert {late.task_id, untouched.task_id}.isdisjoint(_list(svc, to_continue=True))


# --- what the data says of a task's account ------------------------------------------------------


def _latest(account_id: str):
    return synthetic.find(account_id).latest


def _task_of_every_account(svc, currency: str | None = None) -> list[m3.RetentionTask]:
    """One task for each account that a playbook applies to: of one currency, or of all."""
    return [
        _propose(svc, account, matches[0].playbook.playbook_id).task
        for account, matches in _with_playbook()
        if currency in (None, _latest(account).currency)
    ]


def _all_pages(svc, page_size: int, **query) -> list[m3.TaskRow]:
    rows, page = [], 1
    while True:
        found = svc.tasks(m3.TaskListQuery(page=page, page_size=page_size, **query))
        rows += found.rows
        if page == found.pages:
            assert found.total == len(rows)
            return rows
        assert len(found.rows) == page_size
        page += 1


def _forget_account(svc, task: m3.RetentionTask, account_id: str) -> None:
    """The task's account becomes one the data does not have, as after new data came."""
    with contextlib.closing(sqlite3.connect(svc.store.path)) as connection, connection:
        connection.execute(
            "UPDATE tasks SET account_id = :new, record = json_set(record, '$.account_id', :new) "
            "WHERE task_id = :task",
            {"new": account_id, "task": str(task.task_id)},
        )


def test_a_listed_task_names_its_account_and_its_mrr_as_the_data_has_them_now(svc):
    tasks = _task_of_every_account(svc, "EUR")
    rows = _all_pages(svc, 100)
    assert len(rows) == len(tasks) > 1
    for row in rows:
        latest = _latest(row.account_id)
        assert (row.account_name, row.mrr, row.currency) == (
            latest.account_name,
            latest.mrr,
            latest.currency,
        )
    # Asked of the data each time: the workspace's file has none of it.
    kept = str(_dump(svc.store.path))
    assert not any(row.account_name in kept or "mrr" in kept for row in rows)


def test_an_account_the_data_does_not_have_leaves_its_task_listed_by_id(svc):
    known, gone = _several(svc, 2)
    _forget_account(svc, gone, "OTHER-1")
    svc.record_call(gone.task_id, _call("no_answer", next_call_on=TODAY))
    row = next(r for r in svc.tasks(m3.TaskListQuery()).rows if r.task_id == gone.task_id)
    assert (row.account_id, row.account_name, row.mrr, row.currency) == (
        "OTHER-1",
        None,
        None,
        None,
    )
    events = svc.events(m3.EventQuery(page_size=100)).rows
    names = {e.account_id: e.account_name for e in events}
    assert names == {
        "OTHER-1": None,
        known.account_id: _latest(known.account_id).account_name,
    }
    currencies = {e.latest.currency for e in _book().entries}
    for currency in currencies:  # it is of no currency, and in no order of amounts
        listed = _list(svc, currency=currency, sort="mrr_desc")
        assert gone.task_id not in listed


def test_a_currency_lists_the_tasks_of_its_accounts_and_the_three_hold_them_all(svc):
    tasks = {t.task_id for t in _task_of_every_account(svc)}
    currencies = {e.latest.currency for e in _book().entries}
    assert len(currencies) > 1
    listed = {c: _all_pages(svc, 25, currency=c) for c in currencies}
    for currency, rows in listed.items():
        assert rows and {r.currency for r in rows} == {currency}
    ids = [r.task_id for rows in listed.values() for r in rows]
    assert len(ids) == len(tasks) and set(ids) == tasks
    assert svc.tasks(m3.TaskListQuery(currency="JPY")).total == 0
    # With the other filters, not in their place.
    first = listed["USD"][0]
    assert _list(svc, currency="USD", account_id=first.account_id) == [first.task_id]
    assert _list(svc, currency="EUR", account_id=first.account_id) == []
    for wrong in ("usd", "US", "USDX", ""):
        with pytest.raises(ValidationError):
            m3.TaskListQuery(currency=wrong)


def test_tasks_by_mrr_are_in_order_over_every_page_and_equal_ones_stay_put(svc):
    tasks = _task_of_every_account(svc, "USD")
    # Two tasks of one account have the same MRR: the talk's own, and the call planned after it.
    talked = tasks[len(tasks) // 2]
    svc.transition(talked.task_id, m3.TransitionTaskRequest(to_status="approved"))
    svc.record_call(talked.task_id, _call("talked", said="not_sure"))
    svc.plan_next_call(talked.task_id, m3.PlanNextCallRequest(due_date=TODAY))
    whole = _all_pages(svc, 100, currency="USD", sort="mrr_desc")
    amounts = [r.mrr for r in whole]
    assert len(set(amounts)) > 10
    assert amounts == sorted(amounts, reverse=True)
    assert [(r.account_id, r.created.at) for r in whole] == sorted(
        ((r.account_id, r.created.at) for r in whole),
        key=lambda k: (-_latest(k[0]).mrr, k[0], k[1]),
    )
    for page_size in (1, 7, 25):
        again = _all_pages(svc, page_size, currency="USD", sort="mrr_desc")
        assert [r.task_id for r in again] == [r.task_id for r in whole]


def test_an_order_by_amount_is_exact_and_not_by_the_digits_text(monkeypatch):
    amounts = ["0", "0.0001", "9", "10", "999.99", "1000", "123456789012.3456", "999999999999.9999"]
    orders = []
    for amount in amounts:
        latest = _latest("DEMO-ACC-000001")
        account = synthetic.Account(
            "X", "none", (dataclasses.replace(latest, mrr=Decimal(amount)),)
        )
        monkeypatch.setattr(synthetic, "find", lambda _, account=account: account)
        orders.append(workflow._mrr_order("X"))
    assert orders == sorted(orders, reverse=True)
    assert len(set(orders)) == len(amounts)


def test_tasks_are_not_ordered_by_amount_without_a_currency():
    with pytest.raises(ValidationError, match="needs a currency filter"):
        m3.TaskListQuery(sort="mrr_desc")


def test_the_example_tasks_are_counted_apart_from_the_ones_planned_later(tmp_path):
    service = WorkflowService(Store(tmp_path / "s.sqlite3"))
    service.ensure_scenario()
    before = service.task_counts()
    assert before.examples == before.total == len(workflow._SCENARIO_TASKS)
    busy = {r.account_id for r in service.tasks(m3.TaskListQuery(page_size=100)).rows}
    account, matches = next((a, m) for a, m in _with_playbook() if a not in busy)
    _propose(service, account, matches[0].playbook.playbook_id)
    after = service.task_counts()
    assert (after.total, after.examples) == (before.total + 1, before.examples)


def test_the_new_filters_and_order_leave_an_old_request_as_it_was(svc):
    _several(svc, 2)
    page = svc.tasks(m3.TaskListQuery())
    assert (page.filters.agreed, page.filters.overdue, page.filters.to_continue) == (
        None,
        None,
        None,
    )
    assert page.sort == "due_date_asc"


# --- the calls of a period -----------------------------------------------------------------------


def _week(svc, back: int = 0, **query) -> m3.PeriodEventPage:
    """The calls of the 7 days ending today, or of the 7 days ``back`` weeks before them."""
    last = svc.status().clock.today - timedelta(days=7 * back)
    return svc.events(
        m3.EventQuery(
            first_day=last - timedelta(days=6), last_day=last, **{"calls_only": True, **query}
        )
    )


def test_a_period_holds_its_first_and_its_last_day_and_no_other(svc):
    task = _started(svc, "approved", "in_progress")
    # One call a day, on 9 days in a row.
    for n in range(9):
        svc.record_call(
            task.task_id, _call("no_answer", next_call_on=TODAY + timedelta(days=40), note=f"{n}")
        )
        if n < 8:
            _advance(svc, 1)
    today = TODAY + timedelta(days=8)
    week = svc.events(m3.EventQuery(calls_only=True))
    assert (week.first_day, week.last_day) == (today - timedelta(days=6), today)
    assert [r.event.reason for r in week.rows] == ["8", "7", "6", "5", "4", "3", "2"]
    assert week == _week(svc)
    before = _week(svc, back=1)
    assert [r.event.reason for r in before.rows] == ["1", "0"]
    assert (week.calls.total, before.calls.total) == (7, 2)
    one_day = svc.events(m3.EventQuery(first_day=TODAY, last_day=TODAY, calls_only=True))
    assert [r.event.reason for r in one_day.rows] == ["0"]


def test_the_calls_of_a_period_are_counted_whole_when_they_fill_several_pages(svc):
    tasks = _several(svc, 3)
    day = TODAY + timedelta(days=30)
    for task in tasks:
        for result in ("no_answer", "call_back", "no_answer"):
            svc.record_call(task.task_id, _call(result, next_call_on=day))
    for task, said in zip(tasks, ("plans_to_stay", "not_sure", "not_sure"), strict=True):
        svc.record_call(task.task_id, _call("talked", said=said))
    pages = [_week(svc, page=n, page_size=5) for n in (1, 2, 3)]
    assert {(p.total, p.pages) for p in pages} == {(12, 3)}
    assert [len(p.rows) for p in pages] == [5, 5, 2]
    assert len({r.event.event_id for p in pages for r in p.rows}) == 12
    times = [r.event.occurred_at for p in pages for r in p.rows]
    assert times == sorted(times, reverse=True)
    for page in pages:
        assert page.calls == m3.CallCounts(
            total=12,
            accounts_talked_to=3,
            by_result=m3.CallResultCounts(talked=3, call_back=3, no_answer=6),
            by_said=m3.CustomerSaidCounts(plans_to_stay=1, not_sure=2, plans_to_leave=0),
        )
    assert _week(svc, page=9, page_size=5).page == 3  # past the end: the last page


def test_two_talks_with_one_account_are_one_customer_talked_to(svc):
    talk = _talked(svc)
    planned = svc.plan_next_call(talk.task_id, _next(TODAY + timedelta(days=3))).task
    _advance(svc, 3)
    svc.record_call(planned.task_id, _call("talked", said="plans_to_stay"))
    week = _week(svc)
    assert (week.calls.by_result.talked, week.calls.accounts_talked_to) == (2, 1)
    assert {r.account_id for r in week.rows} == {talk.account_id}
    assert {r.event.task_id for r in week.rows} == {talk.task_id, planned.task_id}


def test_old_events_are_listed_and_never_read_as_calls(svc):
    old, closed = _several(svc, 2)
    svc.transition(
        old.task_id,
        m3.TransitionTaskRequest(to_status="completed", reason="We talked. Plans to stay."),
    )
    svc.transition(
        closed.task_id, m3.TransitionTaskRequest(to_status="cancelled", reason="No answer.")
    )
    everything = _week(svc, calls_only=False)
    history = [e for t in (old, closed) for e in svc.task_events(t.task_id, 1, 100).events]
    assert {r.event.event_id for r in everything.rows} == {e.event_id for e in history}
    assert everything.total == len(history) == 8
    assert "We talked. Plans to stay." in {r.event.reason for r in everything.rows}
    for page in (everything, _week(svc)):
        assert (page.calls.total, page.calls.accounts_talked_to) == (0, 0)
    assert _week(svc).rows == ()


def test_a_call_names_who_had_the_task_when_it_was_made(svc):
    first, second = (p.member_id for p in workflow.ASSIGNEES[:2])
    task = _started(svc, "approved", "in_progress")
    day = TODAY + timedelta(days=9)
    for who in (None, first, second, None):
        if who != svc.task(task.task_id).task.assignee_id:
            svc.assign(task.task_id, m3.AssignTaskRequest(assignee_id=who))
        svc.record_call(task.task_id, _call("no_answer", next_call_on=day))
    assert [r.assigned_to for r in _week(svc).rows] == [None, second, first, None]


@pytest.mark.parametrize(
    "days",
    [
        {"first_day": "2026-10-01"},
        {"last_day": "2026-10-01"},
        {"first_day": "2026-10-02", "last_day": "2026-10-01"},
        {"first_day": "2025-10-01", "last_day": "2026-10-02"},  # 367 days
        {"first_day": "1899-12-31", "last_day": "1900-01-01"},
        {"first_day": "2026-10-01T00:00:00Z", "last_day": "2026-10-02"},
    ],
)
def test_a_period_needs_two_days_in_order_and_at_most_a_year_apart(days):
    with pytest.raises(ValidationError):
        m3.EventQuery.model_validate(days)
    m3.EventQuery.model_validate({"first_day": "2025-10-01", "last_day": "2026-10-01"})


def test_agreed_calls_whose_day_has_passed_are_counted_apart_from_other_late_tasks(svc):
    agreed, tried, later = _several(svc, 3)
    svc.record_call(agreed.task_id, _call("call_back", next_call_on=TODAY + timedelta(days=1)))
    svc.record_call(tried.task_id, _call("no_answer", next_call_on=TODAY + timedelta(days=1)))
    svc.record_call(later.task_id, _call("call_back", next_call_on=TODAY + timedelta(days=9)))
    _advance(svc, 2)
    counts = svc.task_counts()
    assert (counts.agreed, counts.agreed_overdue, counts.overdue) == (2, 1, 2)
    assert _list(svc, agreed=True, overdue=True) == [agreed.task_id]
