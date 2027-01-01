"""With the 500 accounts, V2 answers byte for byte as it did before it could show another set.

The hashes were made by this test itself on commit 4ab95dd, the last one of main that knew only
the 500 accounts. A change of them is a change of what the deployed demo answers: make it on purpose, and
say so.
"""

from __future__ import annotations

import hashlib
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import State

from churnsense.workspace import api as preview_api
from churnsense.workspace import workflow_api, workflow_store

ACCOUNTS = "/api/v2/accounts"
WORKFLOW = "/api/v2/workflow"
WINDOW = "window_start=2026-10-01&window_end=2026-10-31&as_of=2026-10-31"

#: What is asked, by kind. ``{task}`` and ``{experiment}`` are the scenario's first ones.
ASKED = {
    "summary": ["/api/v2/portfolio/summary"],
    "accounts": [f"{ACCOUNTS}/DEMO-ACC-{number:06}" for number in range(1, 501, 7)],
    "lists": [
        f"{ACCOUNTS}?{query}"
        for query in (
            "",
            "page=3",
            "page=999",
            "sort=call_order&page_size=100",
            "sort=call_order&page_size=100&page=2",
            "sort=renewal_asc",
            "sort=mrr_desc&currency=EUR",
            "status=canceled",
            "level=attention&level=watch",
            "q=cedar",
            "q=000012",
            "segment=smb",
            "renewal_within_days=30",
        )
    ],
    "refusals": [
        f"{ACCOUNTS}?status=wrong",
        f"{ACCOUNTS}?x=1",
        f"{ACCOUNTS}/SYN-10001",
        f"{ACCOUNTS}/DEMO-ACC-000001/year",
        "/api/v2/cohorts/retention",
        "/api/v2/cohorts/lifetime",
        "/api/v2/cohorts/revenue",
    ],
    "workflow": [
        f"{WORKFLOW}/tasks?page_size=25",
        f"{WORKFLOW}/tasks/counts",
        f"{WORKFLOW}/tasks/{{task}}",
        f"{WORKFLOW}/tasks/{{task}}/events",
        f"{WORKFLOW}/outcomes?page=1&page_size=10",
        f"{WORKFLOW}/outcomes?page=30&page_size=10",
        f"{WORKFLOW}/retention-metrics?{WINDOW}",
        f"{WORKFLOW}/experiments",
        f"{WORKFLOW}/experiments/{{experiment}}/versions/1/assignments?page_size=100",
        f"{WORKFLOW}/experiments/{{experiment}}/versions/1/analysis?as_of=2026-10-31",
        f"{WORKFLOW}/accounts/DEMO-ACC-000404/playbooks",
        f"{WORKFLOW}/smallest-difference"
        "?enrollment_start=2026-10-31&outcome_window_days=30&control_percent=50",
    ],
}
BEFORE = {
    "summary": "7e2e426df22f95a500d1563087ce31706ff29b689717385d1c49fac07430dfc2",
    "accounts": "b468e8a327339c2ed12b2237c598f2dd70884f3827e945b03eefe52fd5855d43",
    "lists": "460fb93dfa252392990f93372cf95bf4bd255970da2728dae94b649b747e7aa9",
    "refusals": "88abb45cd0afd1b6938698b5712e69e81ff80aaf9a7fc484fd3de6fb43182d34",
    "workflow": "4a022e28ca871a4fd144d2aa99ce7199bd03330b208328ceeeaaecc54ab31a76",
}


@pytest.fixture
def client(monkeypatch, tmp_path) -> Iterator[TestClient]:
    """The service with the whole V2 preview on, and a workspace of its own."""
    from churnsense.api import main, middleware

    monkeypatch.setenv(workflow_store.DB_ENV, str(tmp_path / "workflow.sqlite3"))
    monkeypatch.setattr(workflow_api, "_services", {})
    app = main.app
    routes, handlers = list(app.router.routes), dict(app.exception_handlers)
    monkeypatch.setattr(app, "state", State(dict(app.state._state)))
    monkeypatch.setattr(middleware, "RATE_LIMITS", {})
    app.openapi_schema = None
    assert preview_api.install(app, {preview_api.FLAG: "1", workflow_api.FLAG: "1"})
    app.middleware_stack = None  # rebuilt with the workflow's error handler
    yield TestClient(app, base_url="http://localhost", client=("127.0.0.1", 50000))
    app.router.routes[:] = routes
    app.exception_handlers.clear()
    app.exception_handlers.update(handlers)
    app.middleware_stack = None
    app.openapi_schema = None


def test_every_answer_with_the_500_accounts_is_the_one_of_before(client):
    first = {
        "task": client.get(f"{WORKFLOW}/tasks").json()["rows"][0]["task_id"],
        "experiment": client.get(f"{WORKFLOW}/experiments").json()["experiments"][0]["definition"][
            "experiment_id"
        ],
    }
    now = {}
    for kind, asked in ASKED.items():
        digest = hashlib.sha256()
        for path in asked:
            answer = client.get(path.format(**first))
            assert (answer.status_code == 200) is (kind != "refusals"), (path, answer.text[:300])
            kept = (str(answer.status_code), answer.headers["content-type"], path)
            digest.update("\n".join(kept).encode() + b"\n" + answer.content)
        now[kind] = digest.hexdigest()
    assert now == BEFORE
