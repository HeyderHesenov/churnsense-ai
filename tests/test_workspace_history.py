"""The workspace on the generated history (``deployment.v2_accounts: saas_history``).

The outcomes the data itself has are read from its file; the workspace holds only what a person
wrote. The rules here are those of the 500 accounts' workspace, and every expectation is worked
out from the data the process shows.
"""

from __future__ import annotations

import asyncio
import dataclasses
import json
import sqlite3
from collections import Counter
from datetime import timedelta
from uuid import uuid4

import pytest

from churnsense.config import Deployment, load_config
from churnsense.workspace import (
    accounts,
    public_api,
    workbench_api,
    workflow,
    workflow_store,
)
from churnsense.workspace import action_schemas as m3
from churnsense.workspace import outcome_schemas as m4
from churnsense.workspace import workflow_schemas as wf
from churnsense.workspace.data_files import api as files_api
from churnsense.workspace.workflow import WorkflowError, WorkflowService
from tests.public_v2 import build_app, client, factory_for, open_gate, running, tmpfs_root

SHARED = {public_api.SHARED_HEADER: public_api.SHARED}
WORKFLOW = "/api/v2/workflow"
#: What the cohorts' page will ask for; no page asks yet.
COHORTS = sorted(f"/api/v2{path}" for path in workbench_api.HISTORY_QUERY_PATHS)
#: What the plan asks of the scenario's 16 tasks (S25).
MIX = {
    "proposed": 4,
    "approved": 4,
    "in_progress": 3,
    "completed": 3,
    "dismissed": 1,
    "cancelled": 1,
}


@pytest.fixture
def service(history, tmp_path) -> WorkflowService:
    made = WorkflowService(workflow_store.Store(tmp_path / "local" / "workflow.sqlite3"))
    made.ensure_scenario()
    return made


def _window(service) -> dict:
    window = service.outcome_windows().windows[0]
    return {"window_start": window.window_start, "window_end": window.window_end}


def _held(service, table: str) -> int:
    with sqlite3.connect(service.store.path) as con:
        return con.execute(f"SELECT count(*) FROM {table}").fetchone()[0]


# --- the scenario ----------------------------------------------------------------------------------


def test_the_scenario_has_the_plans_tasks_and_one_pilot(service, history):
    tasks = service.tasks(m3.TaskListQuery(page_size=100)).rows
    assert Counter(task.status for task in tasks) == MIX
    assert len({task.account_id for task in tasks}) == len(tasks)
    assert {task.account_id for task in tasks} <= set(history.paying())
    assert len(service.experiments().experiments) == 1
    assert service.status().clock.today == history.as_of


def test_no_task_is_older_than_its_evidence_and_no_event_older_than_its_task(service, history):
    for row in service.tasks(m3.TaskListQuery(page_size=100)).rows:
        task = service.task(row.task_id).task
        assert task.evidence.assessment_as_of_date <= task.created.at.date() <= history.as_of
        events = service.task_events(row.task_id, 1, 100).events
        assert events
        assert all(task.created.at <= event.occurred_at for event in events)
        assert all(event.occurred_at.date() <= history.as_of for event in events)


def test_the_two_scenarios_have_names_of_their_own():
    versions = [s.version for s in (workflow._GENERATED_SCENARIO, workflow._HISTORY_SCENARIO)]
    assert len(set(versions)) == 2


# --- the data's outcomes and a person's ---------------------------------------------------------------


def test_the_datas_outcomes_are_shown_and_not_copied(service, history):
    shown = service.outcomes(wf.OutcomeFilters(), 1, 25)
    assert shown.total == len(history.outcomes()) > 1000
    assert _held(service, "outcomes") == 0
    pages = {row.outcome_id for row in service.outcomes(wf.OutcomeFilters(), shown.pages, 25).rows}
    assert pages and pages <= {o.outcome_id for o in history.outcomes()}


def test_the_measure_counts_what_the_records_say(service, history):
    window = _window(service)
    said = service.metrics(m4.RetentionMetricsQuery(**window, as_of=history.as_of))
    states = Counter(o.status for o in history.outcomes())
    assert said.coverage.counts.unknown == states["unknown"] > 0
    known = states["retained"] + states["churned"]
    assert (said.logo_retention.numerator, said.logo_retention.denominator) == (
        states["retained"],
        known,
    )


def test_a_correction_copies_only_its_own_record(service, history):
    window = _window(service)
    unknown = next(o for o in history.outcomes() if o.status == "unknown")
    before = service.metrics(m4.RetentionMetricsQuery(**window, as_of=history.as_of))
    corrected = service.correct_outcome(
        unknown.outcome_id,
        m4.CorrectOutcomeRequest(
            request_id=uuid4(),
            status="churned",
            ending_mrr="0",
            corrections_seen=0,
            reason="They told us they had left",
        ),
    )
    after = service.metrics(m4.RetentionMetricsQuery(**window, as_of=history.as_of))
    assert corrected.outcome_id == unknown.outcome_id and corrected.status == "churned"
    assert _held(service, "outcomes") == 1
    assert service.outcomes(wf.OutcomeFilters(), 1, 25).total == len(history.outcomes())
    assert after.logo_retention.denominator == before.logo_retention.denominator + 1
    assert after.logo_retention.numerator == before.logo_retention.numerator


def test_a_second_outcome_of_the_same_account_and_window_is_refused(service, history):
    held = history.outcomes()[0]
    again = m4.OutcomeSubmission(
        account_id=held.account_id,
        window_start=held.window_start,
        window_end=held.window_end,
        observed_on=held.window_end,
        status="retained",
        currency=held.currency,
        starting_mrr=held.starting_mrr,
        ending_mrr=held.starting_mrr,
    )
    with pytest.raises(WorkflowError) as refused:
        service.record_outcomes(m4.OutcomeImportRequest(outcomes=(again,)))
    assert refused.value.code == "outcomes_refused"
    assert "already have an outcome" in refused.value.problems[0]
    assert _held(service, "outcomes") == 0


def test_who_may_be_enrolled_are_the_paying_accounts(service, history):
    trial = service.experiments().experiments[0].definition
    said = service.eligible_accounts(trial.experiment_id, 1, 1, 25)
    assert said.total <= len(history.paying())
    assert {row.account_id for row in said.rows} <= set(history.paying())


# --- a workspace of the other accounts ----------------------------------------------------------------


@pytest.mark.parametrize("first", ["generated", "saas_history"])
def test_a_workspace_made_with_other_accounts_says_so_and_stays_as_it_is(
    first, history_file, tmp_path, monkeypatch
):
    """Neither set's page may show the other's tasks: it is refused by a code the page has words
    for, nothing in the file changes, and a reset, which keeps a copy, starts one of its own."""

    def show(name: str) -> None:
        cfg = load_config()
        cfg = dataclasses.replace(
            cfg, deployment=dataclasses.replace(cfg.deployment, v2_accounts=name)
        )
        monkeypatch.setattr(accounts, "load_config", lambda: cfg)

    path = tmp_path / "local" / "workflow.sqlite3"
    show(first)
    WorkflowService(workflow_store.Store(path)).ensure_scenario()

    def records() -> list[str]:
        with sqlite3.connect(path) as con:
            return list(con.iterdump())

    before = records()
    show("saas_history" if first == "generated" else "generated")
    other = WorkflowService(workflow_store.Store(path))
    other.ensure_scenario()
    for ask in (
        other.status,
        other.outcome_windows,
        lambda: other.tasks(m3.TaskListQuery()),
        lambda: other.advance_clock(wf.AdvanceClockRequest(days=1)),
    ):
        with pytest.raises(WorkflowError) as refused:
            ask()
        assert (refused.value.status, refused.value.code) == (409, "other_accounts")
    assert records() == before
    other.reset_scenario(lambda: workflow_store.backup(path))
    assert other.status().clock.today == accounts.chosen().as_of


# --- the public API ---------------------------------------------------------------------------------------


@pytest.fixture
def cfg(monkeypatch, history):
    shown = open_gate(monkeypatch)
    return dataclasses.replace(
        shown,
        deployment=Deployment(
            **{**dataclasses.asdict(shown.deployment), "v2_accounts": "saas_history"}
        ),
    )


def _app(cfg, root):
    make, made = factory_for(root)
    return build_app(cfg, make), made


def _run(coro):
    return asyncio.run(asyncio.wait_for(coro, 120))


def test_the_history_routes_are_there_only_with_the_history(tmp_path, monkeypatch, history):
    shown = open_gate(monkeypatch)
    app, _ = _app(shown, tmpfs_root(tmp_path))
    with_history = set(app.openapi()["paths"])
    assert with_history > set(COHORTS)
    monkeypatch.setattr(accounts, "load_config", load_config)
    app, _ = _app(shown, tmpfs_root(tmp_path, "another"))
    without = set(app.openapi()["paths"])
    assert without < with_history
    added = with_history - without
    assert {p.split("/")[3] for p in added} == {"accounts", "cohorts", "imports"}
    # Of the Data Hub only the example's two reads: the check of a visitor's files is always there.
    assert {p for p in added if "/imports/" in p} == {files_api.EXAMPLE_PATH, files_api.SAMPLE_PATH}


def test_thirty_three_visitors_who_only_read_open_no_workspace(tmp_path, cfg, history):
    account = history.paying()[0]
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)
    window = "window_start=2026-09-27&window_end=2026-10-25&as_of=2026-10-25"
    pages = [
        ["/api/v2/portfolio/summary"],
        [
            "/api/v2/accounts?sort=call_order&page=1&page_size=25",
            f"{WORKFLOW}/status",
            f"{WORKFLOW}/tasks?status=proposed&sort=call_day_asc&page_size=100",
        ],
        [
            f"/api/v2/accounts/{account}",
            f"/api/v2/accounts/{account}/year",
            f"{WORKFLOW}/accounts/{account}/playbooks",
        ],
        [f"{WORKFLOW}/retention-metrics?{window}", f"{WORKFLOW}/outcomes?page=1&page_size=10"],
        COHORTS,
    ]

    async def main():
        async with running(app):
            before = sorted(p.name for p in root.path.iterdir())
            for n in range(1, 34):
                async with client(app, f"127.0.0.{n + 1}") as visitor:
                    for page in pages:
                        answers = await asyncio.gather(
                            *(visitor.get(path, headers=SHARED) for path in page)
                        )
                        assert [a.status_code for a in answers] == [200] * len(page), n
                    assert not visitor.cookies
            assert not any(made[0].counts().values())
            assert sorted(p.name for p in root.path.iterdir()) == before

    _run(main())


def test_a_search_finds_an_account_by_its_name_and_its_id(tmp_path, cfg, history):
    app, _ = _app(cfg, tmpfs_root(tmp_path))
    account = history.paying()[7]
    name = json.loads(history.detail(account).body)["account_name"]

    async def main():
        async with running(app), client(app) as visitor:
            for text in (account, account.lower(), name, name.split("#")[1]):
                answer = await visitor.get("/api/v2/accounts", params={"q": text})
                assert answer.status_code == 200, answer.text
                assert account in {row["account_id"] for row in answer.json()["rows"]}, text

    _run(main())


@pytest.mark.parametrize("old", ["DEMO-ACC-000188", "SYN-99999", "SYN-1", "nothing"])
def test_an_account_that_is_not_in_the_data_is_said_to_be_absent(tmp_path, cfg, history, old):
    app, _ = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as visitor:
            for path in (f"/api/v2/accounts/{old}", f"/api/v2/accounts/{old}/year"):
                answer = await visitor.get(path)
                assert answer.status_code == 404
                assert "not in the demo data" in answer.text

    _run(main())


def test_the_calendar_moves_on_from_the_datas_last_day(service, history):
    service.advance_clock(wf.AdvanceClockRequest(days=7))
    assert service.status().clock.today == history.as_of + timedelta(days=7)
