"""The public V2 API's stateless routes: the Workbench's reads and the Data Hub check.

Behind the public gate, ``GET /api/v2/portfolio/summary``, ``/api/v2/accounts`` and
``/api/v2/accounts/{account_id}`` read the synthetic book and ``POST
/api/v2/imports/preview`` checks a CSV in memory. None of them needs a demo session,
makes one, or touches a visitor's workspace; each answers exactly as the local preview's
route does, spends the budget it is meant to, and the check keeps nothing it was sent.

Every request goes through the application's own layers (``tests.public_v2.build_app``)
with a browser-like client over ``https://``. Every upload is synthetic
(``tests/workspace_csv.py``).
"""

from __future__ import annotations

import asyncio
import logging
import os
import threading
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from starlette.datastructures import FormData

from churnsense.api import main as api_main
from churnsense.api import middleware, state
from churnsense.config import RateLimit, load_config
from churnsense.workspace import api as data_hub_api
from churnsense.workspace import public_api, public_gate, workbench, workbench_api, workflow_store
from churnsense.workspace.data_files.api import FILES_PATH
from churnsense.workspace.public_sessions import Limits, Sessions
from tests.data_files_csv import body, whole
from tests.public_v2 import HOST, build_app, client, factory_for, open_gate, running, tmpfs_root
from tests.test_workspace_api import _Opened, _writes
from tests.workspace_csv import payload, row

SUMMARY = "/api/v2/portfolio/summary"
ACCOUNTS = "/api/v2/accounts"
ACCOUNT = "DEMO-ACC-000002"
PREVIEW = data_hub_api.PREVIEW_PATH
ROOMY = RateLimit(burst=1000, per_seconds=1.0)
SECRET = "SECRET-7f3a"

#: The same reads, asked of both the public and the local routes.
READS = (
    SUMMARY,
    ACCOUNTS,
    f"{ACCOUNTS}?level=attention&sort=renewal_asc&page_size=5",
    f"{ACCOUNTS}?currency=USD&sort=mrr_desc&page=2&page_size=3",
    f"{ACCOUNTS}?q=00000&status=active&status=trialing",
    f"{ACCOUNTS}?renewal_within_days=30&page=10000",
    f"{ACCOUNTS}/{ACCOUNT}",
    f"{ACCOUNTS}/DEMO-ACC-999999",
    f"{ACCOUNTS}?unknown=1",
    f"{ACCOUNTS}?page=1&page=2",
    f"{ACCOUNTS}?page_size=0",
    f"{SUMMARY}?page=1",
    f"{ACCOUNTS}/{ACCOUNT}?x=1",
)


# --- the applications --------------------------------------------------------------------------


@pytest.fixture
def roomy(monkeypatch) -> None:
    """Budgets no test trips by accident: each budget test sets its own."""
    monkeypatch.setattr(middleware, "RATE_LIMITS", {"query": ROOMY, "batch": ROOMY})


@pytest.fixture
def local_db(tmp_path, monkeypatch) -> Path:
    """Where the local preview's database would be: no public request may ever make it."""
    path = Path(os.path.realpath(tmp_path)) / "local-preview" / "workflow.sqlite3"
    monkeypatch.setenv(workflow_store.DB_ENV, str(path))
    return path


@pytest.fixture
def public(tmp_path, monkeypatch, roomy, local_db) -> tuple[FastAPI, list[Sessions], Path]:
    """The public application, its registries (one per start) and its workspace root."""
    cfg = open_gate(monkeypatch)
    root = tmpfs_root(tmp_path)
    make, made = factory_for(root, Limits(creations=ROOMY, writes=ROOMY))
    return build_app(cfg, make), made, root.path


def local_app() -> FastAPI:
    """The local preview's routes, as ``churnsense.workspace.api.install`` adds them, on an
    application with the same layers: the configuration is the local one (``mode: local``)."""
    app = FastAPI()
    app.add_middleware(middleware.RateLimit)
    app.add_middleware(middleware.BodySizeLimit)
    app.add_middleware(middleware.TrustedHosts, allowed_hosts=[HOST])
    app.add_middleware(middleware.LoopbackOnly, trusted_proxies=[])
    app.add_middleware(middleware.SecurityHeaders)
    for exc, handler in api_main.app.exception_handlers.items():
        app.add_exception_handler(exc, handler)
    app.include_router(data_hub_api.router, prefix=data_hub_api.PREFIX)
    app.include_router(workbench_api.router, prefix=data_hub_api.PREFIX)
    middleware.add_local_paths(
        app,
        uploads={PREVIEW},
        queries={SUMMARY, ACCOUNTS},
    )
    return app


def _run(coro):
    return asyncio.run(coro)


def _as_visitor(public, test: Callable[[httpx.AsyncClient], Awaitable[None]]) -> None:
    """``test`` run by one browser-like visitor of the running public application."""
    app, _, _ = public

    async def main():
        async with running(app), client(app) as visitor:
            await test(visitor)

    _run(main())


def _file(body: bytes, name: str = "accounts.csv") -> dict:
    return {"file": (name, body, "text/csv")}


@pytest.fixture
def no_lease(monkeypatch) -> Iterator[list[str]]:
    """Any workflow lease or new session taken while it is in place is recorded and refused."""
    taken: list[str] = []

    def refuse(self, *args, **kwargs):
        taken.append("lease")
        raise AssertionError("a stateless route took a workflow lease")

    async def refuse_open(self, *args, **kwargs):
        taken.append("open")
        raise AssertionError("a stateless route made a session")

    monkeypatch.setattr(Sessions, "lease", refuse)
    monkeypatch.setattr(Sessions, "open", refuse_open)
    yield taken
    assert taken == []


# --- the Workbench's reads ---------------------------------------------------------------------


def test_the_reads_answer_exactly_as_the_local_preview_without_a_session(public, no_lease):
    app, made, root = public
    local = local_app()

    async def main():
        async with (
            running(app),
            client(app) as visitor,
            client(local) as reference,
        ):
            for path in READS:
                mine, theirs = await visitor.get(path), await reference.get(path)
                assert (mine.status_code, mine.json()) == (theirs.status_code, theirs.json()), path
                assert "set-cookie" not in mine.headers, path
            assert made[0].counts() == {
                "sessions": 0,
                "making": 0,
                "pending": 0,
                "reserved": 0,
                "slot_waiters": 0,
            }

    _run(main())
    assert list(root.iterdir()) == []


def test_the_reads_are_the_synthetic_book_and_its_known_refusals(public):
    async def main(visitor):
        summary = await visitor.get(SUMMARY)
        assert summary.status_code == 200
        assert summary.json() == workbench.portfolio_summary(workbench.load_book()).model_dump(
            mode="json"
        )
        listed = await visitor.get(ACCOUNTS, params={"page_size": 5})
        assert listed.status_code == 200
        body = listed.json()
        assert body["page_size"] == 5 and len(body["rows"]) == 5
        assert all(r["account_id"].startswith("DEMO-ACC-") for r in body["rows"])
        one = await visitor.get(f"{ACCOUNTS}/{ACCOUNT}")
        assert one.status_code == 200 and one.json()["account_id"] == ACCOUNT
        missing = await visitor.get(f"{ACCOUNTS}/DEMO-ACC-999999")
        assert (missing.status_code, missing.json()["detail"]) == (404, "No account with that ID.")
        for path, params in (
            (ACCOUNTS, {"nope": "1"}),
            (ACCOUNTS, [("sort", "priority"), ("sort", "mrr_desc")]),
            (ACCOUNTS, {"page_size": workbench.MAX_PAGE_SIZE + 1}),
            (SUMMARY, {"page": "1"}),
        ):
            refused = await visitor.get(path, params=params)
            assert refused.status_code == 422, (path, params)

    _as_visitor(public, main)


def test_every_read_generates_its_own_book_and_keeps_none(public, monkeypatch):
    built: list[workbench.Book] = []
    load = workbench.load_book

    def counted(*args, **kwargs):
        book = load(*args, **kwargs)
        built.append(book)
        return book

    monkeypatch.setattr(workbench, "load_book", counted)
    modules = (workbench, workbench_api, public_api)
    before = {m.__name__: set(vars(m)) for m in modules}

    async def main(visitor):
        for _ in range(2):
            assert (await visitor.get(SUMMARY)).status_code == 200
            assert (await visitor.get(ACCOUNTS)).status_code == 200

    _as_visitor(public, main)
    assert len(built) == 4 and len({id(b) for b in built}) == 4
    assert {m.__name__: set(vars(m)) for m in modules} == before


def test_each_read_spends_the_query_budget_and_no_variant_escapes_it(public, monkeypatch):
    app, _, _ = public
    monkeypatch.setattr(middleware, "RATE_LIMITS", {"query": RateLimit(burst=4, per_seconds=3600)})

    async def main():
        async with running(app), client(app) as visitor:
            for method, path in (
                ("GET", SUMMARY),
                ("GET", ACCOUNTS),
                ("GET", f"{ACCOUNTS}/{ACCOUNT}"),
                ("HEAD", f"{ACCOUNTS}/{ACCOUNT}"),  # budgeted as the GET it runs
            ):
                assert (await visitor.request(method, path)).status_code in (200, 405), path
            for path in (SUMMARY, ACCOUNTS, f"{ACCOUNTS}/{ACCOUNT}", f"{ACCOUNTS}/DEMO-ACC-1"):
                refused = await visitor.get(path)
                assert refused.status_code == 429, path
                assert refused.json()["error"] == "rate_limited"
                assert int(refused.headers["Retry-After"]) >= 1
            # No spelling of a read is answered by the route without spending the budget:
            # a variant either spends it too, or is never routed to a read at all.
            for path in (
                f"{SUMMARY}/",
                f"{ACCOUNTS}/",
                f"{ACCOUNTS}/{ACCOUNT}/",
                "/api/v2//accounts",
                "/API/v2/accounts",
                "/api/v2/accounts%2F" + ACCOUNT,
            ):
                answer = await visitor.get(path, follow_redirects=False)
                assert answer.status_code != 200, path

    _run(main())


def test_the_account_prefix_is_exact_and_belongs_to_the_installing_application(public):
    app, _, _ = public
    assert middleware.is_local_query(f"{ACCOUNTS}/{ACCOUNT}", app)
    assert middleware.is_local_query(SUMMARY, app) and middleware.is_local_query(ACCOUNTS, app)
    # A sibling sharing the first letters is not under the prefix; nor is any other app's.
    assert not middleware.is_local_query("/api/v2/accountsX", app)
    assert not middleware.is_local_query("/api/v2/accounts-export", app)
    assert not middleware.is_local_query(f"{ACCOUNTS}/{ACCOUNT}", FastAPI())
    assert not middleware.is_local_query(f"{ACCOUNTS}/{ACCOUNT}", None)
    # The local preview budgets its two whole-book reads only, as it always has.
    assert not middleware.is_local_query(f"{ACCOUNTS}/{ACCOUNT}", local_app())
    with pytest.raises(ValueError, match="start and end"):
        middleware.add_local_paths(FastAPI(), query_prefixes={"/api/v2/accounts"})
    with pytest.raises(ValueError, match="start and end"):
        middleware.add_local_paths(FastAPI(), query_prefixes={"api/v2/accounts/"})


# --- the Data Hub check ------------------------------------------------------------------------


def test_the_check_answers_exactly_as_the_local_preview_without_a_session(public, no_lease):
    app, made, root = public
    local = local_app()
    status_csv = b"Ref,Snapshot,State,Monthly,Cur\nSYN-1,2026-10-31,unpaid,10.5,USD\n"
    forms = (
        {"files": _file(payload([row(), row(account_external_id="SYN-2", mrr="x")]))},
        {
            "files": _file(status_csv),
            "data": {
                "mapping": '{"Ref":"account_external_id","Snapshot":"as_of_date",'
                '"State":"status","Monthly":"mrr","Cur":"currency"}',
                "status_mapping": '{"unpaid":"unpaid"}',
            },
        },
        {"files": _file(b"")},
        {"files": _file(b"\xff\xfe" * 100)},
        {"files": _file(payload([row()])), "data": {"mapping": "{"}},
        {"files": _file(payload([row()])), "data": {"other": "1"}},
        {"files": {"file": ("a.csv", payload([row()])), "file2": ("b.csv", payload([row()]))}},
        {"data": {"mapping": "{}"}},
    )

    async def main():
        async with running(app), client(app) as visitor, client(local) as reference:
            for form in forms:
                mine, theirs = (
                    await visitor.post(PREVIEW, **form),
                    await reference.post(PREVIEW, **form),
                )
                assert (mine.status_code, mine.json()) == (theirs.status_code, theirs.json())
                assert "set-cookie" not in mine.headers
            plain = await visitor.post(PREVIEW, json={"rows": []})
            assert plain.status_code == 422
            assert made[0].counts()["sessions"] == 0

    _run(main())
    assert list(root.iterdir()) == []


def test_the_check_takes_the_upload_limit_on_its_exact_path_only(public):
    app, _, _ = public
    limit = middleware.BodySizeLimit(lambda *_: None)
    cfg = load_config()
    envelope = cfg.api.max_upload_bytes + middleware.MULTIPART_OVERHEAD_BYTES
    assert limit.limit_for(PREVIEW, app) == envelope
    for variant in (PREVIEW + "/", "/api/v2//imports/preview", "/API/v2/imports/preview"):
        assert limit.limit_for(variant, app) == middleware.SMALL_BODY_BYTES, variant
    assert limit.limit_for(PREVIEW, FastAPI()) == middleware.SMALL_BODY_BYTES
    assert middleware.local_upload_paths(app) == {PREVIEW, "/api/v2/imports/files"}


def test_an_oversized_body_is_refused_whether_declared_or_streamed(public):
    cfg = load_config()
    envelope = cfg.api.max_upload_bytes + middleware.MULTIPART_OVERHEAD_BYTES
    headers = {"Content-Type": "multipart/form-data; boundary=x"}

    async def chunks(total: int) -> AsyncIterator[bytes]:
        """A well-formed file part that never ends: only the size limit can stop it."""
        head = (
            b'--x\r\nContent-Disposition: form-data; name="file"; filename="a.csv"\r\n'
            b"Content-Type: text/csv\r\n\r\n"
        )
        yield head
        sent = len(head)
        while sent < total:
            piece = min(65_536, total - sent)
            sent += piece
            yield b"a" * piece

    async def main(visitor):
        declared = await visitor.post(PREVIEW, content=b"x" * (envelope + 1), headers=headers)
        assert declared.status_code == 413
        # No Content-Length: counted as it arrives and cut off past the envelope.
        streamed = visitor.build_request(
            "POST", PREVIEW, content=chunks(envelope + 1), headers=headers
        )
        assert "content-length" not in streamed.headers
        assert streamed.headers["transfer-encoding"] == "chunked"
        answer = await visitor.send(streamed)
        assert answer.status_code == 413
        # A file just over the limit inside the envelope: the route's own refusal.
        over = await visitor.post(PREVIEW, files=_file(b"a" * (cfg.api.max_upload_bytes + 1)))
        assert (over.status_code, over.json()["error"]) == (413, "payload_too_large")
        # A variant of the path gets the small limit, not the upload's.
        small = await visitor.post(
            PREVIEW + "/", content=b"x" * (middleware.SMALL_BODY_BYTES + 1), headers=headers
        )
        assert small.status_code == 413

    _as_visitor(public, main)


def test_the_check_spends_the_batch_budget_v1_scoring_spends(public, monkeypatch):
    app, _, _ = public
    monkeypatch.setattr(middleware, "RATE_LIMITS", {"batch": RateLimit(burst=1, per_seconds=3600)})

    async def main():
        async with running(app), client(app) as visitor:
            assert (await visitor.post(PREVIEW, files=_file(payload([row()])))).status_code == 200
            again = await visitor.post(PREVIEW, files=_file(payload([row()])))
            assert again.status_code == 429 and "Retry-After" in again.headers
            # One budget per client: V1's batch scoring is refused now too, before routing.
            v1 = await visitor.post("/api/batch/score", files=_file(payload([row()])))
            assert v1.status_code == 429

    _run(main())


def test_the_check_shares_the_batch_slots_and_never_holds_more(public, monkeypatch):
    """Two checks hold both slots; a third check, and V1's scoring, are turned away at once,
    and every slot is back once they are done. Events, not sleeps."""
    entered = threading.Semaphore(0)
    release = threading.Event()
    build = data_hub_api.build_preview

    def blocked(*args, **kwargs):
        entered.release()
        assert release.wait(timeout=30)
        return build(*args, **kwargs)

    monkeypatch.setattr(data_hub_api, "build_preview", blocked)
    assert state.BATCH_SLOTS == 2

    async def main(visitor):
        held = [
            asyncio.create_task(visitor.post(PREVIEW, files=_file(payload([row()]))))
            for _ in range(state.BATCH_SLOTS)
        ]
        try:
            for _ in held:
                assert await asyncio.to_thread(entered.acquire, True, 30)
            third = await visitor.post(PREVIEW, files=_file(payload([row()])))
            assert (third.status_code, third.json()["error"]) == (429, "batch_busy")
            with pytest.raises(state.BatchBusyError), state.batch_slot():
                pass  # V1's scoring takes its slot from the same two
        finally:
            release.set()
        answers = await asyncio.gather(*held)
        assert [a.status_code for a in answers] == [200] * state.BATCH_SLOTS

    _as_visitor(public, main)
    free = 0
    while state._batch_slots.acquire(blocking=False):
        free += 1
    for _ in range(free):
        state._batch_slots.release()
    assert free == state.BATCH_SLOTS


def test_the_check_writes_nothing_and_makes_no_workspace(public, local_db, no_lease):
    app, made, root = public
    rows = [
        row(account_external_id=f"SYN-{i:06d}", segment="S" * 64, industry="I" * 60)
        for i in range(9_000)
    ]
    body = payload(rows)
    assert len(body) > 1_048_576  # past Starlette's own 1 MB spool

    async def main():
        async with running(app), client(app) as visitor:
            with _Opened() as events:
                accepted = await visitor.post(PREVIEW, files=_file(body))
                refused = await visitor.post(PREVIEW, files=_file(b"\xff\xfe" * 600_000))
            assert accepted.status_code == 200
            assert accepted.json()["summary"]["accepted"] == 9_000
            assert refused.status_code == 422
            assert _writes(events) == []
            assert made[0].counts()["sessions"] == 0

    _run(main())
    assert list(root.iterdir()) == []
    assert not local_db.exists()


def test_the_seven_files_are_checked_without_a_session_and_written_nowhere(
    public, local_db, no_lease
):
    app, made, root = public
    rows = whole()
    rows["usage_weekly"] = rows["usage_weekly"] * 10
    files = {name: (f"{name}.csv", body(of), "text/csv") for name, of in rows.items()}
    assert sum(len(content) for _, content, _ in files.values()) > 1_048_576  # past the spool

    async def main():
        async with running(app), client(app) as visitor:
            with _Opened() as events:
                accepted = await visitor.post(FILES_PATH, files=files)
                refused = await visitor.post(FILES_PATH, files={"accounts": files["accounts"]})
            assert accepted.status_code == 200 and accepted.json()["committed"] is False
            assert accepted.json()["result"]["linked_files"] == 7
            assert refused.status_code == 422
            assert "set-cookie" not in accepted.headers
            assert _writes(events) == []
            assert made[0].counts()["sessions"] == 0

    _run(main())
    assert list(root.iterdir()) == []
    assert not local_db.exists()


def test_the_largest_file_caddy_admits_is_checked_in_memory_and_kept_nowhere(
    public, local_db, no_lease
):
    """deploy/Caddyfile lets up to 6 MB through on this path; the app reads a file of its
    whole 5 MiB limit, answers, and writes nothing - no workspace, no database, no file."""
    app, made, root = public
    limit = load_config().api.max_upload_bytes
    header = payload([row()]).split(b"\n", 1)[0] + b"\n"
    body = header + b"x" * (limit - len(header))
    assert len(body) == limit

    async def main():
        async with running(app), client(app) as visitor:
            with _Opened() as events:
                answer = await visitor.post(PREVIEW, files=_file(body))
            assert answer.status_code in (200, 422), answer.text[:200]
            assert "set-cookie" not in answer.headers
            assert _writes(events) == []
            assert made[0].counts()["sessions"] == 0

    _run(main())
    assert list(root.iterdir()) == []
    assert not local_db.exists()


def test_the_check_closes_its_form_however_it_ends(public, monkeypatch):
    closed: list[int] = []
    close = FormData.close

    async def counted(self):
        closed.append(1)
        await close(self)

    monkeypatch.setattr(FormData, "close", counted)

    async def main(visitor):
        assert (await visitor.post(PREVIEW, files=_file(payload([row()])))).status_code == 200
        unexpected = await visitor.post(PREVIEW, files=_file(payload([row()])), data={"other": "1"})
        assert unexpected.status_code == 422
        too_big = await visitor.post(
            PREVIEW, files=_file(b"a" * (load_config().api.max_upload_bytes + 1))
        )
        assert too_big.status_code == 413

    _as_visitor(public, main)
    assert len(closed) == 3


def test_what_a_check_was_sent_reaches_no_read_no_log_and_no_module(public, caplog):
    caplog.set_level(logging.DEBUG)
    modules = (data_hub_api, workbench_api, public_api, workbench)
    before = {m.__name__: set(vars(m)) for m in modules}
    rows = [
        row(account_external_id=f"{SECRET}-1", account_name=SECRET, mrr="12.00"),
        row(account_external_id="SYN-2", status=SECRET, phone=SECRET, notes=SECRET),
    ]

    async def main(visitor):
        summary = (await visitor.get(SUMMARY)).json()
        answer = await visitor.post(
            PREVIEW,
            files=_file(payload(rows)),
            data={"status_mapping": f'{{"{SECRET}":"active"}}'},
        )
        assert answer.status_code == 200
        assert answer.json()["summary"]["accepted"] >= 1
        # Nothing it was sent is in the book any read serves.
        assert (await visitor.get(SUMMARY)).json() == summary
        found = await visitor.get(ACCOUNTS, params={"q": SECRET})
        assert (found.status_code, found.json()["total"]) == (200, 0)
        assert (await visitor.get(f"{ACCOUNTS}/{SECRET}-1")).status_code == 404

    _as_visitor(public, main)
    # Every record but the test client's own (httpx logs the URLs this test asked for).
    server = [
        r.getMessage() for r in caplog.records if not r.name.startswith(("httpx", "httpcore"))
    ]
    assert server and not [m for m in server if SECRET in m]
    assert {m.__name__: set(vars(m)) for m in modules} == before


# --- the gate ----------------------------------------------------------------------------------


def test_a_stateless_route_mounted_by_hand_is_404_while_the_gate_is_shut(monkeypatch, roomy):
    app = FastAPI()
    for exc, handler in api_main.app.exception_handlers.items():
        app.add_exception_handler(exc, handler)
    app.include_router(public_api.workbench_router, prefix=public_api.PREFIX)
    app.include_router(public_api.data_hub_router, prefix=public_api.PREFIX)
    monkeypatch.setattr(public_gate, "load_config", load_config)  # local: shut

    async def main():
        async with client(app) as visitor:
            for method, path in (
                ("GET", SUMMARY),
                ("GET", ACCOUNTS),
                ("GET", f"{ACCOUNTS}/{ACCOUNT}"),
                ("POST", PREVIEW),
            ):
                kwargs = {"files": _file(payload([row()]))} if method == "POST" else {}
                assert (await visitor.request(method, path, **kwargs)).status_code == 404

    _run(main())


def test_the_local_routers_never_serve_a_public_demo(monkeypatch, roomy):
    """The local preview's routers keep their own check: mounted by hand in a public demo
    (the gate open), they still answer 404 - the public routes are separate routers."""
    from tests.public_v2 import public_config

    cfg = public_config()
    monkeypatch.setattr(data_hub_api, "load_config", lambda: cfg)
    app = local_app()

    async def main():
        async with client(app) as visitor:
            assert (await visitor.get(SUMMARY)).status_code == 404
            assert (await visitor.get(f"{ACCOUNTS}/{ACCOUNT}")).status_code == 404
            posted = await visitor.post(PREVIEW, files=_file(payload([row()])))
            assert posted.status_code == 404

    _run(main())
