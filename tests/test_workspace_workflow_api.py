"""The workflow preview over HTTP: where it is served, what guards it, and the journeys it serves.

Three switches must all hold: the preview's (``CHURNSENSE_V2_DATA_HUB_PREVIEW=1``),
the workflow's (``CHURNSENSE_V2_WORKFLOW_PREVIEW=1``) and a ``local`` deployment.
Every request passes the service's own layers. Each test uses its own temporary
database (``CHURNSENSE_V2_WORKFLOW_DB``), never the preview's.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import textwrap
import uuid
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import State

from churnsense.config import PROJECT_ROOT, load_config
from churnsense.workspace import api as preview_api
from churnsense.workspace import workflow, workflow_api, workflow_schemas, workflow_store

PREFIX = workflow_api.PREFIX
LOCAL = "http://localhost"
LOOPBACK = ("127.0.0.1", 50000)
BOTH = {preview_api.FLAG: "1", workflow_api.FLAG: "1"}
DEPLOY_CONFIG = PROJECT_ROOT / "configs" / "deploy.yaml"


def _paths(app) -> set[str]:
    app.openapi_schema = None
    return set(app.openapi()["paths"])


def _workflow_paths(app) -> set[str]:
    return {p for p in _paths(app) if p.startswith(PREFIX)}


@pytest.fixture
def app(monkeypatch, tmp_path) -> Iterator:
    """The service's own application with the whole V2 preview installed, for this test only."""
    from churnsense.api import main as api_main
    from churnsense.api import middleware

    monkeypatch.setenv(workflow_store.DB_ENV, str(tmp_path / "workflow.sqlite3"))
    monkeypatch.setattr(workflow_api, "_services", {})
    application = api_main.app
    routes = list(application.router.routes)
    handlers = dict(application.exception_handlers)
    # The paths install registers live on the application: put its state back afterwards.
    # A copy of what it holds (``State`` keeps it in ``_state``; iterating it gives names
    # only): the front end's chosen build (``spa.install``) is there already.
    monkeypatch.setattr(application, "state", State(dict(application.state._state)))
    monkeypatch.setattr(middleware, "RATE_LIMITS", {})
    application.openapi_schema = None
    assert preview_api.install(application, BOTH)
    application.middleware_stack = None  # rebuilt with the workflow's error handler
    yield application
    application.router.routes[:] = routes
    application.exception_handlers.clear()
    application.exception_handlers.update(handlers)
    application.middleware_stack = None
    application.dependency_overrides.clear()
    application.openapi_schema = None


@pytest.fixture
def client(app) -> TestClient:
    return TestClient(app, base_url=LOCAL, client=LOOPBACK)


# --- where it is served -------------------------------------------------------------------------


def test_the_workflow_is_off_by_default():
    from churnsense.api import main as api_main

    assert workflow_api.FLAG not in os.environ
    assert not _workflow_paths(api_main.app)


@pytest.mark.parametrize(
    "environ",
    [
        {preview_api.FLAG: "1"},  # the preview alone: M1 and M2, no workflow
        {workflow_api.FLAG: "1"},  # the workflow switch alone opens nothing
        {preview_api.FLAG: "1", workflow_api.FLAG: "true"},
        {preview_api.FLAG: "1", workflow_api.FLAG: ""},
        {preview_api.FLAG: "0", workflow_api.FLAG: "1"},
    ],
)
def test_every_switch_is_needed(environ, monkeypatch):
    from fastapi import FastAPI

    fresh = FastAPI()
    preview_api.install(fresh, environ, load_config())
    assert not _workflow_paths(fresh)
    assert not workflow_api.workflow_enabled(environ, load_config())


def test_a_public_demo_never_installs_it_even_with_every_switch():
    from fastapi import FastAPI

    fresh = FastAPI()
    assert not preview_api.install(fresh, BOTH, load_config(DEPLOY_CONFIG))
    assert not [p for p in _paths(fresh) if p.startswith("/api/v2")]


def test_the_deploy_configuration_sets_no_switch():
    text = DEPLOY_CONFIG.read_text(encoding="utf-8") + (
        PROJECT_ROOT / "deploy" / "Caddyfile"
    ).read_text(encoding="utf-8")
    for flag in (preview_api.FLAG, workflow_api.FLAG, workflow_store.DB_ENV):
        assert flag not in text
    for path in (PROJECT_ROOT / "deploy").rglob("*"):
        if path.is_file():
            assert workflow_api.FLAG not in path.read_text(encoding="utf-8", errors="ignore"), path


def test_the_workflow_lists_spend_the_query_budget(client, monkeypatch):
    from churnsense.api import middleware
    from churnsense.config import RateLimit

    monkeypatch.setattr(middleware, "RATE_LIMITS", {"query": RateLimit(burst=1, per_seconds=3600)})
    assert client.get(f"{PREFIX}/tasks").status_code == 200
    answer = client.get(f"{PREFIX}/retention-metrics")
    assert answer.status_code == 429 and "Retry-After" in answer.headers
    assert client.get(f"{PREFIX}/events").status_code == 429
    # The status is one small read, not budgeted.
    assert client.get(f"{PREFIX}/status").status_code == 200


def test_installing_on_one_application_registers_nothing_on_another(app):
    """The local paths belong to the application they were installed on, not to the process."""
    from fastapi import FastAPI

    from churnsense.api import middleware

    fresh = FastAPI()
    assert middleware.local_query_paths(fresh) == frozenset()
    assert middleware.local_query_paths(app) >= workflow_api.QUERY_PATHS
    other = FastAPI()
    assert preview_api.install(other, BOTH, load_config())
    assert middleware.local_query_paths(other) >= workflow_api.QUERY_PATHS
    assert middleware.local_query_paths(fresh) == frozenset()
    assert middleware.local_upload_paths(fresh) == frozenset()


def test_both_switches_in_a_local_deployment_serve_the_workflow(app, client):
    from churnsense.api import middleware

    paths = _workflow_paths(app)
    assert f"{PREFIX}/tasks" in paths and f"{PREFIX}/retention-metrics" in paths
    assert middleware.local_query_paths(app) >= workflow_api.QUERY_PATHS
    assert client.get(f"{PREFIX}/status").status_code == 200


def test_mounted_by_hand_in_a_public_demo_every_route_answers_404(client, monkeypatch):
    from churnsense.workspace import api as module

    monkeypatch.setattr(module, "load_config", lambda: load_config(DEPLOY_CONFIG))
    for path in ("/status", "/tasks", "/playbooks", "/experiments", "/outcome-windows"):
        assert client.get(PREFIX + path).status_code == 404


_SERVICE = textwrap.dedent(
    """
    import json
    from fastapi.testclient import TestClient
    from churnsense.api import main, middleware
    middleware.RATE_LIMITS = {}
    client = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5))
    documented = main.app.openapi()["paths"]
    print(json.dumps({
        "workflow": sorted(p for p in documented if p.startswith("/api/v2/workflow")),
        "v2": sorted(p for p in documented if p.startswith("/api/v2")),
        "v1": "/api/customers" in documented and "/predict" in documented,
        "status": client.get("/api/v2/workflow/status").status_code,
    }))
    """
)


def _service(env: dict[str, str]) -> dict:
    clean = {k: v for k, v in os.environ.items() if not k.startswith("CHURNSENSE_")}
    done = subprocess.run(
        [sys.executable, "-c", _SERVICE],
        env={**clean, **env},
        capture_output=True,
        text=True,
        cwd=PROJECT_ROOT,
        check=True,
        timeout=180,
    )
    return json.loads(done.stdout.strip().splitlines()[-1])


def test_the_service_started_with_every_switch_serves_it_and_v1_as_before(
    tmp_path, deploy_config_gate_shut
):
    on = _service({**BOTH, workflow_store.DB_ENV: str(tmp_path / "w.sqlite3")})
    assert on["workflow"] and on["v1"] and on["status"] == 200
    preview_only = _service(
        {preview_api.FLAG: "1", workflow_store.DB_ENV: str(tmp_path / "x.sqlite3")}
    )
    assert preview_only["workflow"] == [] and preview_only["v2"] and preview_only["status"] == 404
    public = _service(
        {
            **BOTH,
            # the deployed demo with its V2 gate shut: what the switches alone would add
            "CHURNSENSE_CONFIG": str(deploy_config_gate_shut),
            workflow_store.DB_ENV: str(tmp_path / "y.sqlite3"),
        }
    )
    assert public["v2"] == [] and public["status"] == 404
    assert not (tmp_path / "x.sqlite3").exists() and not (tmp_path / "y.sqlite3").exists()


# --- what guards it -------------------------------------------------------------------------------


def _attention_account(client) -> tuple[str, str]:
    row = client.get("/api/v2/accounts", params={"level": "attention", "page_size": 1}).json()[
        "rows"
    ][0]
    found = client.get(f"{PREFIX}/accounts/{row['account_id']}/playbooks").json()
    return row["account_id"], found["applicable"][0]["playbook"]["playbook_id"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("status", "approved"),
        ("evidence", {}),
        ("actor_id", "6f1b8f8e-4a77-5b0e-9d0a-2b9b3c1f7e10"),
        ("created_at", "2026-12-01T00:00:00Z"),
        ("mrr", "100.00"),
        ("organization_id", "x"),
    ],
)
def test_a_body_with_a_server_derived_field_is_refused(client, field, value):
    account, playbook = _attention_account(client)
    answer = client.post(
        f"{PREFIX}/tasks", json={"account_id": account, "playbook_id": playbook, field: value}
    )
    assert answer.status_code == 422
    assert client.get(f"{PREFIX}/tasks/counts").json()["proposed"] == 4  # the scenario's own


def test_an_outcome_cannot_name_its_source_and_an_enrollment_cannot_name_an_arm(client):
    outcome = {
        "account_id": "DEMO-ACC-000001",
        "window_start": "2026-09-01",
        "window_end": "2026-10-01",
        "observed_on": "2026-10-01",
        "status": "retained",
        "currency": "USD",
        "starting_mrr": "10.00",
        "ending_mrr": "10.00",
    }
    for extra in ({"source_system": "synthetic_demo"}, {"provenance": {}}):
        body = {"outcomes": [{**outcome, **extra}]}
        assert client.post(f"{PREFIX}/outcomes", json=body).status_code == 422
    assert (
        client.post(
            f"{PREFIX}/outcomes", json={"outcomes": [{**outcome, "starting_mrr": 10.0}]}
        ).status_code
        == 422
    )
    experiment = client.get(f"{PREFIX}/experiments").json()["experiments"][0]["definition"]
    path = f"{PREFIX}/experiments/{experiment['experiment_id']}/versions/1/assignments"
    body = {"account_ids": ["DEMO-ACC-000001"], "arm": "treatment"}
    assert client.post(path, json=body).status_code == 422


def test_a_state_change_from_another_site_is_refused(client):
    account, playbook = _attention_account(client)
    answer = client.post(
        f"{PREFIX}/tasks",
        json={"account_id": account, "playbook_id": playbook},
        headers={"Origin": "https://evil.example"},
    )
    assert answer.status_code == 403
    answer = client.post(
        f"{PREFIX}/clock/advance", json={"days": 1}, headers={"Sec-Fetch-Site": "same-site"}
    )
    assert answer.status_code == 403


def test_a_refusal_carries_its_rule_code_and_reason(client):
    account, playbook = _attention_account(client)
    task = client.post(f"{PREFIX}/tasks", json={"account_id": account, "playbook_id": playbook})
    assert task.status_code == 201
    task_id = task.json()["task"]["task_id"]
    answer = client.post(f"{PREFIX}/tasks/{task_id}/transitions", json={"to_status": "completed"})
    assert answer.status_code == 422
    body = answer.json()
    assert body["error"] == "approval_required"
    assert body["problems"] == [body["detail"]]
    duplicate = client.post(
        f"{PREFIX}/tasks", json={"account_id": account, "playbook_id": playbook}
    )
    assert (duplicate.status_code, duplicate.json()["error"]) == (409, "duplicate_open_task")
    assert (
        client.get(f"{PREFIX}/tasks/{workflow.PRINCIPAL.member_id}").json()["error"] == "not_found"
    )
    assert client.get(f"{PREFIX}/tasks", params={"colour": "red"}).status_code == 422


def _uncalled(client) -> dict:
    """The scenario's task in progress that nobody has called about yet."""
    rows = client.get(f"{PREFIX}/tasks", params={"status": "in_progress"}).json()["rows"]
    (task,) = [r for r in rows if r["last_contact"] is None]
    return task


def test_a_call_over_http_is_refused_with_a_sentence_or_changes_the_task(client):
    task = _uncalled(client)
    path = f"{PREFIX}/tasks/{task['task_id']}"
    today = client.get(f"{PREFIX}/status").json()["clock"]["today"]
    refused = client.post(f"{path}/calls", json={"result": "no_answer"})
    assert (refused.status_code, refused.json()["error"]) == (422, "next_call_required")
    assert refused.json()["problems"] == [
        "a call without a talk needs the day of the next call",
    ]
    # Nothing the service decides can be sent, and no other result.
    for extra in ({"actor_id": task["task_id"]}, {"on": today}, {"result": "voicemail"}):
        body = {"result": "no_answer", "next_call_on": today, **extra}
        assert client.post(f"{path}/calls", json=body).status_code == 422
    assert client.get(path).json()["tries"] == {"count": 0, "last": None}
    tried = client.post(f"{path}/calls", json={"result": "no_answer", "next_call_on": today})
    assert tried.status_code == 200
    assert tried.json()["task"]["next_call_on"] == today
    assert tried.json()["tries"] == {
        "count": 1,
        "last": {"on": today, "result": "no_answer", "said": None},
    }
    talked = client.post(f"{path}/calls", json={"result": "talked", "said": "not_sure"})
    assert talked.json()["task"]["completed"]["said"] == "not_sure"
    assert client.get(path).json() == talked.json()


def test_a_save_sent_again_over_http_writes_nothing_new(client):
    task = client.get(f"{PREFIX}/tasks", params={"status": "in_progress"}).json()["rows"][0]
    path = f"{PREFIX}/tasks/{task['task_id']}"
    today = client.get(f"{PREFIX}/status").json()["clock"]["today"]
    call = {"result": "talked", "said": "not_sure", "request_id": str(uuid.uuid4())}
    first = client.post(f"{path}/calls", json=call)
    # An ID is an ID in either case of its letters.
    again = client.post(f"{path}/calls", json={**call, "request_id": call["request_id"].upper()})
    assert (first.status_code, again.status_code) == (200, 200)
    assert again.json() == first.json()
    plan = {"due_date": today, "request_id": str(uuid.uuid4())}
    made = [client.post(f"{path}/next-call", json=plan) for _ in range(2)]
    assert [m.status_code for m in made] == [201, 201]
    assert made[0].json() == made[1].json()
    other = client.post(f"{path}/next-call", json={**plan, "request_id": call["request_id"]})
    assert (other.status_code, other.json()["error"]) == (409, "request_id_reused")
    assert client.post(f"{path}/calls", json={**call, "request_id": "x"}).status_code == 422


def test_a_next_call_is_planned_and_found_again_over_http(client):
    task = _uncalled(client)
    path = f"{PREFIX}/tasks/{task['task_id']}"
    today = client.get(f"{PREFIX}/status").json()["clock"]["today"]
    refused = client.post(f"{path}/next-call", json={"due_date": today})
    assert (refused.status_code, refused.json()["error"]) == (422, "talk_required")
    client.post(f"{path}/calls", json={"result": "talked", "said": "plans_to_leave"})
    for body in ({}, {"due_date": None}, {"due_date": today, "follows": task["task_id"]}):
        assert client.post(f"{path}/next-call", json=body).status_code == 422
    planned = client.post(f"{path}/next-call", json={"due_date": today})
    assert planned.status_code == 201
    made = planned.json()["task"]
    assert (made["status"], made["follows"], made["due_date"]) == (
        "approved",
        task["task_id"],
        today,
    )
    assert client.get(path).json()["followed_by"]["task_id"] == made["task_id"]
    agreed = client.get(f"{PREFIX}/tasks", params={"agreed": "true", "sort": "call_day_asc"})
    # Its day is today: before the scenario's own agreed call, on Thursday.
    assert agreed.json()["rows"][0]["task_id"] == made["task_id"]
    assert agreed.json()["total"] == 2
    assert agreed.json()["rows"][0]["last_contact"] == {
        "on": today,
        "result": "talked",
        "said": "plans_to_leave",
    }
    counts = client.get(f"{PREFIX}/tasks/counts").json()
    assert (counts["agreed"], counts["overdue"]) == (2, 0)
    assert client.get(f"{PREFIX}/tasks", params={"overdue": "maybe"}).status_code == 422


def _all_tasks(client, **query) -> list[dict]:
    rows, page = [], 1
    while True:
        answer = client.get(f"{PREFIX}/tasks", params={**query, "page": page, "page_size": 3})
        assert answer.status_code == 200, answer.text
        rows += answer.json()["rows"]
        if page == answer.json()["pages"]:
            assert answer.json()["total"] == len(rows)
            return rows
        page += 1


def test_a_task_and_its_events_name_the_account_as_the_accounts_own_page_does(client):
    """The same name, amount and currency, byte for byte: both pages show the one answer."""
    tasks = _all_tasks(client)
    assert tasks
    for row in tasks:
        account = client.get(f"/api/v2/accounts/{row['account_id']}").json()["latest"]
        assert row["account_name"] is not None
        assert {k: row[k] for k in ("account_name", "mrr", "currency")} == {
            k: account[k] for k in ("account_name", "mrr", "currency")
        }
    names = {t["account_id"]: t["account_name"] for t in tasks}
    events = client.get(f"{PREFIX}/events", params={"page_size": 100}).json()["rows"]
    assert events
    assert all(e["account_name"] == names[e["account_id"]] for e in events)


def test_tasks_are_filtered_by_currency_and_ordered_by_amount_only_within_one(client):
    from decimal import Decimal

    tasks = _all_tasks(client)
    currencies = {t["currency"] for t in tasks}
    assert len(currencies) > 1
    for currency in currencies:
        rows = _all_tasks(client, currency=currency, sort="mrr_desc")
        assert {r["task_id"] for r in rows} == {
            t["task_id"] for t in tasks if t["currency"] == currency
        }
        amounts = [Decimal(r["mrr"]) for r in rows]
        assert amounts == sorted(amounts, reverse=True)
    refused = client.get(f"{PREFIX}/tasks", params={"sort": "mrr_desc"})
    assert (refused.status_code, refused.json()["error"]) == (422, "invalid_input")
    assert "needs a currency filter" in refused.text
    for wrong in ("usd", "EURO", ""):
        assert client.get(f"{PREFIX}/tasks", params={"currency": wrong}).status_code == 422
    twice = client.get(f"{PREFIX}/tasks", params=[("currency", "EUR"), ("currency", "USD")])
    assert twice.status_code == 422


def test_a_date_moved_twice_from_one_day_moves_once_over_http(client):
    from datetime import date, timedelta

    today = _today(client)
    path = f"{PREFIX}/clock/advance"
    answers = [client.post(path, json={"days": 7, "from_day": today}) for _ in range(2)]
    assert [a.status_code for a in answers] == [200, 200]
    after = (date.fromisoformat(today) + timedelta(days=7)).isoformat()
    assert [a.json()["today"] for a in answers] == [after, after] == [_today(client)] * 2
    for wrong in ("", "tomorrow", 5):
        assert client.post(path, json={"days": 1, "from_day": wrong}).status_code == 422


def test_the_last_seven_days_are_the_events_every_task_has_in_them(client):
    from datetime import date, timedelta

    today = _today(client)
    first = (date.fromisoformat(today) - timedelta(days=6)).isoformat()
    path = f"{PREFIX}/events"
    week = client.get(path, params={"page_size": 100}).json()
    assert (week["first_day"], week["last_day"], week["calls_only"]) == (first, today, False)
    tasks = client.get(f"{PREFIX}/tasks", params={"page_size": 100}).json()["rows"]
    accounts = {t["task_id"]: t["account_id"] for t in tasks}
    expected = {
        e["event_id"]: (t, e)
        for t in accounts
        for e in client.get(f"{PREFIX}/tasks/{t}/events").json()["events"]
        if first <= e["occurred_at"][:10] <= today
    }
    assert len(expected) == week["total"] == len(week["rows"])
    for row in week["rows"]:
        task_id, event = expected[row["event"]["event_id"]]
        assert (row["event"], row["account_id"]) == (event, accounts[task_id])
    calls = [e for _, e in expected.values() if e["result"]]
    assert calls  # the scenario has some
    assert week["calls"]["total"] == len(calls)
    for key, field in (("by_result", "result"), ("by_said", "said")):
        assert week["calls"][key] == {
            name: sum(e[field] == name for e in calls) for name in week["calls"][key]
        }
    listed = client.get(path, params={"calls_only": "true", "first_day": first, "last_day": today})
    assert [r["event"]["event_id"] for r in listed.json()["rows"]] == [
        r["event"]["event_id"] for r in week["rows"] if r["event"]["result"]
    ]
    assert listed.json()["calls"] == week["calls"]


@pytest.mark.parametrize(
    ("params", "status"),
    [
        ({"first_day": "2026-10-01"}, 422),
        ({"first_day": "2026-10-02", "last_day": "2026-10-01"}, 422),
        ({"first_day": "2025-01-01", "last_day": "2026-10-01"}, 422),
        ({"first_day": "1790000000", "last_day": "2026-10-01"}, 422),
        ({"calls_only": "maybe"}, 422),
        ({"page_size": "101"}, 422),
        ({"outcome": "kept"}, 422),
    ],
)
def test_a_period_that_is_not_one_is_refused(client, params, status):
    assert client.get(f"{PREFIX}/events", params=params).status_code == status


def test_a_body_over_the_json_limit_is_refused_unread(client):
    from churnsense.api import middleware

    huge = "x" * (middleware.SMALL_BODY_BYTES + 1)
    answer = client.post(
        f"{PREFIX}/outcomes", content=huge, headers={"Content-Type": "application/json"}
    )
    assert answer.status_code == 413


def test_the_workflow_openapi_text_makes_no_causal_claim(app):
    from tests.test_wording import _offending

    app.openapi_schema = None
    schema = app.openapi()
    text = json.dumps({p: v for p, v in schema["paths"].items() if p.startswith(PREFIX)})
    assert not _offending(text)


# --- the journeys ---------------------------------------------------------------------------------


def test_journey_act_a_task_from_proposal_to_completion_survives_a_restart(client, monkeypatch):
    account, playbook = _attention_account(client)
    status = client.get(f"{PREFIX}/status").json()
    assert (status["authentication"], status["tenant_isolation"]) == ("none", "none")
    assignee = status["assignees"][0]["member_id"]
    created = client.post(f"{PREFIX}/tasks", json={"account_id": account, "playbook_id": playbook})
    task_id = created.json()["task"]["task_id"]
    evidence = created.json()["task"]["evidence"]
    assert evidence["account_level"] == "attention" and evidence["trigger_codes"]
    assert (
        client.post(
            f"{PREFIX}/tasks/{task_id}/assignee", json={"assignee_id": assignee}
        ).status_code
        == 200
    )
    for target in ("approved", "in_progress", "completed"):
        answer = client.post(f"{PREFIX}/tasks/{task_id}/transitions", json={"to_status": target})
        assert answer.status_code == 200, answer.json()
    # A new service on the same file: what a reload after an API restart reads.
    monkeypatch.setattr(workflow_api, "_services", {})
    detail = client.get(f"{PREFIX}/tasks/{task_id}").json()
    assert detail["task"]["status"] == "completed" and detail["next_statuses"] == []
    assert detail["task"]["assignee_id"] == assignee
    events = client.get(f"{PREFIX}/tasks/{task_id}/events").json()["events"]
    assert [e["action"] for e in events] == [
        "task_proposed",
        "task_assigned",
        "status_changed",
        "status_changed",
        "status_changed",
    ]
    listed = client.get(f"{PREFIX}/accounts/{account}/playbooks").json()
    assert task_id in {t["task_id"] for t in listed["tasks"]}


def test_journey_measure_create_enroll_mature_generate_and_analyze(client):
    today = client.get(f"{PREFIX}/status").json()["clock"]["today"]
    design = {
        "name": "Check-in pilot",
        "objective": "Describe logo retention by arm.",
        "hypothesis": "The arms show different logo retention.",
        "arms": [
            {"arm": "control", "allocation_percent": 50, "description": "As usual."},
            {"arm": "treatment", "allocation_percent": 50, "description": "A check-in."},
        ],
        "enrollment_start": today,
        "enrollment_end": today,
        "outcome_window_days": 14,
    }
    created = client.post(f"{PREFIX}/experiments", json=design)
    assert created.status_code == 201, created.json()
    experiment_id = created.json()["experiment_id"]
    version = f"{PREFIX}/experiments/{experiment_id}/versions/1"
    eligible = client.get(f"{version}/eligible-accounts", params={"page_size": 30}).json()
    ids = [r["account_id"] for r in eligible["rows"]]
    enrolled = client.post(f"{version}/assignments", json={"account_ids": ids})
    assert enrolled.status_code == 201
    assert {a["arm"] for a in enrolled.json()["assignments"]} <= {"control", "treatment"}
    early = client.post(f"{version}/synthetic-outcomes").json()
    assert (early["recorded"], early["immature"]) == (0, 30)
    assert client.post(f"{PREFIX}/clock/advance", json={"days": 14}).status_code == 200
    made = client.post(f"{version}/synthetic-outcomes").json()
    assert made["recorded"] + made["left_missing"] == 30
    new_today = client.get(f"{PREFIX}/status").json()["clock"]["today"]
    analysis = client.get(f"{version}/analysis", params={"as_of": new_today}).json()
    assert analysis["causal_interpretation"] == "not_established"
    assert analysis["statistical_inference"] == "not_performed"
    assert analysis["control"]["missing"] + analysis["treatment"]["missing"] == made["left_missing"]

    def keys(value) -> set[str]:
        if isinstance(value, dict):
            return set(value) | {k for v in value.values() for k in keys(v)}
        if isinstance(value, list):
            return {k for v in value for k in keys(v)}
        return set()

    for name in keys(analysis):
        assert not any(w in name for w in ("p_value", "winner", "lift", "significan", "effect"))


def test_journey_connect_a_completed_scenario_task_to_its_outcome(client):
    completed = client.get(f"{PREFIX}/tasks", params={"status": "completed"}).json()["rows"]
    linked = []
    for task in completed:
        candidates = client.get(f"{PREFIX}/tasks/{task['task_id']}/outcome-candidates").json()
        for candidate in candidates["candidates"]:
            answer = client.post(
                f"{PREFIX}/task-outcome-links",
                json={"task_id": task["task_id"], "outcome_id": candidate["outcome"]["outcome_id"]},
            )
            assert answer.status_code == 201
            linked.append(answer.json())
    assert linked
    assert {a["interpretation"] for a in linked} == {"observed_temporal_association"}
    listing = client.get(f"{PREFIX}/task-outcome-links").json()
    assert "does not show that the task changed the outcome" in listing["note"]


def test_a_link_to_a_record_that_does_not_exist_or_by_no_id_writes_nothing(client):
    completed = client.get(f"{PREFIX}/tasks", params={"status": "completed"}).json()["rows"][0]
    missing = "00000000-0000-0000-0000-00000000dead"
    for body, status, code in (
        ({"task_id": missing, "outcome_id": missing}, 404, "not_found"),
        ({"task_id": completed["task_id"], "outcome_id": missing}, 404, "not_found"),
        ({"task_id": "not-an-id", "outcome_id": missing}, 422, None),
        ({"task_id": completed["task_id"]}, 422, None),
    ):
        answer = client.post(f"{PREFIX}/task-outcome-links", json=body)
        assert answer.status_code == status, body
        if code:
            assert answer.json()["error"] == code
        assert missing not in answer.text  # an answer never repeats the ID it was sent
    assert client.get(f"{PREFIX}/task-outcome-links").json()["associations"] == []


def test_retention_metrics_and_coverage_over_http_keep_decimals_and_currencies(client):
    window = client.get(f"{PREFIX}/outcome-windows").json()["windows"][0]
    params = {
        "window_start": window["window_start"],
        "window_end": window["window_end"],
        "as_of": client.get(f"{PREFIX}/status").json()["clock"]["today"],
    }
    metrics = client.get(f"{PREFIX}/retention-metrics", params=params).json()
    assert {r["currency"] for r in metrics["revenue"]} == {"EUR", "GBP", "USD"}
    for r in metrics["revenue"]:
        assert isinstance(r["grr"]["numerator"], str) and isinstance(r["nrr"]["percent"], str)
    coverage = client.get(f"{PREFIX}/coverage", params=params).json()
    assert coverage == metrics["coverage"]
    bad = client.get(
        f"{PREFIX}/retention-metrics", params={**params, "window_end": params["window_start"]}
    )
    assert bad.status_code == 422


# --- the simulated date over HTTP ---------------------------------------------------------------


def _today(client) -> str:
    return client.get(f"{PREFIX}/status").json()["clock"]["today"]


def test_the_date_opens_on_the_m2_snapshot_and_moves_only_when_moved(client, monkeypatch):
    first = client.get(f"{PREFIX}/status").json()
    assert first["clock"]["today"] == workflow.SCENARIO_TODAY.isoformat()
    assert first["evidence_max_age_days"] == workflow.MAX_EVIDENCE_AGE_DAYS
    for _ in range(3):
        assert client.get(f"{PREFIX}/status").json()["clock"] == first["clock"]
    moved = client.post(f"{PREFIX}/clock/advance", json={"days": 2}).json()
    assert moved["today"] == "2026-11-02"
    monkeypatch.setattr(workflow_api, "_services", {})  # an API restart: a new service, one file
    assert client.get(f"{PREFIX}/status").json()["clock"] == moved


# --- the measurement date ------------------------------------------------------------------------


@pytest.mark.parametrize(("offset", "status"), [(-1, 200), (0, 200), (1, 422)])
def test_a_measurement_date_after_the_simulated_date_is_refused_over_http(client, offset, status):
    from datetime import date, timedelta

    window = client.get(f"{PREFIX}/outcome-windows").json()["windows"][0]
    pilot = client.get(f"{PREFIX}/experiments").json()["experiments"][0]["definition"]
    as_of = (date.fromisoformat(_today(client)) + timedelta(days=offset)).isoformat()
    window_params = {
        "window_start": window["window_start"],
        "window_end": window["window_end"],
        "as_of": as_of,
    }
    version = f"{PREFIX}/experiments/{pilot['experiment_id']}/versions/1"
    for answer in (
        client.get(f"{PREFIX}/retention-metrics", params=window_params),
        client.get(f"{PREFIX}/coverage", params=window_params),
        client.get(f"{version}/analysis", params={"as_of": as_of}),
    ):
        assert answer.status_code == status, answer.json()
        if status == 422:
            assert answer.json()["error"] == "as_of_after_today"


# --- overlapping experiments and stale evidence over HTTP ----------------------------------------


def _design(client, name: str, days: int = 30) -> str:
    today = _today(client)
    answer = client.post(
        f"{PREFIX}/experiments",
        json={
            "name": name,
            "objective": "Describe logo retention by arm.",
            "hypothesis": "The arms show different logo retention.",
            "arms": [
                {"arm": "control", "allocation_percent": 50, "description": "As usual."},
                {"arm": "treatment", "allocation_percent": 50, "description": "A check-in."},
            ],
            "enrollment_start": today,
            "enrollment_end": today,
            "outcome_window_days": days,
        },
    )
    assert answer.status_code == 201, answer.json()
    return f"{PREFIX}/experiments/{answer.json()['experiment_id']}/versions/1"


def test_an_overlapping_enrollment_is_a_409_that_names_no_other_experiment(client):
    first, second = _design(client, "Private pilot A"), _design(client, "Private pilot B")
    account = client.get(f"{first}/eligible-accounts").json()["rows"][0]["account_id"]
    assert client.post(f"{first}/assignments", json={"account_ids": [account]}).status_code == 201
    answer = client.post(f"{second}/assignments", json={"account_ids": [account]})
    assert answer.status_code == 409
    body = answer.json()
    assert body["error"] == "enrolled_elsewhere"
    text = json.dumps(body)
    assert "Private pilot A" not in text and first.split("/")[-3] not in text
    offered = client.get(f"{second}/eligible-accounts", params={"page_size": 100}).json()
    assert account not in {r["account_id"] for r in offered["rows"]}
    assert offered["excluded"]["overlapping_assignment"] >= 1


def test_stale_evidence_is_refused_for_a_new_task_and_a_new_enrollment(client):
    playbooks = None
    for task in client.get(f"{PREFIX}/tasks", params={"page_size": 100}).json()["rows"]:
        found = client.get(f"{PREFIX}/accounts/{task['account_id']}/playbooks").json()
        if any(p["open_task_id"] is None for p in found["applicable"]):
            playbooks = found
            break
    assert playbooks is not None
    assert client.post(f"{PREFIX}/clock/advance", json={"days": 31}).status_code == 200
    account = playbooks["account_id"]
    found = client.get(f"{PREFIX}/accounts/{account}/playbooks").json()
    assert found["evidence"] == {
        "as_of_date": workflow.SCENARIO_TODAY.isoformat(),
        "age_days": 31,
        "max_age_days": 30,
        "stale": True,
    }
    free = next(p for p in found["applicable"] if p["open_task_id"] is None)
    answer = client.post(
        f"{PREFIX}/tasks",
        json={"account_id": account, "playbook_id": free["playbook"]["playbook_id"]},
    )
    assert (answer.status_code, answer.json()["error"]) == (422, "stale_assessment")
    version = _design(client, "Too late")
    offered = client.get(f"{version}/eligible-accounts").json()
    assert offered["total"] == 0 and offered["excluded"]["stale_assessment"] > 0
    answer = client.post(f"{version}/assignments", json={"account_ids": [account]})
    assert answer.status_code == 422
    assert answer.json()["error"] in {"stale_assessment", "not_eligible"}


# --- storage failures: a 503 with a stable code, never a path or a SQLite message ----------------


def _no_leak(answer, path) -> None:
    text = answer.text
    assert str(path) not in text and "sqlite" not in text.lower() and "Traceback" not in text


def test_a_damaged_database_is_a_503_and_the_preview_recovers_when_it_is_restored(client, tmp_path):
    path = tmp_path / "workflow.sqlite3"
    assert client.get(f"{PREFIX}/status").status_code == 200
    with workflow_store.Store(path).connection() as connection:
        connection.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    good = path.read_bytes()
    path.write_bytes(b"\x00damaged" * 4096)
    for answer in (
        client.get(f"{PREFIX}/status"),
        client.get(f"{PREFIX}/tasks"),
        client.post(f"{PREFIX}/clock/advance", json={"days": 1}),
    ):
        assert answer.status_code == 503
        assert answer.json()["error"] == "workflow_storage_unavailable"
        _no_leak(answer, path)
    path.write_bytes(good)
    assert client.get(f"{PREFIX}/status").status_code == 200


def test_a_damaged_or_unrelated_file_at_startup_is_a_503_and_left_as_it_is(
    client, tmp_path, monkeypatch
):
    import sqlite3

    path = tmp_path / "workflow.sqlite3"
    for content in ("damaged", "unrelated"):
        path.unlink(missing_ok=True)
        if content == "damaged":
            path.write_bytes(b"garbage" * 300)
        else:
            connection = sqlite3.connect(path)
            connection.execute("CREATE TABLE mine (x)")
            connection.commit()
            connection.close()
        before = path.read_bytes()
        monkeypatch.setattr(workflow_api, "_services", {})
        answer = client.get(f"{PREFIX}/status")
        assert (answer.status_code, answer.json()["error"]) == (
            503,
            "workflow_storage_unavailable",
        )
        _no_leak(answer, path)
        assert path.read_bytes() == before


def test_a_write_lock_held_elsewhere_is_a_503_to_retry_and_reads_go_on(
    client, tmp_path, monkeypatch
):
    import sqlite3

    monkeypatch.setattr(workflow_store, "BUSY_TIMEOUT_MS", 50)
    assert client.get(f"{PREFIX}/status").status_code == 200
    holder = sqlite3.connect(tmp_path / "workflow.sqlite3", isolation_level=None)
    holder.execute("BEGIN EXCLUSIVE")
    try:
        assert client.get(f"{PREFIX}/tasks/counts").status_code == 200
        answer = client.post(f"{PREFIX}/clock/advance", json={"days": 1})
        assert answer.status_code == 503
        assert answer.json()["error"] == "workflow_storage_busy"
        assert answer.headers["Retry-After"] == "1"
        _no_leak(answer, tmp_path)
    finally:
        holder.execute("ROLLBACK")
        holder.close()
    assert client.post(f"{PREFIX}/clock/advance", json={"days": 1}).status_code == 200


def test_an_exclusive_lock_on_reads_is_a_503_to_retry(client, tmp_path, monkeypatch):
    import sqlite3

    monkeypatch.setattr(workflow_store, "BUSY_TIMEOUT_MS", 50)
    assert client.get(f"{PREFIX}/status").status_code == 200
    holder = sqlite3.connect(tmp_path / "workflow.sqlite3", isolation_level=None)
    holder.execute("PRAGMA locking_mode = EXCLUSIVE")
    holder.execute("BEGIN EXCLUSIVE")
    holder.execute("INSERT INTO workspace_meta VALUES ('held', '1')")
    try:
        answer = client.get(f"{PREFIX}/tasks/counts")
        assert (answer.status_code, answer.json()["error"]) == (503, "workflow_storage_busy")
    finally:
        holder.execute("ROLLBACK")
        holder.close()
    assert client.get(f"{PREFIX}/tasks/counts").status_code == 200


@pytest.mark.skipif(os.name != "posix" or os.geteuid() == 0, reason="file permissions")
def test_a_write_failure_is_a_503_keeps_nothing_and_recovers(client, tmp_path):
    path = tmp_path / "workflow.sqlite3"
    before = client.get(f"{PREFIX}/status").json()["clock"]
    counts = client.get(f"{PREFIX}/tasks/counts").json()
    path.chmod(0o400)
    try:
        assert client.get(f"{PREFIX}/tasks/counts").json() == counts  # reads still work
        answer = client.post(f"{PREFIX}/clock/advance", json={"days": 1})
        assert (answer.status_code, answer.json()["error"]) == (
            503,
            "workflow_storage_unavailable",
        )
        _no_leak(answer, path)
    finally:
        path.chmod(0o600)
    assert client.get(f"{PREFIX}/status").json()["clock"] == before
    assert client.post(f"{PREFIX}/clock/advance", json={"days": 1}).status_code == 200


def test_ordinary_refusals_keep_their_own_status_and_code(client):
    unknown = "00000000-0000-4000-8000-000000000000"
    assert client.get(f"{PREFIX}/tasks/{unknown}").status_code == 404
    answer = client.post(f"{PREFIX}/clock/advance", json={"days": 0})
    assert answer.status_code == 422
    task = client.get(f"{PREFIX}/tasks", params={"status": "proposed"}).json()["rows"][0]
    again = client.post(
        f"{PREFIX}/tasks",
        json={"account_id": task["account_id"], "playbook_id": task["playbook"]["playbook_id"]},
    )
    assert (again.status_code, again.json()["error"]) == (409, "duplicate_open_task")


def test_the_unknown_outcomes_of_the_pilot_are_recorded_over_http(client):
    """The whole answer, as sent: no arm, nothing that tells one, and one record a request."""
    pilot = client.get(f"{PREFIX}/experiments").json()["experiments"][0]["definition"]
    version = f"{PREFIX}/experiments/{pilot['experiment_id']}/versions/1"
    listed = client.get(f"{version}/accounts-without-outcome", params={"page_size": 6})
    assert listed.status_code == 200 and listed.json()["total"] == 5
    for word in ("arm", "control", "treatment", "unknown", "missing", "outcome_id"):
        assert word not in listed.text, word
    account = listed.json()["rows"][0]
    body = {
        "request_id": str(uuid.uuid4()),
        "account_id": account["account_id"],
        "status": "retained",
        "ending_mrr": "10.00",
    }
    first, again = (client.post(f"{version}/accounts-without-outcome", json=body) for _ in "12")
    assert (first.status_code, again.status_code) == (201, 201)
    assert first.json() == again.json() and first.json()["remaining"] == 4
    changed = client.post(
        f"{version}/accounts-without-outcome", json={**body, "ending_mrr": "11.00"}
    )
    assert (changed.status_code, changed.json()["error"]) == (409, "request_id_reused")
    for extra in ({"arm": "control"}, {"source_system": "crm"}, {"starting_mrr": "1"}):
        refused = client.post(f"{version}/accounts-without-outcome", json={**body, **extra})
        assert refused.status_code == 422
    assert client.get(f"{version}/accounts-without-outcome").json()["total"] == 4
    assert (
        client.get(f"{version}/accounts-without-outcome", params={"arm": "control"}).status_code
        == 422
    )


def test_a_recorded_outcome_is_corrected_over_http(client):
    """The answer is the outcome as it counts now; the list has every record of it, and names."""
    row = client.get(f"{PREFIX}/outcomes").json()["rows"][0]
    assert row["account_name"]
    address = f"{PREFIX}/outcomes/{row['outcome_id']}/corrections"
    turned = "churned" if row["status"] == "retained" else "retained"
    body = {
        "request_id": str(uuid.uuid4()),
        "corrections_seen": 0,
        "status": turned,
        "ending_mrr": "0" if turned == "churned" else "12.50",
        "reason": "The invoice shows otherwise.",
    }
    first, again = (client.post(address, json=body) for _ in "12")
    assert (first.status_code, again.status_code) == (201, 201) and first.json() == again.json()
    assert (first.json()["status"], first.json()["account_name"]) == (turned, row["account_name"])
    page = client.get(f"{PREFIX}/outcomes").json()
    assert page["first_records"] == [{k: v for k, v in row.items() if k != "account_name"}]
    assert [(c["sequence"], c["reason"]) for c in page["corrections"]] == [(1, body["reason"])]
    other = {**body, "request_id": str(uuid.uuid4())}
    late = client.post(address, json=other)
    assert (late.status_code, late.json()["error"]) == (409, "outcome_changed")
    same = client.post(address, json={**other, "corrections_seen": 1})
    assert (same.status_code, same.json()["error"]) == (422, "nothing_to_correct")
    for extra in ({"account_id": "x"}, {"provenance": {}}, {"starting_mrr": "1"}, {"reason": ""}):
        assert client.post(address, json={**other, **extra}).status_code == 422, extra
    assert client.get(address).status_code == 405


def test_the_smallest_difference_is_asked_with_a_whole_design_only(client):
    design = {"enrollment_start": "2026-10-31", "outcome_window_days": 30, "control_percent": 50}
    answer = client.get(f"{PREFIX}/smallest-difference", params=design).json()
    assert (answer["power_percent"], answer["level_percent"]) == (80, 5)
    assert answer["expected"]["percent"] == "9.8" and answer["smallest_points"] is not None
    for change in (
        {"control_percent": 0},
        {"control_percent": 100},
        {"outcome_window_days": 6},
        {"outcome_window_days": 367},
        {"enrollment_start": "soon"},
        {"enrollment_start": "9999-12-31"},
        {"enrollment_start": "0001-01-01"},
        {"accounts": 5000},
    ):
        asked = client.get(f"{PREFIX}/smallest-difference", params={**design, **change})
        assert asked.status_code == 422, change
    for name in design:
        rest = {k: v for k, v in design.items() if k != name}
        assert client.get(f"{PREFIX}/smallest-difference", params=rest).status_code == 422
    assert f"{PREFIX}/smallest-difference" in workflow_api.QUERY_PATHS


def test_every_refusal_code_the_workflow_sends_has_words_on_the_page():
    """A code the service can answer with has its own sentence in the front end, not a fallback."""
    import re
    from pathlib import Path

    root = Path(__file__).resolve().parents[1]
    sources = (root / "src" / "churnsense" / "workspace").glob("*.py")
    sent: set[str] = set()
    for source in sources:
        text = source.read_text(encoding="utf-8")
        sent.update(re.findall(r'ActionRefused\(\s*"([a-z_]+)"', text))
        sent.update(re.findall(r'WorkflowError\(\s*\d{3}\s*,\s*"([a-z_]+)"', text))
        sent.update(re.findall(r'return\s*\(\s*"([a-z_]+_mismatch)"\s*,', text))
    copy = (root / "frontend" / "src" / "v2" / "workflow" / "copy.ts").read_text(encoding="utf-8")
    table = copy[copy.index("export const REFUSAL") : copy.index("export const REFUSED")]
    worded = set(re.findall(r"^\s+([a-z_]+):", table, re.MULTILINE))
    assert {"window_mismatch", "unknown_playbook", "unknown_status"} <= sent  # the scan works
    assert sorted(sent - worded) == []


@pytest.mark.parametrize("days", [True, "1", 1.0, 1.5])
def test_the_clock_moves_only_by_a_whole_json_number_of_days(client, days):
    before = client.get(f"{PREFIX}/status").json()["clock"]["today"]
    answer = client.post(f"{PREFIX}/clock/advance", json={"days": days})
    assert answer.status_code == 422
    assert client.get(f"{PREFIX}/status").json()["clock"]["today"] == before


def test_the_frontend_skips_ahead_no_further_than_the_api_moves_the_date():
    """The page says the limit beside its field, so its number is the API's."""
    copy = PROJECT_ROOT / "frontend" / "src" / "v2" / "workflow" / "copy.ts"
    found = re.findall(r"export const MAX_SKIP_DAYS = (\d+);", copy.read_text("utf-8"))
    assert found == [str(workflow_schemas.MAX_CLOCK_ADVANCE_DAYS)]
