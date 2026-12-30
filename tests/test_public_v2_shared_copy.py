"""Reading opens no workspace: the one shared, read-only copy of the starting scenario.

A page that knows the copy says so with a header (``public_api.SHARED_HEADER``); a visitor
without a session is then answered from it. Everybody else is answered as before. The routes
tried here are read from the application itself: one added later is tried too, or this file
fails for want of a value to try it with.
"""

from __future__ import annotations

import asyncio
import contextlib
import re
import sqlite3
from dataclasses import dataclass
from uuid import uuid4

import pytest

from churnsense.config import RateLimit
from churnsense.workspace import public_api, workflow, workflow_store
from churnsense.workspace.public_sessions import COOKIE, Limits, PublicError, Sessions
from churnsense.workspace.workflow_store import StoreError, public_profile
from tests.public_v2 import (
    Clock,
    build_app,
    client,
    factory_for,
    make_root,
    open_gate,
    running,
    tmpfs_root,
)

SESSION = public_api.SESSION_PATH
WORKFLOW = "/api/v2/workflow"
ROOMY = RateLimit(burst=1000, per_seconds=1.0)
LIMITS = Limits(creations=ROOMY, writes=ROOMY)
SHARED = {public_api.SHARED_HEADER: public_api.SHARED}
NOTHING = {"sessions": 0, "making": 0, "pending": 0, "reserved": 0, "slot_waiters": 0}


@pytest.fixture
def cfg(monkeypatch):
    return open_gate(monkeypatch)


def _app(cfg, root, limits: Limits = LIMITS, clock=None):
    make, made = factory_for(root, limits, clock)
    return build_app(cfg, make), made


def _run(coro):
    """Readers that waited for one another would wait for ever: that fails, and does not hang."""
    return asyncio.run(asyncio.wait_for(coro, 120))


def _folders(root) -> list[str]:
    return sorted(p.name for p in root.path.iterdir())


@dataclass(frozen=True)
class Route:
    """One operation of the application, as its own OpenAPI document gives it."""

    method: str
    path: str
    required: tuple[str, ...]


def _routes(app) -> tuple[list[Route], list[Route]]:
    """The application's own workflow routes: those that read, and those that change."""
    every = [
        Route(
            method.upper(),
            path,
            tuple(
                p["name"]
                for p in operation.get("parameters", ())
                if p["in"] == "query" and p.get("required")
            ),
        )
        for path, operations in app.openapi()["paths"].items()
        if path.startswith(WORKFLOW + "/")
        for method, operation in operations.items()
    ]
    reads = [r for r in every if r.method == "GET"]
    changes = [r for r in every if r.method != "GET"]
    assert len(reads) >= 18 and len(changes) >= 11, "the routes were not found"
    return reads, changes


async def _values(reader) -> dict[str, list]:
    """What the scenario offers for each name a path or a required query parameter has."""

    async def body(path: str):
        answer = await reader.get(WORKFLOW + path, headers=SHARED)
        assert answer.status_code == 200, answer.text
        return answer.json()

    tasks = (await body("/tasks?page_size=100"))["rows"]
    experiments = (await body("/experiments"))["experiments"]
    window = (await body("/outcome-windows"))["windows"][0]
    outcomes = (await body("/outcomes"))["rows"]
    today = (await body("/status"))["clock"]["today"]
    return {
        "task_id": [row["task"]["task_id"] if "task" in row else row["task_id"] for row in tasks],
        "account_id": ["DEMO-ACC-000002", "DEMO-ACC-000404", "DEMO-ACC-000001"],
        "experiment_id": [e["latest"]["definition"]["experiment_id"] for e in experiments]
        if "latest" in experiments[0]
        else [_found(experiments[0], "experiment_id")],
        "version": [1],
        "outcome_id": [outcomes[0]["outcome_id"]],
        "window_start": [window["window_start"]],
        "window_end": [window["window_end"]],
        "as_of": [today],
        "enrollment_start": [today],
        "outcome_window_days": [30],
        "control_percent": [50],
    }


def _found(value, name):
    """The first value of the key ``name`` anywhere in ``value``."""
    if isinstance(value, dict):
        if name in value:
            return value[name]
        value = list(value.values())
    if isinstance(value, list):
        for part in value:
            if (got := _found(part, name)) is not None:
                return got
    return None


def _addresses(route: Route, values: dict[str, list]) -> list[str]:
    """The route's addresses, one per value of its first path parameter, all required given."""
    names = re.findall(r"{(\w+)}", route.path)
    missing = [n for n in [*names, *route.required] if n not in values]
    assert not missing, f"{route.path} is new here: say what to try {missing} with (_values)"
    query = "&".join(f"{n}={values[n][0]}" for n in route.required)
    many = values[names[0]] if names else [None]
    out = []
    for value in many:
        path = route.path
        for at, name in enumerate(names):
            path = path.replace(f"{{{name}}}", str(values[name][0] if at else value))
        out.append(path + (f"?{query}" if query else ""))
    return out


# --- what a reader is given -----------------------------------------------------------------------


def test_every_read_of_the_copy_is_that_of_a_workspace_just_opened(tmp_path, cfg):
    """Every read route, on every task: the same bytes, but for the field that says which."""
    app, made = _app(cfg, tmpfs_root(tmp_path))
    tried = []

    async def main():
        async with running(app), client(app) as reader, client(app) as owner:
            assert (await owner.post(SESSION)).status_code == 201
            values = await _values(reader)
            assert len(values["task_id"]) == 16
            for route in _routes(app)[0]:
                for address in _addresses(route, values):
                    copy = await reader.get(address, headers=SHARED)
                    own = await owner.get(address)
                    assert copy.status_code == own.status_code == 200, (address, copy.text)
                    if route.path == f"{WORKFLOW}/status":
                        told = [answer.json().pop("workspace") for answer in (copy, own)]
                        assert told == ["shared", "own"]
                        same = [{**a.json(), "workspace": None} for a in (copy, own)]
                        assert same[0] == same[1]
                    else:
                        assert copy.content == own.content, address
                    tried.append(address)
            assert COOKIE not in reader.cookies
            assert made[0].counts() == {**NOTHING, "sessions": 1}  # the owner's

    _run(main())
    assert len(tried) == len(set(tried)) > 60


def test_thirty_three_visitors_who_only_read_open_no_workspace(tmp_path, cfg):
    """More than there is room for: each reads every page whole, four reads at once as a page
    does, and no session and no folder is made. One visitor after another: all of them at once
    would ask for the experiments' heavy reads together, which no page does, and how long the
    last one waits for its place is then the machine's to say (the next test is the crowd)."""
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)

    async def main():
        async with running(app), client(app) as first:
            before = _folders(root)
            values = await _values(first)
            pages = [a for route in _routes(app)[0] for a in _addresses(route, values)[:1]]
            for n in range(1, 34):
                async with client(app, f"127.0.0.{n + 1}") as visitor:
                    for at in range(0, len(pages), 4):
                        asked = (visitor.get(p, headers=SHARED) for p in pages[at : at + 4])
                        answers = await asyncio.gather(*asked)
                        assert [a.status_code for a in answers] == [200] * len(answers), n
                    assert not visitor.cookies
                assert made[0].counts() == NOTHING
            assert _folders(root) == before

    _run(main())


def test_thirty_three_visitors_who_read_the_accounts_open_no_workspace(tmp_path, cfg):
    """Portfolio, Accounts and an account, by the very requests those pages send."""
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)
    account = "DEMO-ACC-000404"  # the first of the calls
    pages = [
        ["/api/v2/portfolio/summary"],
        [
            "/api/v2/portfolio/summary",
            "/api/v2/accounts?sort=call_order&page=1&page_size=25",
            f"{WORKFLOW}/status",
            f"{WORKFLOW}/tasks?status=proposed&status=approved&status=in_progress"
            "&sort=call_day_asc&page_size=100",
        ],
        [
            f"/api/v2/accounts/{account}",
            f"{WORKFLOW}/status",
            f"{WORKFLOW}/accounts/{account}/playbooks",
        ],
    ]

    async def main():
        async with running(app):
            before = _folders(root)
            for n in range(1, 34):
                async with client(app, f"127.0.0.{n + 1}") as visitor:
                    for page in pages:
                        answers = await asyncio.gather(
                            *(visitor.get(path, headers=SHARED) for path in page)
                        )
                        assert [a.status_code for a in answers] == [200] * len(page), n
                    assert not visitor.cookies
            assert made[0].counts() == NOTHING
            assert _folders(root) == before

    _run(main())


#: What a page asks for together when it opens, once it has the date; Measure by its parts.
TOGETHER = {
    "actions": [
        "/tasks/counts",
        "/tasks?to_continue=true&sort=call_day_asc&page_size=100",
        "/tasks?status=proposed&status=approved&status=in_progress"
        "&sort=call_day_asc&page=1&page_size=25",
        "/tasks?status=proposed&status=approved&status=in_progress"
        "&currency=USD&sort=mrr_desc&page=1&page_size=25",
    ],
    "retention": [
        "/outcome-windows",
        "/retention-metrics?window_start=2026-10-01&window_end=2026-10-31&as_of=2026-10-31",
    ],
    "experiments": [
        "/experiments",
        "/experiments/{trial}",
        "/experiments/{trial}/versions/1/analysis?as_of=2026-10-31",
    ],
    "outcomes": ["/outcomes?page=1&page_size=10", "/task-outcome-links"],
}


@pytest.mark.parametrize("page", TOGETHER)
def test_thirty_three_visitors_open_a_page_at_the_same_moment(tmp_path, cfg, page):
    """What the page asks for when it opens, from all of them at once: nobody is refused, and
    nobody waits for anybody's workspace (409). At once is counted, not timed: the copy's own
    places are held until every read stands before them."""
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)

    async def main():
        async with running(app), contextlib.AsyncExitStack() as stack:
            before = _folders(root)
            visitors = [
                await stack.enter_async_context(client(app, f"127.0.0.{n + 1}"))
                for n in range(1, 34)
            ]

            async def read(paths):
                """Every visitor reads every path, and all of these reads wait side by side."""
                asked = [v.get(WORKFLOW + p, headers=SHARED) for v in visitors for p in paths]
                async with contextlib.AsyncExitStack() as places:
                    for _ in range(LIMITS.shared_slots):
                        await places.enter_async_context(made[0].read_shared())
                    reads = [asyncio.ensure_future(one) for one in asked]
                    while made[0]._shared_waiters < len(reads):
                        assert not any(one.done() for one in reads), "one did not wait"
                        await asyncio.sleep(0)
                answers = await asyncio.gather(*reads)
                assert {a.status_code for a in answers} == {200}
                return answers

            assert len(await read(["/status"])) == 33  # the page asks the date first
            trials = (await visitors[0].get(f"{WORKFLOW}/experiments", headers=SHARED)).json()
            trial = trials["experiments"][0]["definition"]["experiment_id"]
            together = [path.format(trial=trial) for path in TOGETHER[page]]
            answers = await read(together)
            assert len(answers) == 33 * len(together)
            # The same answers, to everybody.
            assert len({a.content for a in answers}) == len(together)
            assert not any(v.cookies for v in visitors)
            assert made[0].counts() == NOTHING
            assert _folders(root) == before

    _run(main())


def test_with_every_place_taken_the_pages_are_read_and_a_change_is_refused(tmp_path, cfg):
    limits = Limits(creations=ROOMY, max_sessions=2)
    app, made = _app(cfg, tmpfs_root(tmp_path), limits)

    async def main():
        async with running(app), client(app) as reader:
            for n in (1, 2):
                async with client(app, f"127.0.0.{n + 1}") as owner:
                    assert (await owner.post(SESSION)).status_code == 201
            assert (await reader.get(f"{WORKFLOW}/tasks", headers=SHARED)).status_code == 200
            change = await reader.post(  # as the page never sends it: refused all the same
                f"{WORKFLOW}/clock/advance", json={"days": 1}, headers=SHARED
            )
            assert (change.status_code, change.json()["error"]) == (401, "session_required")
            full = await reader.post(SESSION, headers=SHARED)
            assert (full.status_code, full.json()["error"]) == (503, "session_capacity_exceeded")
            assert (await reader.get(f"{WORKFLOW}/tasks", headers=SHARED)).status_code == 200
            assert made[0].counts()["sessions"] == 2

    _run(main())


def test_starting_again_needs_no_room(tmp_path, cfg):
    """A visitor ends a workspace and reads on, also when its place is taken at once."""
    limits = Limits(creations=ROOMY, max_sessions=1)
    app, made = _app(cfg, tmpfs_root(tmp_path), limits)

    async def main():
        async with running(app), client(app) as visitor, client(app, "127.0.0.2") as other:
            assert (await visitor.post(SESSION)).status_code == 201
            assert (await visitor.delete(SESSION)).is_success
            assert not visitor.cookies
            assert (await other.post(SESSION)).status_code == 201
            for path in ("/status", "/tasks"):
                assert (await visitor.get(WORKFLOW + path, headers=SHARED)).status_code == 200
            full = await visitor.post(SESSION, headers=SHARED)
            assert (full.status_code, full.json()["error"]) == (503, "session_capacity_exceeded")
            assert made[0].counts()["sessions"] == 1

    _run(main())


# --- who is never given it ------------------------------------------------------------------------


@pytest.mark.parametrize("headers", [{}, {public_api.SHARED_HEADER: "own"}], ids=["none", "other"])
def test_a_request_that_does_not_ask_for_the_copy_is_refused_as_before(tmp_path, cfg, headers):
    """The page of today does not know the copy, so it is never given it unasked."""
    app, made = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as visitor:
            values = await _values(visitor)
            reads, changes = _routes(app)
            for route in [*reads, *changes]:
                address = _addresses(route, values)[0]
                answer = await visitor.request(route.method, address, headers=headers)
                assert answer.status_code == 401, address
                assert answer.json() == {
                    "detail": "Start a demo session first.",
                    "error": "session_required",
                    "problems": [],
                }
            assert made[0].counts() == NOTHING

    _run(main())


@pytest.mark.parametrize(
    ("ended", "error"),
    [
        ("idle", "session_expired"),
        ("absolute", "session_expired"),
        ("swept", "session_invalid"),
        ("revoked", "session_invalid"),
        ("unknown", "session_invalid"),
        ("malformed", "session_invalid"),
        ("empty", "session_invalid"),
    ],
)
def test_a_workspace_that_ended_says_so_and_never_turns_into_the_copy(tmp_path, cfg, ended, error):
    """Whatever ended it: every read and every change, asking for the copy or not, is refused,
    and none of them quietly opens another."""
    clock = Clock()
    app, made = _app(cfg, tmpfs_root(tmp_path), clock=clock)

    async def main():
        async with running(app), client(app) as visitor:
            values = await _values(visitor)
            assert (await visitor.post(SESSION)).status_code == 201
            token = visitor.cookies[COOKIE]
            if ended in ("idle", "swept"):
                clock.advance(LIMITS.idle_seconds)
            if ended == "absolute":
                for _ in range(16):  # in use all the time, to the last second
                    assert (await visitor.get(f"{WORKFLOW}/status")).status_code == 200
                    clock.advance(LIMITS.absolute_seconds / 16)
            if ended == "swept":
                assert await made[0].sweep() == 1
            if ended == "revoked":
                await made[0].revoke(token)
            token = {"unknown": "A" * 43, "malformed": "x", "empty": ""}.get(ended, token)
            visitor.cookies.clear()
            cookie = {"Cookie": f"{COOKIE}={token}"}
            live = made[0].counts()["sessions"]
            reads, changes = _routes(app)
            for route in [*reads, *changes]:
                for headers in (SHARED, {}):
                    address = _addresses(route, values)[0]
                    answer = await visitor.request(
                        route.method, address, headers={**cookie, **headers}
                    )
                    assert answer.status_code == 401, (address, headers)
                    assert answer.json()["error"] == error, (address, headers)
            # Nor does the page's own way to a first workspace give another in its place.
            opening = await visitor.post(SESSION, headers={**cookie, **SHARED})
            assert (opening.status_code, opening.json()["error"]) == (401, error)
            assert "set-cookie" not in opening.headers
            assert made[0].counts()["sessions"] == live

    _run(main())


def test_a_visitor_with_a_workspace_reads_it_also_when_the_page_asks_for_the_copy(tmp_path, cfg):
    app, _ = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as visitor:
            assert (await visitor.post(SESSION)).status_code == 201
            await visitor.post(f"{WORKFLOW}/clock/advance", json={"days": 7})
            status = (await visitor.get(f"{WORKFLOW}/status", headers=SHARED)).json()
            assert (status["workspace"], status["clock"]["today"]) == ("own", "2026-11-07")

    _run(main())


# --- the changes ----------------------------------------------------------------------------------


#: A body for each changing route that this scenario accepts; ``None`` where the route takes none.
def _bodies(
    tasks: dict[str, str], outcome_id: str, not_known: str
) -> dict[str, tuple[dict[str, object], dict | None]]:
    design = {
        "name": "A trial",
        "objective": "To try the route.",
        "hypothesis": "The route makes a version.",
        "arms": [
            {"arm": "control", "allocation_percent": 50, "description": "As usual."},
            {"arm": "treatment", "allocation_percent": 50, "description": "A call."},
        ],
        "enrollment_start": "2026-11-02",
        "enrollment_end": "2026-11-08",
        "outcome_window_days": 30,
    }
    return {
        "/clock/advance": ({}, {"days": 7}),
        "/tasks": ({}, {"account_id": "DEMO-ACC-000002", "playbook_id": "renewal_readiness"}),
        "/tasks/{task_id}/assignee": ({"task_id": tasks["approved"]}, {"assignee_id": None}),
        "/tasks/{task_id}/transitions": (
            {"task_id": tasks["proposed"]},
            {"to_status": "approved"},
        ),
        "/tasks/{task_id}/calls": (
            {"task_id": tasks["in_progress"]},
            {"result": "no_answer", "next_call_on": "2026-11-03", "request_id": str(uuid4())},
        ),
        "/tasks/{task_id}/next-call": (
            {"task_id": tasks["completed"]},
            {"due_date": "2026-11-05", "request_id": str(uuid4())},
        ),
        "/outcomes": (
            {},
            {
                "outcomes": [
                    {
                        "account_id": "DEMO-ACC-000001",
                        "window_start": "2026-10-02",
                        "window_end": "2026-10-20",
                        "observed_on": "2026-10-20",
                        "status": "churned",
                        "currency": "USD",
                        "starting_mrr": "10.00",
                        "ending_mrr": "0",
                    }
                ]
            },
        ),
        "/outcomes/{outcome_id}/corrections": (
            {"outcome_id": outcome_id},
            {
                "request_id": str(uuid4()),
                "corrections_seen": 0,
                "status": "retained",
                "ending_mrr": "7.00",
                "reason": "The invoice shows it.",
            },
        ),
        "/experiments": ({}, design),
        "/experiments/{experiment_id}/versions": ({}, {**design, "base_version": 1}),
        "/experiments/{experiment_id}/versions/{version}/assignments": (
            {},
            {"account_ids": ["DEMO-ACC-000404"]},
        ),
        "/experiments/{experiment_id}/versions/{version}/synthetic-outcomes": ({}, None),
        "/experiments/{experiment_id}/versions/{version}/accounts-without-outcome": (
            {},
            {
                "request_id": str(uuid4()),
                "account_id": not_known,
                "status": "churned",
                "ending_mrr": "0",
            },
        ),
        "/task-outcome-links": (
            {},
            {"task_id": tasks["completed"], "outcome_id": outcome_id},
        ),
    }


async def _changes(app, reader):
    """Every changing route of the application with an address and a body to try it with."""
    values = await _values(reader)
    rows = (await reader.get(f"{WORKFLOW}/tasks?page_size=100", headers=SHARED)).json()["rows"]
    tasks = {}
    for row in rows:
        tasks.setdefault(_found(row, "status"), _found(row, "task_id"))
    found = await reader.get(
        f"{WORKFLOW}/tasks/{tasks['completed']}/outcome-candidates", headers=SHARED
    )
    trial = f"{WORKFLOW}/experiments/{values['experiment_id'][0]}/versions/1"
    unknown = await reader.get(f"{trial}/accounts-without-outcome", headers=SHARED)
    bodies = _bodies(
        tasks, _found(found.json(), "outcome_id"), unknown.json()["rows"][0]["account_id"]
    )
    out = []
    for route in _routes(app)[1]:
        name = route.path.removeprefix(WORKFLOW)
        assert name in bodies, f"{route.path} is new here: say what to try it with (_bodies)"
        assert route.method == "POST"
        own, body = bodies[name]
        address = _addresses(route, {**values, **{k: [v] for k, v in own.items()}})[0]
        out.append((address, body))
    # Last what would take the ground from the others: outcomes made for every account, a newer
    # version, and the date, which moved on would put the other bodies' dates in the past.
    last = ("/synthetic-outcomes", "/versions", "/clock/advance")
    return sorted(
        out, key=lambda c: next((n for n, end in enumerate(last, 1) if c[0].endswith(end)), 0)
    )


def test_no_change_ever_reaches_the_copy(tmp_path, cfg):
    """Every changing route, three ways: asking for the copy it is refused before it runs; run
    on the copy itself, past the API's refusal, it fails there; and on a workspace of the
    visitor's own it is that one which changes. The copy is the same bytes after each."""
    app, made = _app(cfg, tmpfs_root(tmp_path))
    accepted, refused_too, tried = [], [], []

    async def main():
        async with running(app), client(app) as reader, client(app) as owner:
            changes = await _changes(app, reader)
            tried.extend(changes)
            copy = made[0]._shared.store
            image = copy._image
            assert (await owner.post(SESSION)).status_code == 201
            for address, body in changes:
                refused = await reader.post(address, json=body, headers=SHARED)
                assert (refused.status_code, refused.json()["error"]) == (401, "session_required")
                assert copy._image is image and not reader.cookies

                # The same request with the copy put where its own workspace would be.
                session = next(iter(made[0]._sessions.values()))
                own, session.service = session.service, made[0]._shared
                try:
                    forced = await owner.post(address, json=body)
                finally:
                    session.service = own
                assert forced.status_code >= 400, (address, forced.text)
                assert copy._image == image

                done = await owner.post(address, json=body)
                assert done.status_code < 500, (address, done.text)
                if done.is_success:
                    # What a workspace of one's own accepts is what only the copy refused.
                    assert forced.json()["error"] == "storage_unavailable", address
                    accepted.append(address)
                else:
                    refused_too.append((address, done.text))
                assert copy._image == image
            assert made[0].counts() == {**NOTHING, "sessions": 1}

    _run(main())
    # Every change but one is accepted in a workspace of one's own, so it was the copy that
    # refused it. The scenario's one experiment is closed for enrollment, wherever it is.
    assert [a for a, _ in refused_too] == [
        a for a, _ in tried if a.endswith("/versions/1/assignments")
    ], refused_too
    assert len(accepted) == len(tried) - 1 >= 10


def test_the_copy_refuses_every_way_of_writing():
    service = workflow.shared_scenario(public_profile(384))
    image = bytes(service.store._image)
    for work in (
        lambda c: c.execute("DELETE FROM task_outcome_links"),
        lambda c: c.execute("INSERT INTO workspace_meta VALUES ('a', 'b')"),
        lambda c: c.execute("DROP TABLE tasks"),
        lambda c: c.execute("PRAGMA user_version = 99"),
    ):
        with pytest.raises(StoreError):
            service.store.write(work)
        with pytest.raises(StoreError):
            service.store.read(work)
    with pytest.raises(StoreError):
        service.reset_scenario()
    # A connection that took the setting off changes a copy of its own, which goes with it.
    with service.store.connection() as connection:
        connection.execute("PRAGMA query_only = OFF")
        connection.execute("DELETE FROM task_outcome_links")
        connection.execute(
            "DELETE FROM tasks WHERE task_id NOT IN (SELECT task_id FROM task_events)"
        )
        connection.execute(
            "UPDATE workspace_meta SET value = '2030-01-01' WHERE key = 'simulated_date'"
        )
    assert service.store._image == image
    assert service.status().clock.today.isoformat() == "2026-10-31"
    assert service.store.path.exists() is False


def test_a_copy_that_does_not_take_the_setting_is_not_read(monkeypatch):
    """``query_only`` is read back: a SQLite that ignored it would refuse every reader."""

    class Ignoring(sqlite3.Connection):
        def execute(self, sql, *args):
            return super().execute("SELECT 1" if sql == "PRAGMA query_only = ON" else sql, *args)

    service = workflow.shared_scenario(public_profile(384))

    def memory():
        connection = sqlite3.connect(":memory:", isolation_level=None, factory=Ignoring)
        connection.row_factory = sqlite3.Row
        return connection

    monkeypatch.setattr(workflow_store.SharedCopy, "_memory", staticmethod(memory))
    with pytest.raises(StoreError, match="query_only"):
        service.status()


def test_the_first_change_is_made_in_a_workspace_that_starts_as_the_copy(tmp_path, cfg):
    """The page's own order: a session, then the change. The task keeps the ID it had in the
    copy, and nobody else sees the change."""
    app, made = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as visitor, client(app) as other:
            rows = (await visitor.get(f"{WORKFLOW}/tasks", headers=SHARED)).json()["rows"]
            task = next(_found(r, "task_id") for r in rows if _found(r, "status") == "proposed")
            address = f"{WORKFLOW}/tasks/{task}"
            move = {"to_status": "approved"}
            assert (await visitor.post(SESSION, headers=SHARED)).json()["created"] is True
            assert (await visitor.post(f"{address}/transitions", json=move)).status_code == 200
            mine = (await visitor.get(address, headers=SHARED)).json()
            theirs = (await other.get(address, headers=SHARED)).json()
            assert (mine["task"]["status"], theirs["task"]["status"]) == ("approved", "proposed")
            assert made[0].counts()["sessions"] == 1

    _run(main())


def test_a_page_that_still_shows_the_copy_changes_nothing_in_a_workspace_opened_since(
    tmp_path, cfg
):
    """Two tabs: one opened the workspace and moved its date; the other, read before that,
    asks for a change on what it still shows."""
    app, _ = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as browser:
            changes = await _changes(app, browser)
            assert (await browser.post(SESSION)).status_code == 201
            await browser.post(f"{WORKFLOW}/clock/advance", json={"days": 7})
            before = (await browser.get(f"{WORKFLOW}/tasks?page_size=100")).content
            for address, body in changes:
                answer = await browser.post(address, json=body, headers=SHARED)
                assert (answer.status_code, answer.json()["error"]) == (409, "workspace_opened")
            assert (await browser.get(f"{WORKFLOW}/tasks?page_size=100")).content == before
            # Asked for a session, as before its first change, it is told that there is one.
            assert (await browser.post(SESSION, headers=SHARED)).json()["created"] is False
            status = (await browser.get(f"{WORKFLOW}/status")).json()
            assert status["clock"]["today"] == "2026-11-07"

    _run(main())


# --- its own bounded way --------------------------------------------------------------------------


def test_readers_wait_for_places_of_their_own_and_never_for_a_workspace(tmp_path):
    """Every database slot taken by workspaces at work: the copy is read all the same. Past its
    own bounds it answers 503, never 409, and gives every place back."""
    limits = Limits(
        creations=ROOMY, db_slots=1, shared_slots=2, max_shared_waiters=1, lock_wait_seconds=0.2
    )

    async def main():
        sessions = Sessions(tmpfs_root(tmp_path), limits)
        await sessions.start()
        try:
            token = (await sessions.open(None, "203.0.113.1")).token
            async with sessions.lease(token, write=False):
                async with sessions.read_shared() as one, sessions.read_shared() as two:
                    counts = await asyncio.gather(
                        asyncio.to_thread(one.task_counts), asyncio.to_thread(two.task_counts)
                    )
                    assert counts[0] == counts[1] and counts[0].total == 16

                    async def third():
                        async with sessions.read_shared():
                            pass

                    waiting = asyncio.create_task(third())
                    await asyncio.sleep(0.05)
                    with pytest.raises(PublicError) as full:  # no place left even to wait in
                        await third()
                    assert not waiting.done()  # refused at once, not after the wait
                    assert (full.value.status_code, full.value.error) == (
                        503,
                        "db_capacity_exceeded",
                    )
                    with pytest.raises(PublicError) as late:
                        await waiting
                    assert (late.value.status_code, late.value.error) == (
                        503,
                        "db_capacity_exceeded",
                    )
                async with sessions.read_shared() as again:
                    assert (await asyncio.to_thread(again.task_counts)).total == 16
            assert sessions._shared_waiters == 0 and not sessions._shared_slots.locked()
        finally:
            await sessions.stop()
        with pytest.raises(PublicError) as stopped:
            async with sessions.read_shared():
                pass
        assert stopped.value.error == "storage_unavailable"

    _run(main())


def test_a_place_is_kept_until_the_readers_thread_is_done(tmp_path):
    """A request cancelled while its thread still reads: the place stays taken until it ends."""
    limits = Limits(shared_slots=1)

    async def main():
        sessions = Sessions(tmpfs_root(tmp_path), limits)
        await sessions.start()
        import threading

        go, reading = threading.Event(), threading.Event()
        try:

            async def request():
                async with sessions.read_shared() as service:

                    def slow():
                        real = service._service.store.read

                        def held(work):
                            reading.set()
                            go.wait(10)
                            return real(work)

                        service._service.store.read = held
                        try:
                            service.task_counts()
                        finally:
                            service._service.store.read = real

                    await asyncio.to_thread(slow)

            task = asyncio.create_task(request())
            await asyncio.to_thread(reading.wait, 10)
            task.cancel()
            await asyncio.sleep(0.05)
            assert sessions._shared_slots.locked() and not task.done()
            go.set()
            with pytest.raises(asyncio.CancelledError):
                await task
            assert not sessions._shared_slots.locked()
        finally:
            go.set()
            await sessions.stop()

    _run(main())


def test_the_copy_is_made_once_and_needs_no_storage(tmp_path, cfg, monkeypatch):
    """The first readers come together and one copy is made; a root that can hold no workspace
    holds nobody back from reading; and a copy that could not be made is made for the next."""
    from churnsense.workspace import public_sessions
    from churnsense.workspace.public_storage import WorkspaceRoot

    real, calls = public_sessions.shared_scenario, []

    def counted(profile):
        calls.append(profile)
        if len(calls) == 1:
            raise StoreError("not this time")
        return real(profile)

    monkeypatch.setattr(public_sessions, "shared_scenario", counted)
    app, made = _app(cfg, WorkspaceRoot(make_root(tmp_path), mountinfo=lambda: ""))

    async def main():
        async with running(app), client(app) as visitor:
            first = await visitor.get(f"{WORKFLOW}/status", headers=SHARED)
            assert (first.status_code, first.json()["error"]) == (503, "storage_unavailable")
            answers = await asyncio.gather(
                *(visitor.get(f"{WORKFLOW}/status", headers=SHARED) for _ in range(8))
            )
            assert {a.status_code for a in answers} == {200}
            assert len(calls) == 2
            assert (await visitor.post(SESSION)).json()["error"] == "storage_unavailable"
            assert made[0].counts() == NOTHING

    _run(main())


def test_the_copy_is_small_beside_the_memory_of_the_service():
    """It is held once, and once more for each reader at work: not part of the 128 MB disk."""
    image = workflow.shared_scenario(public_profile(384)).store._image
    assert isinstance(image, bytes)
    assert len(image) * (1 + Limits().shared_slots) < 4 * 1024 * 1024
