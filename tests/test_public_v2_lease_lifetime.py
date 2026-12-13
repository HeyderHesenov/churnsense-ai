"""A public lease lasts as long as its route's thread works on the workspace, not its request.

The workflow routes are plain ``def`` functions that FastAPI runs in a worker thread
(``run_in_threadpool``). A native ``Task.cancel`` of the request - what uvicorn does to every
request left when its graceful shutdown times out - unwinds the request at once, while the
thread goes on with the workspace's database: nothing stops a running thread. These tests
hold that thread at a point of their choosing with threading events (never a sleep), cancel
or stop around it, and check that the session stays held - its reference, its lock, its
database slot, its folder - until the thread is done, and that all of it is given back
exactly once afterwards. Every request goes through the real application: the gate, the
lease dependency, FastAPI's threadpool and the route.
"""

from __future__ import annotations

import asyncio
import contextlib
import dataclasses
import logging
import threading

import anyio
import anyio.to_thread
import pytest
from fastapi import Request

from churnsense.config import RateLimit
from churnsense.workspace import public_sessions, workflow_api
from churnsense.workspace.public_sessions import COOKIE, LeaseEnded, Limits, PublicError, Sessions
from churnsense.workspace.public_storage import WorkspaceRoot
from tests.public_v2 import build_app, client, factory_for, open_gate, running, tmpfs_root

WORKFLOW = "/api/v2/workflow"
ROOMY = RateLimit(burst=1000, per_seconds=1.0)
#: One database slot, so a second operation anywhere would show; waits long enough that only
#: the test decides when they end.
LIMITS = Limits(creations=ROOMY, writes=ROOMY, db_slots=1, lock_wait_seconds=30)
#: How long a hung test may take before it fails: a bound, never a timing assumption.
BOUND = 30.0


class Worker:
    """The route's work: ``WorkflowService.status``, held in its thread until ``go``.

    Counts every call that entered, how many run at once and the most that ever did. With
    ``fail`` set, the call raises it once let go, as a route failing mid-work would.
    """

    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.reached = threading.Event()
        self.go = threading.Event()
        self.left = threading.Event()
        self.fail: BaseException | None = None
        self._count = threading.Lock()
        self.entries = 0
        self.active = 0
        self.most = 0
        original = public_sessions.WorkflowService.status
        worker = self

        def status(service):
            with worker._count:
                worker.entries += 1
                worker.active += 1
                worker.most = max(worker.most, worker.active)
            try:
                worker.reached.set()
                assert worker.go.wait(BOUND), "the test never let the worker go"
                if worker.fail is not None:
                    raise worker.fail
                return original(service)
            finally:
                with worker._count:
                    worker.active -= 1
                worker.left.set()

        monkeypatch.setattr(public_sessions.WorkflowService, "status", status)

    async def wait_reached(self) -> None:
        assert await asyncio.to_thread(self.reached.wait, BOUND), "the worker never started"


class Watched(asyncio.Event):
    """The event ``stop`` waits on for held leases, counting each time it does wait."""

    def __init__(self) -> None:
        super().__init__()
        self.waits = 0

    async def wait(self) -> bool:
        self.waits += 1
        return await super().wait()


def _watch_ending(monkeypatch: pytest.MonkeyPatch) -> list[object]:
    """Every lease that has begun to end (``_Held.end``), in order."""
    ending: list[object] = []
    end = public_sessions._Held.end

    async def watched(self) -> None:
        ending.append(self)
        await end(self)

    monkeypatch.setattr(public_sessions._Held, "end", watched)
    return ending


def _watch_removals(monkeypatch: pytest.MonkeyPatch, root: WorkspaceRoot, worker: Worker):
    """Every folder removal: its name, and whether the worker had left the workspace by then."""
    removals: list[tuple[str, bool]] = []
    remove = root.remove

    def watched(name: str) -> bool:
        removals.append((name, worker.left.is_set()))
        return remove(name)

    monkeypatch.setattr(root, "remove", watched)
    return removals


async def _until(condition, seconds: float = BOUND) -> None:
    """Wait until ``condition()`` holds: a bound for a hung test, never a timing assumption."""
    deadline = asyncio.get_running_loop().time() + seconds
    while not condition():
        assert asyncio.get_running_loop().time() < deadline, "the state was never reached"
        await asyncio.sleep(0.001)


async def _turns(count: int = 50) -> None:
    """Let the loop run everything ready, many times over: what was going to happen, has."""
    for _ in range(count):
        await asyncio.sleep(0)


def _app(tmp_path, monkeypatch, limits: Limits = LIMITS):
    cfg = open_gate(monkeypatch)
    root = tmpfs_root(tmp_path)
    factory, made = factory_for(root, limits)
    return build_app(cfg, factory), made, root


def _only(sessions: Sessions) -> public_sessions.Session:
    (session,) = sessions._sessions.values()
    return session


def _held(sessions: Sessions, session: public_sessions.Session) -> tuple[int, bool, int]:
    """(references, workspace lock taken, database slots free)."""
    assert sessions._slots is not None
    return session.refs, session.lock.locked(), sessions._slots._value


def _at_rest(sessions: Sessions, session: public_sessions.Session) -> None:
    """Nothing held, nothing waiting, every slot free: given back exactly once, no more."""
    assert _held(sessions, session) == (0, False, sessions.limits.db_slots)
    assert session.waiters == 0
    assert sessions.counts()["slot_waiters"] == 0


def _folders(root: WorkspaceRoot) -> list[str]:
    return sorted(p.name for p in root.path.iterdir())


async def _session(visitor) -> str:
    response = await visitor.post("/api/v2/session")
    assert response.status_code == 201
    token = visitor.cookies.get(COOKIE)
    assert token
    return token


def _status(visitor) -> asyncio.Task:
    return asyncio.create_task(visitor.get(f"{WORKFLOW}/status"))


def _run(coro) -> None:
    asyncio.run(asyncio.wait_for(coro, 3 * BOUND))


# --- A: native cancellation while the worker runs -----------------------------------------------


def test_native_cancellation_keeps_the_lease_until_the_thread_is_done(tmp_path, monkeypatch):
    async def main():
        worker = Worker(monkeypatch)
        ending = _watch_ending(monkeypatch)
        app, made, root = _app(tmp_path, monkeypatch)
        async with running(app), client(app) as visitor:
            token = await _session(visitor)
            sessions = made[0]
            session = _only(sessions)
            request = _status(visitor)
            await worker.wait_reached()
            assert _held(sessions, session) == (1, True, 0)

            request.cancel()
            # The cancellation reached the lease: it is ending, and waits for the thread.
            await _until(lambda: ending or request.done())
            await _turns()
            assert ending and not request.done()
            assert worker.active == 1 and not worker.left.is_set()
            assert _held(sessions, session) == (1, True, 0)

            # Revoked meanwhile: still held, so neither retired nor removed.
            await sessions.revoke(token)
            assert sessions._sessions.get(session.digest) is session
            assert sessions.counts()["pending"] == 0
            assert _folders(root) == [session.workspace]

            worker.go.set()
            with pytest.raises(asyncio.CancelledError):
                await request  # the cancellation is still the request's outcome
            assert worker.entries == 1 and worker.left.is_set()
            _at_rest(sessions, session)
            # Retired once the thread was done; its folder goes with the next sweep.
            assert session.digest not in sessions._sessions
            assert await sessions.sweep() == 1
            assert _folders(root) == []

    _run(main())


def test_a_cancellation_that_arrives_while_the_lease_waits_for_the_thread_is_raised_after_it(
    tmp_path, monkeypatch
):
    async def main():
        worker = Worker(monkeypatch)
        ending = _watch_ending(monkeypatch)
        app, made, _root = _app(tmp_path, monkeypatch)
        async with running(app), client(app) as visitor:
            await _session(visitor)
            sessions = made[0]
            session = _only(sessions)
            request = _status(visitor)
            await worker.wait_reached()
            request.cancel()
            await _until(lambda: ending or request.done())
            for _ in range(3):  # uvicorn cancels once; a caller might again: none ends it early
                request.cancel()
                await _turns()
                assert not request.done()
                assert _held(sessions, session) == (1, True, 0)
            worker.go.set()
            with pytest.raises(asyncio.CancelledError):
                await request
            _at_rest(sessions, session)

    _run(main())


# --- B: shutdown while the worker is still active -----------------------------------------------


@pytest.mark.parametrize("cancelled", [False, True], ids=["request-running", "request-cancelled"])
def test_shutdown_waits_for_the_thread_before_it_removes_the_workspace(
    tmp_path, monkeypatch, cancelled
):
    async def main():
        worker = Worker(monkeypatch)
        ending = _watch_ending(monkeypatch)
        app, made, root = _app(tmp_path, monkeypatch)
        removals = _watch_removals(monkeypatch, root, worker)
        lifespan = contextlib.AsyncExitStack()
        await lifespan.enter_async_context(running(app))
        async with client(app) as visitor:
            await _session(visitor)
            sessions = made[0]
            session = _only(sessions)
            released = sessions._released = Watched()
            request = _status(visitor)
            await worker.wait_reached()
            if cancelled:  # as uvicorn does when its graceful shutdown times out
                request.cancel()
                await _until(lambda: ending or request.done())

            # The application stops, as uvicorn's lifespan shutdown does: the registry's stop.
            stopping = asyncio.create_task(lifespan.aclose())
            await _until(lambda: released.waits or stopping.done())
            await _turns()
            assert not stopping.done()
            assert removals == []
            assert _folders(root) == [session.workspace]
            assert worker.active == 1
            assert _held(sessions, session) == (1, True, 0)

            worker.go.set()
            await asyncio.wait_for(stopping, BOUND)
            if cancelled:
                with pytest.raises(asyncio.CancelledError):
                    await request
            else:
                assert (await request).status_code == 200
            # Removed once, and only after the thread had left it.
            assert removals == [(session.workspace, True)]
            assert _folders(root) == []
            _at_rest(sessions, session)
            assert sessions.counts() == {
                "sessions": 0,
                "making": 0,
                "pending": 0,
                "reserved": 0,
                "slot_waiters": 0,
            }

    _run(main())


def test_shutdown_waits_for_every_held_lease_not_only_the_first_to_end(tmp_path, monkeypatch):
    """Two workspaces at work when the application stops: one thread ends, the other is still
    running - nothing is removed until it is done too."""
    limits = dataclasses.replace(LIMITS, db_slots=2)

    async def main():
        # Each call waits on its own event, so the test lets them go one at a time.
        entered: list[threading.Event] = [threading.Event(), threading.Event()]
        goes: list[threading.Event] = [threading.Event(), threading.Event()]
        left: list[threading.Event] = [threading.Event(), threading.Event()]
        order = threading.Lock()
        calls: list[int] = []
        original = public_sessions.WorkflowService.status

        def status(service):
            with order:
                mine = len(calls)
                calls.append(mine)
            entered[mine].set()
            try:
                assert goes[mine].wait(BOUND)
                return original(service)
            finally:
                left[mine].set()

        monkeypatch.setattr(public_sessions.WorkflowService, "status", status)
        app, made, root = _app(tmp_path, monkeypatch, limits)
        removals: list[tuple[str, bool, bool]] = []
        remove = root.remove

        def watched(name: str) -> bool:
            removals.append((name, left[0].is_set(), left[1].is_set()))
            return remove(name)

        monkeypatch.setattr(root, "remove", watched)
        lifespan = contextlib.AsyncExitStack()
        await lifespan.enter_async_context(running(app))
        async with client(app) as one, client(app, "127.0.0.2") as two:
            await _session(one)
            await _session(two)
            sessions = made[0]
            released = sessions._released = Watched()
            requests = [_status(one)]
            assert await asyncio.to_thread(entered[0].wait, BOUND)
            requests.append(_status(two))
            assert await asyncio.to_thread(entered[1].wait, BOUND)

            stopping = asyncio.create_task(lifespan.aclose())
            await _until(lambda: released.waits or stopping.done())
            goes[0].set()  # the first thread ends; the second still works
            assert (await requests[0]).status_code == 200
            await _until(lambda: released.waits >= 2 or stopping.done())
            await _turns()
            assert not stopping.done()
            assert removals == []
            assert len(_folders(root)) == 2

            goes[1].set()
            assert (await requests[1]).status_code == 200
            await asyncio.wait_for(stopping, BOUND)
            assert len(removals) == 2
            assert all(first and second for _, first, second in removals)
            assert _folders(root) == []

    _run(main())


def test_shutdown_waits_a_bounded_time_and_never_removes_a_workspace_still_in_use(
    tmp_path, monkeypatch, caplog
):
    """A thread that outlasts ``drain_seconds``: the stop ends without it, leaves its workspace
    in place, and the next start's reconciliation removes it once nothing uses it."""
    limits = dataclasses.replace(LIMITS, drain_seconds=0.05)

    async def main():
        worker = Worker(monkeypatch)
        app, made, root = _app(tmp_path, monkeypatch, limits)
        removals = _watch_removals(monkeypatch, root, worker)
        lifespan = contextlib.AsyncExitStack()
        await lifespan.enter_async_context(running(app))
        async with client(app) as visitor, client(app, "127.0.0.2") as idle:
            await _session(visitor)
            await _session(idle)
            sessions = made[0]
            busy = sessions._find(visitor.cookies.get(COOKIE))
            request = _status(visitor)
            await worker.wait_reached()
            # The worker is held until the test lets it go: the stop cannot outwait it.
            await asyncio.wait_for(lifespan.aclose(), BOUND)
            assert worker.active == 1
            assert _held(sessions, busy) == (1, True, 0)
            # The idle workspace went; the one in use did not.
            assert len(removals) == 1 and removals[0][0] != busy.workspace
            assert _folders(root) == [busy.workspace]
            assert "1 public workspace(s) still in use at shutdown were left in place" in (
                caplog.text
            )

            worker.go.set()
            assert (await request).status_code == 200
            _at_rest(sessions, busy)
            assert _folders(root) == [busy.workspace]

        # The next start finds it, no longer in use, and removes it.
        restarted = Sessions(root, limits)
        await restarted.start()
        await restarted.stop()
        assert _folders(root) == []

    with caplog.at_level(logging.WARNING):
        _run(main())


def test_no_lease_starts_once_shutdown_has_begun(tmp_path, monkeypatch):
    """Neither a new lease nor one that was waiting its turn: shutdown is bounded by the work
    already running, never by requests that keep arriving."""

    async def main():
        worker = Worker(monkeypatch)
        app, made, root = _app(tmp_path, monkeypatch)
        lifespan = contextlib.AsyncExitStack()
        await lifespan.enter_async_context(running(app))
        async with client(app) as visitor, client(app, "127.0.0.2") as other:
            await _session(visitor)
            other_token = await _session(other)
            sessions = made[0]
            first = sessions._find(visitor.cookies.get(COOKIE))
            released = sessions._released = Watched()
            request = _status(visitor)
            await worker.wait_reached()
            queued = _status(visitor)  # the same workspace: waits for its lock
            await _until(lambda: first.waiters == 1 or queued.done())
            assert not queued.done()

            stopping = asyncio.create_task(lifespan.aclose())
            await _until(lambda: released.waits or stopping.done())
            assert not stopping.done()
            # A new lease, while shutdown waits: refused, without touching the workspace.
            with pytest.raises(PublicError) as refused:
                async with sessions.lease(other_token, write=False):
                    pytest.fail("a lease began during shutdown")
            assert (refused.value.status_code, refused.value.error) == (503, "storage_unavailable")

            worker.go.set()
            assert (await request).status_code == 200
            # The queued request got the lock after shutdown began: refused, never run.
            answer = await queued
            assert (answer.status_code, answer.json()["error"]) == (503, "storage_unavailable")
            assert worker.entries == 1
            await asyncio.wait_for(stopping, BOUND)
            assert _folders(root) == []

    _run(main())


# --- C: the worker raises -----------------------------------------------------------------------


@pytest.mark.parametrize("cancelled", [False, True], ids=["request-running", "request-cancelled"])
def test_a_worker_that_raises_gives_the_lease_back_once(tmp_path, monkeypatch, cancelled):
    async def main():
        worker = Worker(monkeypatch)
        worker.fail = RuntimeError("the route failed mid-work")
        ending = _watch_ending(monkeypatch)
        app, made, root = _app(tmp_path, monkeypatch)
        async with running(app), client(app) as visitor:
            token = await _session(visitor)
            sessions = made[0]
            session = _only(sessions)
            request = _status(visitor)
            await worker.wait_reached()
            if cancelled:
                request.cancel()
                await _until(lambda: ending or request.done())
                await _turns()
                assert _held(sessions, session) == (1, True, 0)
            worker.go.set()
            if cancelled:
                with pytest.raises(asyncio.CancelledError):
                    await request
            else:
                with pytest.raises(RuntimeError, match="the route failed mid-work"):
                    await request  # the test client raises what the application did not handle
            assert worker.left.is_set() and worker.active == 0
            _at_rest(sessions, session)

            # Nothing stale is left behind: the next request works, and cleanup is not held up.
            worker.fail = None
            assert (await visitor.get(f"{WORKFLOW}/status")).status_code == 200
            _at_rest(sessions, session)
            await sessions.revoke(token)
            assert _folders(root) == []
            assert sessions.counts()["sessions"] == sessions.counts()["pending"] == 0

    _run(main())


# --- D: the worker never starts, or starts without touching the workspace -----------------------


def test_a_route_cancelled_before_its_thread_starts_holds_nothing(tmp_path, monkeypatch):
    """The lease is held while its route waits for a thread of the pool; cancelled there, the
    route never runs, and the lease is given back at once, with no thread to wait for."""

    async def main():
        worker = Worker(monkeypatch)
        worker.go.set()
        app, made, root = _app(tmp_path, monkeypatch)
        limiter = anyio.to_thread.current_default_thread_limiter()
        tokens = limiter.total_tokens
        hold = threading.Event()
        async with running(app), client(app) as visitor:
            await _session(visitor)
            sessions = made[0]
            session = _only(sessions)
            token = visitor.cookies.get(COOKIE)
            # Another lease holds the workspace (on the loop, no thread), so the request's
            # lease waits for its lock.
            holding, let_go = asyncio.Event(), asyncio.Event()

            async def hold_the_workspace() -> None:
                async with sessions.lease(token, write=False):
                    holding.set()
                    await let_go.wait()

            holder = asyncio.create_task(hold_the_workspace())
            await asyncio.wait_for(holding.wait(), BOUND)
            request = _status(visitor)
            await _until(lambda: session.waiters == 1 or request.done())
            try:
                # Only one thread from now on, and the blocker has it: once the request has its
                # lease, its route finds no thread to run in.
                limiter.total_tokens = 1
                blocker = asyncio.create_task(anyio.to_thread.run_sync(hold.wait, BOUND))
                await _until(lambda: limiter.statistics().borrowed_tokens == 1)
                let_go.set()
                await asyncio.wait_for(holder, BOUND)
                await _until(lambda: limiter.statistics().tasks_waiting == 1 or request.done())
                assert not request.done()
                assert _held(sessions, session) == (1, True, 0)  # the request's lease, held

                request.cancel()
                with pytest.raises(asyncio.CancelledError):
                    await asyncio.wait_for(request, BOUND)
                _at_rest(sessions, session)  # at once: no thread to wait for
            finally:
                hold.set()
                limiter.total_tokens = tokens
            assert await blocker
            await anyio.to_thread.run_sync(lambda: None)  # anything queued has had its thread
            assert worker.entries == 0  # the route never ran
            assert (await visitor.get(f"{WORKFLOW}/status")).status_code == 200
            _at_rest(sessions, session)
            assert _folders(root) == [session.workspace]

    _run(main())


def test_a_thread_that_has_not_touched_the_workspace_does_not_hold_it_and_never_will(
    tmp_path, monkeypatch
):
    """Cancelled while its thread is resolving the route's service (started, but no call into
    the workspace yet): the lease ends at once, and that thread cannot reach the workspace."""

    async def main():
        worker = Worker(monkeypatch)
        worker.go.set()
        app, made, _root = _app(tmp_path, monkeypatch)
        entered, go, done = threading.Event(), threading.Event(), threading.Event()
        bound: list[object] = []

        def gated(request: Request):
            try:
                entered.set()
                assert go.wait(BOUND)
                service = workflow_api.bound_service(request)
                bound.append(service)
                return service
            finally:
                done.set()

        app.dependency_overrides[workflow_api.bound_service] = gated
        async with running(app), client(app) as visitor:
            await _session(visitor)
            sessions = made[0]
            session = _only(sessions)
            request = _status(visitor)
            assert await asyncio.to_thread(entered.wait, BOUND)
            assert _held(sessions, session) == (1, True, 0)
            request.cancel()
            with pytest.raises(asyncio.CancelledError):
                await asyncio.wait_for(request, BOUND)
            _at_rest(sessions, session)  # no call was running: nothing to wait for
            go.set()
            assert await asyncio.to_thread(done.wait, BOUND)
            # The thread got the lease's service, over now: a call through it is refused.
            (service,) = bound
            with pytest.raises(LeaseEnded):
                service.status()
            assert worker.entries == 0

    _run(main())


# --- E: one operation per workspace, at most db_slots at once, under cancellation ---------------


def test_cancellation_lets_no_second_operation_in_beside_a_running_thread(tmp_path, monkeypatch):
    async def main():
        worker = Worker(monkeypatch)
        ending = _watch_ending(monkeypatch)
        app, made, _root = _app(tmp_path, monkeypatch)
        async with (
            running(app),
            client(app) as visitor,
            client(app, "127.0.0.2") as other,
        ):
            await _session(visitor)
            await _session(other)
            sessions = made[0]
            mine = sessions._find(visitor.cookies.get(COOKIE))
            theirs = sessions._find(other.cookies.get(COOKIE))
            first = _status(visitor)
            await worker.wait_reached()
            first.cancel()
            await _until(lambda: ending or first.done())

            same = _status(visitor)  # the same workspace
            elsewhere = _status(other)  # another workspace, but the only slot is taken
            await _until(lambda: mine.waiters == 1 or worker.entries > 1)
            await _until(lambda: sessions.counts()["slot_waiters"] == 1 or worker.entries > 1)
            await _turns()
            assert worker.entries == 1 and worker.most == 1
            assert not same.done() and not elsewhere.done()
            assert (theirs.refs, theirs.lock.locked()) == (1, True)  # waiting for the slot

            worker.go.set()
            with pytest.raises(asyncio.CancelledError):
                await first
            assert (await same).status_code == 200
            assert (await elsewhere).status_code == 200
            assert worker.entries == 3
            assert worker.most == 1  # never two at once: not one workspace, not one slot
            _at_rest(sessions, mine)
            _at_rest(sessions, theirs)

    _run(main())


def test_many_cancelled_requests_never_exceed_the_slots_nor_leak_one(tmp_path, monkeypatch):
    limits = dataclasses.replace(LIMITS, db_slots=2, max_db_waiters=64)

    async def main():
        worker = Worker(monkeypatch)
        app, made, _root = _app(tmp_path, monkeypatch, limits)
        visitors = [client(app, f"127.0.0.{i}") for i in range(1, 5)]
        async with running(app), contextlib.AsyncExitStack() as stack:
            for visitor in visitors:
                await stack.enter_async_context(visitor)
                await _session(visitor)
            sessions = made[0]
            requests = [_status(visitor) for visitor in visitors]
            # Two run, two wait for a slot; then every one of them is cancelled.
            await _until(lambda: worker.entries == 2 and sessions.counts()["slot_waiters"] == 2)
            for request in requests:
                request.cancel()
            await _turns()
            assert worker.entries == 2 and worker.active == 2
            assert sessions._slots is not None and sessions._slots._value == 0
            worker.go.set()
            for request in requests:
                with pytest.raises(asyncio.CancelledError):
                    await request
            assert worker.most == 2 and worker.entries == 2  # the waiters never ran
            for session in sessions._sessions.values():
                _at_rest(sessions, session)

    _run(main())


# --- the leased service itself ------------------------------------------------------------------


def test_a_leased_service_offers_only_its_methods(tmp_path):
    async def main():
        async with _registry(tmpfs_root(tmp_path)) as sessions:
            token = (await sessions.open(None, "203.0.113.1")).token
            async with sessions.lease(token, write=False) as service:
                assert callable(service.status)
                # Not the store, not a private method, nothing the service does not have.
                for name in ("store", "_today", "not_a_method"):
                    with pytest.raises(AttributeError):
                        getattr(service, name)
                # A wrapped method gives no way round the count.
                assert not hasattr(service.status, "__wrapped__")

    _run(main())


def test_a_call_after_the_lease_is_over_is_refused_and_never_runs(tmp_path, monkeypatch):
    async def main():
        worker = Worker(monkeypatch)
        worker.go.set()
        async with _registry(tmpfs_root(tmp_path)) as sessions:
            token = (await sessions.open(None, "203.0.113.1")).token
            async with sessions.lease(token, write=False) as service:
                await asyncio.to_thread(service.status)
            with pytest.raises(LeaseEnded):
                await asyncio.to_thread(service.status)
            assert worker.entries == 1

    _run(main())


def test_ending_waits_for_a_running_call_and_raises_a_cancellation_only_after_it():
    """``_Held.end`` on its own: a call in another thread, the ending task cancelled meanwhile."""

    async def main():
        entered, go = threading.Event(), threading.Event()

        class Service:
            def work(self) -> str:
                entered.set()
                assert go.wait(BOUND)
                return "done"

        held = public_sessions._Held(Service(), asyncio.get_running_loop())  # type: ignore[arg-type]
        call = asyncio.create_task(asyncio.to_thread(held.work))
        assert await asyncio.to_thread(entered.wait, BOUND)
        ending = asyncio.create_task(held.end())
        await _turns()
        assert held.running() == 1 and not ending.done()
        ending.cancel()
        await _turns()
        assert not ending.done()  # cancelled, still waiting for the call
        ending.cancel()
        await _turns()
        assert not ending.done()
        go.set()
        assert await call == "done"
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(ending, BOUND)
        assert held.running() == 0

        # Ending with nothing running returns at once, and is not cancelled by itself.
        idle = public_sessions._Held(Service(), asyncio.get_running_loop())  # type: ignore[arg-type]
        await asyncio.wait_for(idle.end(), BOUND)

    _run(main())


@contextlib.asynccontextmanager
async def _registry(root: WorkspaceRoot, limits: Limits = LIMITS):
    sessions = Sessions(root, limits)
    await sessions.start()
    try:
        yield sessions
    finally:
        await sessions.stop()
