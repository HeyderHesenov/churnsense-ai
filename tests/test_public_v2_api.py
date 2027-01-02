"""The public V2 API over HTTPS: the gate, the cookie, two visitors who never meet, the
database's limits, and readiness.

Every test here goes through the application's own request path - the same layers and
handlers as ``churnsense.api.main`` (``tests.public_v2.build_app``) - with clients that
keep cookies like a browser, over ``https://`` so the ``Secure`` cookie is really sent.
"""

from __future__ import annotations

import asyncio
import dataclasses
import datetime
import hashlib
import os
import sqlite3
from http.cookies import SimpleCookie
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI

from churnsense.api import main as api_main
from churnsense.config import Deployment, RateLimit, load_config
from churnsense.workspace import public_api, public_gate, workflow_store
from churnsense.workspace.public_sessions import COOKIE, Limits, Sessions
from churnsense.workspace.public_storage import DATABASE, SQLITE_FILES, WorkspaceRoot
from churnsense.workspace.workflow import WorkflowService as workflow_store_service
from tests.public_v2 import (
    Clock,
    base_mounts,
    build_app,
    client,
    factory_for,
    make_root,
    open_gate,
    running,
    tmpfs_root,
)

PROJECT_ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = "/api/v2/workflow"
ROOMY = RateLimit(burst=1000, per_seconds=1.0)
LIMITS = Limits(creations=ROOMY, writes=ROOMY)
#: An account the synthetic scenario offers a playbook for, found through public routes only.
ACCOUNT, PLAYBOOK = "DEMO-ACC-000002", "renewal_readiness"
NO_TASK = "00000000-0000-4000-8000-000000000000"
#: The public routes that need no session: the Workbench's reads and the Data Hub check.
STATELESS = (
    ("GET", "/api/v2/portfolio/summary"),
    ("GET", "/api/v2/accounts"),
    ("GET", f"/api/v2/accounts/{ACCOUNT}"),
    ("POST", "/api/v2/imports/preview"),
    ("POST", "/api/v2/imports/files"),
)


@pytest.fixture
def cfg(monkeypatch):
    return open_gate(monkeypatch)


@pytest.fixture
def local_db(tmp_path, monkeypatch) -> Path:
    """Where the local preview's database would be: no public request may ever make it."""
    path = Path(os.path.realpath(tmp_path)) / "local-preview" / "workflow.sqlite3"
    monkeypatch.setenv(workflow_store.DB_ENV, str(path))
    return path


def _app(cfg, root: WorkspaceRoot, limits: Limits = LIMITS, clock=None):
    make, made = factory_for(root, limits, clock)
    return build_app(cfg, make), made


def _run(coro):
    return asyncio.run(coro)


def _set_cookie(response: httpx.Response) -> SimpleCookie:
    cookie = SimpleCookie()
    cookie.load(response.headers["set-cookie"])
    return cookie


async def _task(visitor: httpx.AsyncClient, account: str = ACCOUNT) -> str:
    created = await visitor.post(
        f"{WORKFLOW}/tasks", json={"account_id": account, "playbook_id": PLAYBOOK}
    )
    assert created.status_code == 201, created.text
    return created.json()["task"]["task_id"]


async def _today(visitor: httpx.AsyncClient) -> str:
    answer = await visitor.get(f"{WORKFLOW}/status")
    assert answer.status_code == 200, answer.text
    return answer.json()["clock"]["today"]


def _no_secrets(response: httpx.Response, *secrets: str) -> None:
    """Nothing in the body or the headers names a path, a workspace, a token or SQLite."""
    text = response.text + " ".join(
        f"{k}: {v}" for k, v in response.headers.items() if k != "set-cookie"
    )
    for secret in secrets:
        assert secret not in text
    # File names, SQLite's error text and codes, the mount: never. (The public status names
    # its storage only as "ephemeral_session_sqlite": a kind, not a path or a file.)
    for marker in (
        "ws-",
        DATABASE,
        ".sqlite3",
        "SQLITE_",
        "sqlite3.",
        "database is locked",
        "database or disk is full",
        "/run/",
        "Traceback",
    ):
        assert marker not in text, (marker, response.request.url)


# --- 14.1 the gate ------------------------------------------------------------------------------


def test_with_the_gate_shut_nothing_is_installed_made_or_served(tmp_path, local_db):
    root = tmpfs_root(tmp_path)
    shut = load_config()  # the local configuration: v2 off
    made: list[Sessions] = []
    app = FastAPI(lifespan=public_api.lifecycle)
    assert public_api.install(app, shut, factory=lambda: made.append(1)) is False
    assert not public_api.installed(app)
    assert public_api.storage_ready(app) is None
    assert not [p for p in app.openapi()["paths"] if "/api/v2" in p]

    async def main():
        async with running(app), client(app) as visitor:
            for method, path in (
                ("POST", "/api/v2/session"),
                ("GET", f"{WORKFLOW}/status"),
                *STATELESS,
            ):
                answer = await visitor.request(method, path)
                assert answer.status_code == 404
                assert "set-cookie" not in answer.headers

    _run(main())
    assert made == []
    assert list(root.path.iterdir()) == []
    assert not local_db.exists()


@pytest.mark.parametrize(
    "deployment",
    [
        {"mode": "public_demo", "customer_records": "synthetic", "v2": "off"},
        {"mode": "local", "customer_records": "dataset", "v2": "off"},
    ],
)
def test_local_preview_switches_never_install_the_public_api(monkeypatch, deployment):
    for flag in ("CHURNSENSE_V2_DATA_HUB_PREVIEW", "CHURNSENSE_V2_WORKFLOW_PREVIEW"):
        monkeypatch.setenv(flag, "1")
    cfg = dataclasses.replace(load_config(), deployment=Deployment(**deployment))
    assert public_api.install(FastAPI(), cfg, factory=Sessions.production) is False


def test_a_gate_shut_after_start_refuses_every_public_route_and_makes_nothing(
    tmp_path, cfg, monkeypatch, local_db
):
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)

    async def main():
        async with running(app), client(app) as visitor:
            assert (await visitor.post("/api/v2/session")).status_code == 201
            monkeypatch.setattr(public_gate, "load_config", load_config)  # shut
            for method, path in (
                ("POST", "/api/v2/session"),
                ("DELETE", "/api/v2/session"),
                ("GET", f"{WORKFLOW}/status"),
                ("POST", f"{WORKFLOW}/clock/advance"),
                ("POST", f"{WORKFLOW}/tasks/{NO_TASK}/calls"),
                ("POST", f"{WORKFLOW}/tasks/{NO_TASK}/next-call"),
                *STATELESS,
            ):
                answer = await visitor.request(method, path, json={"days": 1})
                assert answer.status_code == 404, (method, path)
                assert "set-cookie" not in answer.headers
            assert made[0].counts()["sessions"] == 1  # the shut gate made no second one

    _run(main())
    assert not local_db.exists()


def test_the_public_api_is_the_session_the_workflow_the_workbench_reads_and_the_check(
    tmp_path, cfg
):
    app, _ = _app(cfg, tmpfs_root(tmp_path))
    paths = set(app.openapi()["paths"])
    assert {p for p in paths if p.startswith("/api/v2") and not p.startswith(WORKFLOW)} == {
        "/api/v2/session",
        "/api/v2/portfolio/summary",
        "/api/v2/accounts",
        "/api/v2/accounts/{account_id}",
        "/api/v2/imports/preview",
        "/api/v2/imports/files",
    }
    # Each operation once: the local preview's routers are never what serves them here.
    operations = [
        (method, path)
        for path, item in app.openapi()["paths"].items()
        for method in item
        if path.startswith("/api/v2")
    ]
    assert len(operations) == len(set(operations))


# --- 14.2 the session and its cookie -------------------------------------------------------------


def test_a_new_visitor_gets_a_host_only_strict_secure_httponly_cookie_and_nothing_else(
    tmp_path, cfg
):
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)

    async def main():
        async with running(app), client(app) as visitor:
            answer = await visitor.post("/api/v2/session")
            assert answer.status_code == 201
            header = answer.headers["set-cookie"]
            cookie = _set_cookie(answer)[COOKIE]
            assert COOKIE.startswith("__Host-")
            assert cookie["secure"] is True and cookie["httponly"] is True
            assert cookie["samesite"].lower() == "strict"
            assert cookie["path"] == "/"
            assert cookie["domain"] == ""
            assert "domain" not in header.lower()
            assert cookie["max-age"] == str(int(Limits().absolute_seconds))
            token = cookie.value
            assert answer.json() == {
                "status": "active",
                "created": True,
                "idle_seconds_left": 1800,
                "seconds_left": 14400,
            }
            _no_secrets(answer, token, str(root.path))
            # Again, with the cookie: the same session, no new cookie.
            again = await visitor.post("/api/v2/session")
            assert (again.status_code, again.json()["created"]) == (200, False)
            assert "set-cookie" not in again.headers
            assert made[0].counts()["sessions"] == 1

    _run(main())


@pytest.mark.parametrize("start", [10531.264649500112, 130210.882, 523259.942])
def test_a_new_session_reports_its_full_lifetimes_whatever_the_server_clock_reads(
    tmp_path, cfg, start
):
    # Readings where ``created + duration - now`` rounds below or above the duration: the
    # CI runner whose uptime gave 14399 is reproduced here on purpose, not by chance.
    app, _ = _app(cfg, tmpfs_root(tmp_path), LIMITS, Clock(start))

    async def main():
        async with running(app), client(app) as visitor:
            answer = await visitor.post("/api/v2/session")
            assert answer.status_code == 201
            assert _set_cookie(answer)[COOKIE]["max-age"] == "14400"
            assert answer.json() == {
                "status": "active",
                "created": True,
                "idle_seconds_left": 1800,
                "seconds_left": 14400,
            }

    _run(main())


def test_ending_a_session_clears_the_cookie_with_the_same_attributes(tmp_path, cfg):
    root = tmpfs_root(tmp_path)
    app, _ = _app(cfg, root)

    async def main():
        async with running(app), client(app) as visitor:
            token = _set_cookie(await visitor.post("/api/v2/session"))[COOKIE].value
            answer = await visitor.delete("/api/v2/session")
            assert answer.status_code == 204
            cleared = _set_cookie(answer)[COOKIE]
            assert cleared.value == ""
            assert cleared["max-age"] == "0"
            assert cleared["secure"] is True and cleared["httponly"] is True
            assert cleared["samesite"].lower() == "strict" and cleared["path"] == "/"
            assert visitor.cookies.get(COOKIE) is None
            # The revoked token, sent again by hand: invalid, and nothing resolves.
            replay = await visitor.get(
                f"{WORKFLOW}/status", headers={"Cookie": f"{COOKIE}={token}"}
            )
            assert (replay.status_code, replay.json()["error"]) == (401, "session_invalid")
            assert list(root.path.iterdir()) == []

    _run(main())


@pytest.mark.parametrize(
    ("cookie", "error"),
    [
        (None, "session_required"),
        ("A" * 43, "session_invalid"),
        ("not a token", "session_invalid"),
        ("../ws-" + "0" * 32, "session_invalid"),
    ],
)
def test_the_workflow_needs_a_valid_session_and_makes_none(tmp_path, cfg, cookie, error, local_db):
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)

    async def main():
        async with running(app), client(app) as visitor:
            sent = {} if cookie is None else {"Cookie": f"{COOKIE}={cookie}"}
            for method, path in (
                ("GET", f"{WORKFLOW}/status"),
                ("GET", f"{WORKFLOW}/events"),
                ("POST", f"{WORKFLOW}/tasks"),
                ("POST", f"{WORKFLOW}/tasks/{NO_TASK}/calls"),
                ("POST", f"{WORKFLOW}/tasks/{NO_TASK}/next-call"),
            ):
                answer = await visitor.request(
                    method,
                    path,
                    json={"account_id": ACCOUNT, "playbook_id": PLAYBOOK},
                    headers=sent,
                )
                assert answer.status_code == 401
                assert answer.json()["error"] == error
                assert "set-cookie" not in answer.headers
                _no_secrets(answer)
            assert made[0].counts()["sessions"] == 0

    _run(main())
    assert list(root.path.iterdir()) == []
    assert not local_db.exists()


def test_a_tampered_cookie_is_invalid_and_the_real_one_still_works(tmp_path, cfg):
    app, _ = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as visitor:
            token = _set_cookie(await visitor.post("/api/v2/session"))[COOKIE].value
            flipped = token[:-1] + ("A" if token[-1] != "A" else "B")
            answer = await visitor.get(
                f"{WORKFLOW}/status", headers={"Cookie": f"{COOKIE}={flipped}"}
            )
            assert (answer.status_code, answer.json()["error"]) == (401, "session_invalid")
            assert (await visitor.get(f"{WORKFLOW}/status")).status_code == 200

    _run(main())


def test_an_expired_cookie_is_refused_and_a_new_session_replaces_it(tmp_path, cfg):
    clock = Clock()
    app, _ = _app(cfg, tmpfs_root(tmp_path), LIMITS, clock)

    async def main():
        async with running(app), client(app) as visitor:
            first = _set_cookie(await visitor.post("/api/v2/session"))[COOKIE].value
            clock.advance(LIMITS.idle_seconds)
            answer = await visitor.get(f"{WORKFLOW}/status")
            assert (answer.status_code, answer.json()["error"]) == (401, "session_expired")
            renewed = await visitor.post("/api/v2/session")
            assert renewed.status_code == 201
            assert _set_cookie(renewed)[COOKIE].value != first
            assert (await visitor.get(f"{WORKFLOW}/status")).status_code == 200

    _run(main())


def test_after_a_restart_an_old_cookie_resolves_to_nothing(tmp_path, cfg):
    root = tmpfs_root(tmp_path)

    async def main():
        first, _ = _app(cfg, root)
        async with running(first), client(first) as visitor:
            token = _set_cookie(await visitor.post("/api/v2/session"))[COOKIE].value
            await _task(visitor)
        second, _ = _app(cfg, root)
        async with running(second), client(second) as visitor:
            answer = await visitor.get(f"{WORKFLOW}/tasks", headers={"Cookie": f"{COOKIE}={token}"})
            assert (answer.status_code, answer.json()["error"]) == (401, "session_invalid")

    _run(main())


def test_two_running_applications_share_no_registry(tmp_path, cfg):
    one, made_one = _app(cfg, tmpfs_root(tmp_path, "one"))
    two, made_two = _app(cfg, tmpfs_root(tmp_path, "two"))

    async def main():
        async with running(one), running(two), client(one) as a, client(two) as b:
            await a.post("/api/v2/session")
            stolen = {"Cookie": f"{COOKIE}={a.cookies[COOKIE]}"}
            answer = await b.get(f"{WORKFLOW}/status", headers=stolen)
            assert (answer.status_code, answer.json()["error"]) == (401, "session_invalid")
        assert made_one[0] is not made_two[0]

    _run(main())


def test_a_cross_site_session_request_is_refused_before_anything_is_made(tmp_path, cfg):
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)

    async def main():
        async with running(app), client(app) as visitor:
            for headers in ({"Origin": "https://evil.example"}, {"Sec-Fetch-Site": "cross-site"}):
                answer = await visitor.post("/api/v2/session", headers=headers)
                assert answer.status_code == 403
            assert made[0].counts()["sessions"] == 0

    _run(main())
    assert list(root.path.iterdir()) == []


# --- 14.3 two visitors --------------------------------------------------------------------------


def test_two_visitors_never_see_or_change_each_others_workspace(tmp_path, cfg, local_db):
    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)
    answers: list[httpx.Response] = []

    async def main():
        async with running(app), client(app) as a, client(app) as b:
            answers.append(await a.post("/api/v2/session"))
            answers.append(await b.post("/api/v2/session"))
            token_a, token_b = a.cookies[COOKIE], b.cookies[COOKIE]
            assert token_a != token_b

            # 1, 2: different workspaces and database files.
            sessions = made[0]._sessions
            stores = {s.workspace: s.service.store.path for s in sessions.values()}
            assert len(stores) == 2 and len(set(stores.values())) == 2
            folder_a, folder_b = (
                sessions[hashlib.sha256(t.encode()).digest()].workspace for t in (token_a, token_b)
            )

            # 3, 6, 7: A's records are A's alone, by any identifier.
            start = await _today(b)
            task_a = await _task(a)
            listed_b = (await b.get(f"{WORKFLOW}/tasks")).json()
            assert task_a not in {t["task_id"] for t in listed_b["rows"]}
            assert (await b.get(f"{WORKFLOW}/tasks/{task_a}")).status_code == 404
            assert (await b.get(f"{WORKFLOW}/tasks/{task_a}/events")).status_code == 404
            week_a, week_b = [
                (await v.get(f"{WORKFLOW}/events", params={"page_size": 100})).json()["rows"]
                for v in (a, b)
            ]
            assert task_a in {row["event"]["task_id"] for row in week_a}
            assert task_a not in {row["event"]["task_id"] for row in week_b}
            moved = await b.post(
                f"{WORKFLOW}/tasks/{task_a}/transitions", json={"to_status": "approved"}
            )
            assert moved.status_code == 404
            called = await b.post(
                f"{WORKFLOW}/tasks/{task_a}/calls", json={"result": "talked", "said": "not_sure"}
            )
            assert called.status_code == 404
            planned = await b.post(
                f"{WORKFLOW}/tasks/{task_a}/next-call", json={"due_date": "2026-11-02"}
            )
            assert planned.status_code == 404
            task_b = await _task(b)  # the same account and playbook: no clash with A's
            assert (await a.get(f"{WORKFLOW}/tasks/{task_b}")).status_code == 404
            assert (await a.get(f"{WORKFLOW}/tasks/{task_a}")).status_code == 200

            # 4, 5: B's mutations and clock leave A alone, and the reverse.
            assert (await b.post(f"{WORKFLOW}/clock/advance", json={"days": 9})).status_code == 200
            assert await _today(a) == start
            assert (await a.post(f"{WORKFLOW}/clock/advance", json={"days": 2})).status_code == 200
            today_a, today_b = await _today(a), await _today(b)
            assert today_a != today_b != start

            # 8: nothing a request sends selects another workspace.
            sneaky = await a.get(
                f"{WORKFLOW}/tasks/{task_b}",
                headers={
                    "X-Workspace": folder_b,
                    "X-Session": token_b,
                    "Cookie": f"{COOKIE}={token_a}; workspace={folder_b}",
                },
            )
            assert sneaky.status_code == 404
            # A query naming B's folder or token is refused outright: no parameter selects one.
            queried = await a.get(
                f"{WORKFLOW}/tasks/{task_b}", params={"workspace": folder_b, "session": token_b}
            )
            assert queried.status_code in (404, 422)
            assert task_b not in queried.text.replace(f"/tasks/{task_b}", "")
            listed = await a.get(f"{WORKFLOW}/tasks", params={"workspace": folder_b})
            assert listed.status_code in (200, 422)
            if listed.status_code == 200:
                assert task_b not in listed.text
            refused = await a.post(
                f"{WORKFLOW}/clock/advance",
                json={"days": 1, "workspace": folder_b, "session": token_b},
            )
            assert refused.status_code == 422
            assert await _today(b) == today_b
            # Both cookies at once: the first well-formed value is used, never a merge.
            both = await a.get(
                f"{WORKFLOW}/status", headers={"Cookie": f"{COOKIE}={token_a}; {COOKIE}={token_b}"}
            )
            assert both.json()["clock"]["today"] in (today_a, today_b)

            # 10: both go on normally.
            for visitor in (a, b):
                status = await visitor.get(f"{WORKFLOW}/status")
                assert status.status_code == 200
                answers.append(status)
                answers.append(await visitor.get(f"{WORKFLOW}/tasks"))
            # 9: no answer to either names a path, a folder or the other's token.
            for answer in answers:
                _no_secrets(answer, str(root.path), folder_a, folder_b)

    _run(main())
    assert not local_db.exists()


def test_concurrent_requests_from_two_visitors_stay_apart(tmp_path, cfg):
    app, made = _app(cfg, tmpfs_root(tmp_path), Limits(creations=ROOMY, writes=ROOMY))

    async def main():
        async with running(app), client(app) as a, client(app) as b:
            await a.post("/api/v2/session")
            await b.post("/api/v2/session")
            start = await _today(a)

            async def advance(visitor, days):
                answer = await visitor.post(f"{WORKFLOW}/clock/advance", json={"days": days})
                assert answer.status_code in (200, 409), answer.text
                return answer.status_code == 200

            done = await asyncio.gather(
                *(advance(a, 1) for _ in range(4)), *(advance(b, 3) for _ in range(4))
            )
            moved_a, moved_b = sum(done[:4]), sum(done[4:])
            today_a, today_b = await _today(a), await _today(b)
            # Each moved by exactly its own successful requests, and nothing of the other's.
            base = datetime.date.fromisoformat(start)
            assert datetime.date.fromisoformat(today_a) == base + datetime.timedelta(days=moved_a)
            assert datetime.date.fromisoformat(today_b) == base + datetime.timedelta(
                days=3 * moved_b
            )
            for session in made[0]._sessions.values():
                assert (session.refs, session.lock.locked()) == (0, False)

    _run(main())


# --- 14.6 the database --------------------------------------------------------------------------


def _pragmas(connection: sqlite3.Connection) -> dict[str, object]:
    return {
        name: connection.execute(f"PRAGMA {name}").fetchone()[0]
        for name in (
            "page_size",
            "journal_mode",
            "max_page_count",
            "cache_spill",
            "cache_size",
            "temp_store",
            "mmap_size",
        )
    }


def test_every_connection_to_a_public_database_has_the_public_profile(tmp_path, cfg):
    app, made = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as visitor:
            await visitor.post("/api/v2/session")
            store = next(iter(made[0]._sessions.values())).service.store
            for _ in range(2):  # each connection is its own: each is set up again
                with store.connection() as connection:
                    assert _pragmas(connection) == {
                        "page_size": workflow_store.PUBLIC_PAGE_SIZE,
                        "journal_mode": "delete",
                        "max_page_count": LIMITS.max_pages,
                        "cache_spill": 0,
                        "cache_size": -workflow_store.PUBLIC_CACHE_KIB,
                        "temp_store": 2,
                        "mmap_size": 0,
                    }
            # A plain connection that skips the profile sees the defaults: it is per connection.
            plain = sqlite3.connect(store.path)
            try:
                assert plain.execute("PRAGMA max_page_count").fetchone()[0] > LIMITS.max_pages
            finally:
                plain.close()

    _run(main())


def test_the_local_preview_keeps_its_own_profile(tmp_path):
    store = workflow_store.Store(Path(os.path.realpath(tmp_path)) / "local" / "w.sqlite3")
    assert store.profile.public is False
    with store.connection() as connection:
        assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert connection.execute("PRAGMA synchronous").fetchone()[0] == 1
        assert connection.execute("PRAGMA max_page_count").fetchone()[0] > 1_000_000


def test_a_cap_below_the_files_own_size_is_refused_not_assumed(tmp_path):
    # SQLite never sets max_page_count below the file's size; the read-back catches it.
    path = Path(os.path.realpath(tmp_path)) / "p" / "w.sqlite3"
    seeded = workflow_store.Store(path, profile=workflow_store.public_profile(384))
    workflow_store_service(seeded).ensure_scenario()
    with pytest.raises(workflow_store.StoreError, match="max_page_count") as caught:
        workflow_store.Store(path, profile=workflow_store.public_profile(50))
    assert str(path) not in str(caught.value)


class _Ignoring:
    """A connection that silently ignores one setting, as an SQLite build might."""

    def __init__(self, connection: sqlite3.Connection, ignored: str) -> None:
        self._connection, self._ignored = connection, ignored

    def execute(self, sql: str):
        if sql.startswith(f"PRAGMA {self._ignored} ="):
            return self._connection.execute("SELECT 1")
        return self._connection.execute(sql)


@pytest.mark.parametrize(
    "name", ["page_size", "journal_mode", "cache_spill", "temp_store", "mmap_size"]
)
def test_a_setting_sqlite_does_not_take_is_refused(tmp_path, name):
    connection = sqlite3.connect(Path(os.path.realpath(tmp_path)) / "w.sqlite3")
    try:
        if name == "page_size":  # as if this build's default were another size
            connection.execute("PRAGMA page_size = 8192")
        if name == "journal_mode":
            connection.execute("PRAGMA journal_mode = WAL")
        if name == "mmap_size":
            connection.execute("PRAGMA mmap_size = 4096")
        if name == "temp_store":
            connection.execute("PRAGMA temp_store = FILE")
        with pytest.raises(workflow_store.StoreError, match=name):
            workflow_store._bound(_Ignoring(connection, name), 384)
    finally:
        connection.close()


def _header_page_size(path: Path) -> int:
    """The page size written in the file's own header (bytes 16-17, big-endian; 1 = 65536)."""
    raw = int.from_bytes(path.read_bytes()[16:18], "big")
    return 65536 if raw == 1 else raw


def _files(folder: Path) -> dict[str, str]:
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(folder.iterdir())}


def _with_page_size(path: Path, size: int) -> None:
    """Rewrite a closed workflow database with pages of ``size`` bytes (a rollback-journal
    file: ``VACUUM`` changes the page size only outside write-ahead logging)."""
    connection = sqlite3.connect(path, isolation_level=None)
    try:
        assert connection.execute("PRAGMA journal_mode = DELETE").fetchone()[0] == "delete"
        connection.execute(f"PRAGMA page_size = {size}")
        connection.execute("VACUUM")
        assert connection.execute("PRAGMA page_size").fetchone()[0] == size
    finally:
        connection.close()


def test_the_public_page_size_is_4096_bytes_and_bounds_the_workspace():
    assert workflow_store.PUBLIC_PAGE_SIZE == 4096
    # The deployed cap: 384 pages of 4096 bytes, 1.5 MiB a workspace database.
    assert Limits().max_pages * workflow_store.PUBLIC_PAGE_SIZE == 3 * 2**19


def test_a_new_public_database_is_made_with_4096_byte_pages(tmp_path):
    path = Path(os.path.realpath(tmp_path)) / "p" / "w.sqlite3"
    store = workflow_store.Store(path, profile=workflow_store.public_profile(384))
    workflow_store_service(store).ensure_scenario()
    assert _header_page_size(path) == 4096  # what SQLite wrote, not what a pragma reports
    with store.connection() as connection:
        assert connection.execute("PRAGMA page_size").fetchone()[0] == 4096
        pages = connection.execute("PRAGMA page_count").fetchone()[0]
    assert path.stat().st_size == pages * 4096


def test_the_profile_sets_the_page_size_before_the_schema_whatever_was_pending(tmp_path):
    # As if this SQLite build defaulted to another size: the profile, not the default,
    # decides the size the schema is written with.
    path = Path(os.path.realpath(tmp_path)) / "w.sqlite3"
    connection = sqlite3.connect(path, isolation_level=None)
    try:
        connection.execute("PRAGMA page_size = 8192")
        assert connection.execute("PRAGMA page_size").fetchone()[0] == 8192
        workflow_store._bound(connection, 384)
        connection.execute("CREATE TABLE t (x)")
    finally:
        connection.close()
    assert _header_page_size(path) == 4096


@pytest.mark.parametrize("size", [1024, 8192, 65536])
def test_a_database_of_another_page_size_is_refused_and_left_exactly_as_it_was(tmp_path, size):
    folder = Path(os.path.realpath(tmp_path)) / "p"
    path = folder / "w.sqlite3"
    workflow_service = workflow_store_service(
        workflow_store.Store(path, profile=workflow_store.public_profile(384))
    )
    workflow_service.ensure_scenario()
    _with_page_size(path, size)
    before = _files(folder)
    with pytest.raises(workflow_store.StoreError, match="page_size") as caught:
        workflow_store.Store(path, profile=workflow_store.public_profile(10_000))
    assert str(path) not in str(caught.value)
    # Every connection checks again: a store already open refuses the file it now finds.
    with pytest.raises(workflow_store.StoreError, match="page_size"):
        workflow_service.store.read(lambda c: c.execute("SELECT 1").fetchone())
    # Nothing rewritten, nothing left beside it: the same bytes, the same files.
    assert _files(folder) == before
    assert _header_page_size(path) == size


def test_a_write_ahead_logged_file_of_another_page_size_is_refused_before_any_setting(tmp_path):
    # A rollback-journal file would look the same whether the journal mode were set before
    # or after the page-size check; one in write-ahead logging shows it: refused while it
    # is still in WAL mode (header bytes 18 and 19 are 2), its page size untouched.
    folder = Path(os.path.realpath(tmp_path)) / "p"
    path = folder / "w.sqlite3"
    workflow_store_service(
        workflow_store.Store(path, profile=workflow_store.public_profile(384))
    ).ensure_scenario()
    _with_page_size(path, 8192)
    connection = sqlite3.connect(path, isolation_level=None)
    try:
        assert connection.execute("PRAGMA journal_mode = WAL").fetchone()[0] == "wal"
    finally:
        connection.close()
    assert path.read_bytes()[18:20] == b"\x02\x02"
    with pytest.raises(workflow_store.StoreError, match="page_size"):
        workflow_store.Store(path, profile=workflow_store.public_profile(10_000))
    assert path.read_bytes()[18:20] == b"\x02\x02"
    assert _header_page_size(path) == 8192


def test_the_local_preview_neither_sets_nor_checks_the_page_size(tmp_path):
    path = Path(os.path.realpath(tmp_path)) / "local" / "w.sqlite3"
    workflow_store.Store(path)
    _with_page_size(path, 8192)
    store = workflow_store.Store(path)  # as it always did: opened, write-ahead logging
    with store.connection() as connection:
        assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert connection.execute("PRAGMA page_size").fetchone()[0] == 8192


def test_a_linked_rollback_journal_is_refused_for_a_public_workspace(tmp_path):
    folder = Path(os.path.realpath(tmp_path)) / "p"
    path = folder / "w.sqlite3"
    store = workflow_store.Store(path, profile=workflow_store.public_profile(384))
    outside = Path(os.path.realpath(tmp_path)) / "outside"
    outside.write_text("keep me")
    journal = folder / "w.sqlite3-journal"
    journal.symlink_to(outside)
    with pytest.raises(workflow_store.StoreError, match="symbolic link"):
        store.read(lambda c: c.execute("SELECT 1").fetchone())
    with pytest.raises(workflow_store.StoreError, match="symbolic link"):
        workflow_store.Store(path, profile=workflow_store.public_profile(384))
    assert outside.read_text() == "keep me"
    assert journal.is_symlink()


def test_a_full_workspace_answers_507_and_stays_whole_and_alone(tmp_path, cfg):
    root = tmpfs_root(tmp_path)
    # The seeded scenario is 127 pages: a cap of 130 leaves room for a few writes only.
    app, made = _app(cfg, root, dataclasses.replace(LIMITS, max_pages=130))

    async def main():
        async with running(app), client(app) as a, client(app) as b:
            assert (await a.post("/api/v2/session")).status_code == 201
            assert (await b.post("/api/v2/session")).status_code == 201
            full = None
            assignees = [
                m["member_id"] for m in (await a.get(f"{WORKFLOW}/status")).json()["assignees"]
            ]
            assert len(assignees) >= 2
            task = await _task(a)
            for n in range(2000):
                answer = await a.post(
                    f"{WORKFLOW}/tasks/{task}/assignee", json={"assignee_id": assignees[n % 2]}
                )
                if answer.status_code == 507:
                    full = answer
                    break
                assert answer.status_code == 200, answer.text
            assert full is not None, "the page cap was never reached"
            assert full.json()["error"] == "workspace_full"
            _no_secrets(full, str(root.path))
            # Still readable, still whole; B never noticed.
            assert (await a.get(f"{WORKFLOW}/status")).status_code == 200
            for session in made[0]._sessions.values():
                with session.service.store.connection() as connection:
                    assert connection.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
                    assert connection.execute("PRAGMA page_count").fetchone()[0] <= 130
                    assert connection.execute("PRAGMA page_size").fetchone()[0] == 4096
                # The cap is a cap in bytes: the file never grew past its pages.
                assert session.service.store.path.stat().st_size <= 130 * 4096
            assert (await b.post(f"{WORKFLOW}/clock/advance", json={"days": 1})).status_code == 200
            # Nothing but workspace folders and SQLite's own files anywhere in the root.
            for path in root.path.rglob("*"):
                rel = path.relative_to(root.path).parts
                assert len(rel) in (1, 2)
                assert rel[0].startswith("ws-")
                if len(rel) == 2:
                    assert rel[1] in SQLITE_FILES

    _run(main())


# --- 14.7 readiness and the root ------------------------------------------------------------------


def test_readiness_follows_the_root_and_names_nothing(tmp_path, cfg):
    root = tmpfs_root(tmp_path)
    app, _ = _app(cfg, root)

    async def main():
        async with running(app), client(app) as visitor:
            assert public_api.storage_ready(app) is True
            root.path.chmod(0o755)
            try:
                assert public_api.storage_ready(app) is False
                answer = await visitor.post("/api/v2/session")
                assert (answer.status_code, answer.json()["error"]) == (503, "storage_unavailable")
                assert "set-cookie" not in answer.headers
                _no_secrets(answer, str(root.path))
            finally:
                root.path.chmod(0o700)
            assert public_api.storage_ready(app) is True
        assert public_api.storage_ready(app) is False  # stopped: nothing runs

    _run(main())


def test_an_ordinary_folder_never_serves_as_the_root(tmp_path, cfg, local_db):
    plain = WorkspaceRoot(make_root(tmp_path), mountinfo=base_mounts)
    app, _ = _app(cfg, plain)

    async def main():
        async with running(app), client(app) as visitor:
            answer = await visitor.post("/api/v2/session")
            assert (answer.status_code, answer.json()["error"]) == (503, "storage_unavailable")
            assert (await visitor.get(f"{WORKFLOW}/status")).status_code == 401

    _run(main())
    assert list(plain.path.iterdir()) == []
    assert not local_db.exists()


def test_the_ready_route_adds_the_storage_check_only_where_installed(monkeypatch):
    # The real application, gate shut: not installed, so readiness is exactly as before.
    assert public_api.storage_ready(api_main.app) is None
    monkeypatch.setattr(api_main, "readiness", lambda: {"model": True, "dataset": True})
    monkeypatch.setattr(api_main.spa, "is_built", lambda _app: True)
    for storage, status in ((None, 200), (True, 200), (False, 503)):
        monkeypatch.setattr(api_main.public_api, "storage_ready", lambda _app, s=storage: s)
        answer = api_main.ready()
        body = answer.body.decode()
        assert answer.status_code == status, storage
        assert ('"not_ready"' in body) is (status == 503)
        assert "run" not in body and "tmpfs" not in body


def test_the_public_sessions_need_the_single_worker_the_image_runs():
    # The registry and every limit are this process's memory: a second worker or replica
    # would be a second registry, so a visitor's cookie would work on one and not the other.
    dockerfile = (PROJECT_ROOT / "Dockerfile").read_text()
    cmd = dockerfile[dockerfile.index("\nCMD ") :]
    assert '"--workers", "1"' in cmd
    assert "gunicorn" not in dockerfile and "WEB_CONCURRENCY" not in dockerfile


# --- 14.5 limits on the request path -------------------------------------------------------------


def test_writes_spend_the_sessions_budget_and_reads_do_not(tmp_path, cfg):
    limits = dataclasses.replace(LIMITS, writes=RateLimit(burst=2, per_seconds=60.0))
    app, _ = _app(cfg, tmpfs_root(tmp_path), limits)

    async def main():
        async with running(app), client(app) as a, client(app) as b:
            await a.post("/api/v2/session")
            await b.post("/api/v2/session")
            for _ in range(2):
                assert (
                    await a.post(f"{WORKFLOW}/clock/advance", json={"days": 1})
                ).status_code == 200
            over = await a.post(f"{WORKFLOW}/clock/advance", json={"days": 1})
            assert (over.status_code, over.json()["error"]) == (429, "rate_limited")
            assert over.headers["retry-after"] == "60"
            _no_secrets(over)
            for _ in range(5):
                assert (await a.get(f"{WORKFLOW}/status")).status_code == 200
            # Keyed on the server's session, not the address: B, from the same address, is fine.
            assert (await b.post(f"{WORKFLOW}/clock/advance", json={"days": 1})).status_code == 200

    _run(main())


def test_a_busy_workspace_answers_409_and_a_full_database_pool_503(tmp_path, cfg):
    limits = dataclasses.replace(LIMITS, lock_wait_seconds=0.2, db_slots=1)
    app, made = _app(cfg, tmpfs_root(tmp_path), limits)

    async def main():
        async with running(app), client(app) as a, client(app) as b:
            await a.post("/api/v2/session")
            await b.post("/api/v2/session")
            sessions = made[0]
            release = asyncio.Event()
            entered = asyncio.Event()

            async def hold():
                async with sessions.lease(a.cookies[COOKIE], write=False):
                    entered.set()
                    await release.wait()

            holder = asyncio.create_task(hold())
            await entered.wait()
            busy = await a.get(f"{WORKFLOW}/status")
            assert (busy.status_code, busy.json()["error"]) == (409, "workspace_busy")
            assert busy.headers["retry-after"] == "1"
            full = await b.get(f"{WORKFLOW}/status")
            assert (full.status_code, full.json()["error"]) == (503, "db_capacity_exceeded")
            for answer in (busy, full):
                _no_secrets(answer)
            release.set()
            await holder
            assert (await a.get(f"{WORKFLOW}/status")).status_code == 200
            assert (await b.get(f"{WORKFLOW}/status")).status_code == 200
            for session in sessions._sessions.values():
                assert (session.refs, session.lock.locked()) == (0, False)

    _run(main())


def test_the_lease_ends_with_the_routes_work_whatever_the_route_answers(tmp_path, cfg):
    app, made = _app(cfg, tmpfs_root(tmp_path))

    async def main():
        async with running(app), client(app) as visitor:
            await visitor.post("/api/v2/session")
            for method, path, body in (
                ("GET", f"{WORKFLOW}/tasks/00000000-0000-4000-8000-000000000000", None),  # 404
                ("POST", f"{WORKFLOW}/clock/advance", {"days": 0}),  # 422 validation
                (
                    "POST",
                    f"{WORKFLOW}/tasks",
                    {"account_id": "DEMO-ACC-000001", "playbook_id": PLAYBOOK},
                ),
                ("GET", f"{WORKFLOW}/status", None),
            ):
                await visitor.request(method, path, json=body)
                (session,) = made[0]._sessions.values()
                assert (session.refs, session.waiters, session.lock.locked()) == (0, 0, False)
                assert not made[0]._slots.locked()

    _run(main())


# --- the public status: what a visitor's workspace is, said truthfully -------------------------

PUBLIC_STATUS_KEYS = [
    "mode",
    "authentication",
    "tenant_isolation",
    "workspace_isolation",
    "workspace",
    "principal",
    "assignees",
    "clock",
    "evidence_max_age_days",
    "evidence",
    "clock_origin",
    "storage",
    "schema_version",
    "scenario_version",
    "notes",
]
#: The local preview's status, key for key and in order, as it was before public workspaces.
LOCAL_STATUS_KEYS = [k for k in PUBLIC_STATUS_KEYS if k not in ("workspace_isolation", "workspace")]


def test_the_public_status_says_anonymous_session_per_session_workspace_and_no_tenant(
    tmp_path, cfg, local_db
):
    from churnsense.workspace import workflow

    root = tmpfs_root(tmp_path)
    app, made = _app(cfg, root)

    async def main():
        async with running(app), client(app) as a, client(app) as b:
            assert (await a.get(f"{WORKFLOW}/status")).json()["error"] == "session_required"
            await a.post("/api/v2/session")
            await b.post("/api/v2/session")
            answer = await a.get(f"{WORKFLOW}/status")
            assert answer.status_code == 200
            status = answer.json()
            assert list(status) == PUBLIC_STATUS_KEYS
            assert {k: status[k] for k in PUBLIC_STATUS_KEYS[:4]} == {
                "mode": "public_demo",
                "authentication": "anonymous_session",
                "tenant_isolation": "none",
                "workspace_isolation": "per_session",
            }
            assert status["storage"] == "ephemeral_session_sqlite"
            assert status["clock_origin"] == "scenario"
            assert status["notes"] == [
                workflow.NOTE_PUBLIC,
                workflow.NOTE_PUBLIC_CLOCK,
                workflow.NOTE_EVIDENCE,
            ]
            # Nothing the local preview says of itself, and no tenant claimed anywhere.
            notes = " ".join(status["notes"]).lower()
            assert "local" not in notes and "no tenant" in notes
            token = a.cookies[COOKIE]
            workspace = made[0]._sessions[hashlib.sha256(token.encode()).digest()].workspace
            _no_secrets(answer, token, workspace, str(root.path))
            # Each visitor's status is of its own workspace: A's date moves, B's does not.
            before_b = await _today(b)
            moved = await a.post(f"{WORKFLOW}/clock/advance", json={"days": 3})
            assert moved.status_code == 200
            assert await _today(a) != await _today(b) == before_b
            assert (await b.get(f"{WORKFLOW}/status")).json()["workspace_isolation"] == (
                "per_session"
            )

    _run(main())
    assert not local_db.exists()


def test_the_local_status_is_as_it_always_was(tmp_path):
    from churnsense.workspace import workflow

    store = workflow_store.Store(Path(os.path.realpath(tmp_path)) / "local" / "w.sqlite3")
    service = workflow_store_service(store)
    service.ensure_scenario()
    status = service.status()
    assert type(status).__name__ == "WorkflowStatus"
    dumped = status.model_dump(mode="json")
    assert list(dumped) == LOCAL_STATUS_KEYS
    assert (dumped["mode"], dumped["authentication"], dumped["tenant_isolation"]) == (
        "local_preview",
        "none",
        "none",
    )
    assert dumped["storage"] == "local_sqlite"
    assert dumped["notes"] == [workflow.NOTE_LOCAL, workflow.NOTE_CLOCK, workflow.NOTE_EVIDENCE]


def test_each_status_route_answers_for_its_own_kind_of_workspace_only(tmp_path):
    from churnsense.workspace import workflow_api
    from churnsense.workspace import workflow_schemas as wf

    base = Path(os.path.realpath(tmp_path))
    local = workflow_store_service(workflow_store.Store(base / "local" / "w.sqlite3"))
    public = workflow_store_service(
        workflow_store.Store(
            base / "public" / "w.sqlite3", profile=workflow_store.public_profile(384)
        )
    )
    for service in (local, public):
        service.ensure_scenario()
    assert isinstance(workflow_api.status(local), wf.WorkflowStatus)
    assert isinstance(workflow_api.public_status(public), wf.PublicWorkflowStatus)
    # The kind is the store's profile, never guessed: the wrong pairing fails closed.
    with pytest.raises(RuntimeError, match="public workspace"):
        workflow_api.status(public)
    with pytest.raises(RuntimeError, match="local workspace"):
        workflow_api.public_status(local)
