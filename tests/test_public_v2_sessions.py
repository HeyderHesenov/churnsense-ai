"""The public session registry: expiry, capacity, budgets, leases and reclaiming.

Time is a clock the test moves (``tests.public_v2.Clock``): nothing waits half an hour.
Concurrency is held open with ``asyncio.Event`` - a lease is released only when the
test says so - and the only real waits are the short lock deadlines being tested.
"""

from __future__ import annotations

import asyncio
import contextlib
import dataclasses
import datetime
import gc
import logging
import threading
import time
from pathlib import Path

import pytest

from churnsense.config import RateLimit
from churnsense.workspace import public_sessions, public_storage
from churnsense.workspace.public_sessions import Limits, PublicError, Sessions
from churnsense.workspace.public_storage import DATABASE, WorkspaceRoot
from churnsense.workspace.workflow_schemas import AdvanceClockRequest
from tests.public_v2 import Clock, base_mounts, made, make_root, mount_line, tmpfs_root

ROOMY = RateLimit(burst=1000, per_seconds=1.0)
#: Generous budgets, so a test meets only the limit it is about.
LIMITS = Limits(
    max_sessions=6,
    max_sessions_per_client=6,
    creations=ROOMY,
    writes=ROOMY,
    lock_wait_seconds=0.2,
)


def _limits(**changes) -> Limits:
    return dataclasses.replace(LIMITS, **changes)


def _run(coro):
    return asyncio.run(coro)


@contextlib.asynccontextmanager
async def _registry(root: WorkspaceRoot, limits: Limits = LIMITS, clock: Clock | None = None):
    sessions = Sessions(root, limits, clock or Clock())
    await sessions.start()
    try:
        yield sessions
    finally:
        await sessions.stop()


async def _new(sessions: Sessions, client: str = "203.0.113.1") -> str:
    opened = await sessions.open(None, client)
    assert opened.token is not None
    return opened.token


def _error(caught: pytest.ExceptionInfo[PublicError]) -> tuple[int, str]:
    return caught.value.status_code, caught.value.error


def _folders(root: WorkspaceRoot) -> list[str]:
    return sorted(p.name for p in root.path.iterdir())


class Holder:
    """A lease held open until ``release`` - the stand-in for a request at work."""

    def __init__(self, sessions: Sessions, token: str, *, write: bool = False) -> None:
        self.entered = asyncio.Event()
        self.done = asyncio.Event()
        self.task = asyncio.create_task(self._hold(sessions, token, write))

    async def _hold(self, sessions: Sessions, token: str, write: bool) -> None:
        async with sessions.lease(token, write=write):
            self.entered.set()
            await self.done.wait()

    async def release(self) -> None:
        self.done.set()
        await self.task


# --- tokens -------------------------------------------------------------------------------------


def test_a_token_is_256_random_bits_and_only_its_digest_is_kept(tmp_path):
    async def main():
        async with _registry(tmpfs_root(tmp_path)) as sessions:
            tokens = {await _new(sessions) for _ in range(5)}
            assert len(tokens) == 5
            for token in tokens:
                assert public_sessions._TOKEN.fullmatch(token)
                assert token not in repr(sessions._sessions)
                assert token.encode() not in sessions._sessions
            assert set(sessions._sessions) == {public_sessions._digest(t) for t in tokens}

    _run(main())


@pytest.mark.parametrize(
    "token",
    [None, "", "x", "A" * 42, "A" * 44, "A" * 42 + "=", "A" * 42 + ".", "../../ws-" + "0" * 32],
)
def test_a_missing_or_malformed_token_never_reaches_a_workspace(tmp_path, token):
    async def main():
        async with _registry(tmpfs_root(tmp_path)) as sessions:
            await _new(sessions)
            with pytest.raises(PublicError) as caught:
                async with sessions.lease(token, write=False):
                    pytest.fail("leased")
            expected = "session_required" if token is None else "session_invalid"
            assert _error(caught) == (401, expected)
            assert sessions.counts()["sessions"] == 1

    _run(main())


def test_an_unknown_or_tampered_token_is_invalid(tmp_path):
    async def main():
        async with _registry(tmpfs_root(tmp_path)) as sessions:
            token = await _new(sessions)
            tampered = ("B" if token[0] != "B" else "C") + token[1:]
            for other in (tampered, "A" * 43):
                with pytest.raises(PublicError) as caught:
                    async with sessions.lease(other, write=False):
                        pytest.fail("leased")
                assert _error(caught) == (401, "session_invalid")

    _run(main())


def test_each_session_has_its_own_folder_database_and_service(tmp_path):
    async def main():
        root = tmpfs_root(tmp_path)
        async with _registry(root) as sessions:
            a, b = await _new(sessions), await _new(sessions)
            async with sessions.lease(a, write=False) as service_a:
                pass
            async with sessions.lease(b, write=False) as service_b:
                pass
            assert service_a is not service_b
            # A lease hands out the service wrapped (each call counted); behind it, its own.
            service_a, service_b = service_a._service, service_b._service
            assert service_a is not service_b
            assert service_a.store is not service_b.store
            assert service_a.store.path != service_b.store.path
            for service in (service_a, service_b):
                assert service.store.path.parent.parent == root.path
                assert service.store.path.name == DATABASE
                assert service.store.profile.max_page_count == LIMITS.max_pages
            assert len(_folders(root)) == 2

    _run(main())


def test_a_registry_shares_nothing_with_another(tmp_path):
    async def main():
        async with (
            _registry(tmpfs_root(tmp_path, "one")) as first,
            _registry(tmpfs_root(tmp_path, "two")) as second,
        ):
            token = await _new(first)
            with pytest.raises(PublicError) as caught:
                async with second.lease(token, write=False):
                    pytest.fail("leased")
            assert _error(caught) == (401, "session_invalid")
            assert second.counts()["sessions"] == 0

    _run(main())


def test_a_restart_forgets_every_session_and_removes_their_folders(tmp_path):
    async def main():
        root = tmpfs_root(tmp_path)
        before = Sessions(root, LIMITS, Clock())
        await before.start()
        token = await _new(before)
        # A crash: the registry is gone without stop(), its folder is left behind.
        before._sweeper.cancel()
        assert len(_folders(root)) == 1
        async with _registry(root) as after:
            with pytest.raises(PublicError) as caught:
                async with after.lease(token, write=False):
                    pytest.fail("leased")
            assert _error(caught) == (401, "session_invalid")
            assert _folders(root) == []  # cleaned at start, before any new workspace
            opened = await after.open(token, "203.0.113.1")
            assert opened.token not in (None, token)

    _run(main())


# --- expiry -------------------------------------------------------------------------------------


def test_idle_expiry_is_at_the_boundary_and_refused_before_any_sweep(tmp_path):
    async def main():
        clock = Clock()
        root = tmpfs_root(tmp_path)
        async with _registry(root, _limits(sweep_seconds=10_000), clock) as sessions:
            token = await _new(sessions)
            clock.advance(LIMITS.idle_seconds - 0.001)
            async with sessions.lease(token, write=False):
                pass  # renews: idle counts again from here
            clock.advance(LIMITS.idle_seconds)
            with pytest.raises(PublicError) as caught:
                async with sessions.lease(token, write=False):
                    pytest.fail("leased")
            assert _error(caught) == (401, "session_expired")
            # Refused with no sweep: the folder is still there until one runs.
            assert len(_folders(root)) == 1
            assert await sessions.sweep() == 1
            assert _folders(root) == []

    _run(main())


def test_activity_never_extends_the_absolute_lifetime(tmp_path):
    async def main():
        clock = Clock()
        async with _registry(tmpfs_root(tmp_path), clock=clock) as sessions:
            token = await _new(sessions)
            step = LIMITS.idle_seconds / 2
            while clock.now + step < 1_000 + LIMITS.absolute_seconds:
                clock.advance(step)
                async with sessions.lease(token, write=False):
                    pass
            clock.now = 1_000 + LIMITS.absolute_seconds
            with pytest.raises(PublicError) as caught:
                async with sessions.lease(token, write=False):
                    pytest.fail("leased")
            assert _error(caught) == (401, "session_expired")
            # Nor does reopening: an expired session makes a new one.
            opened = await sessions.open(token, "203.0.113.1")
            assert opened.token not in (None, token)

    _run(main())


def test_a_refused_request_does_not_renew_a_session(tmp_path):
    async def main():
        clock = Clock()
        sessions_limits = _limits(writes=RateLimit(burst=1, per_seconds=10_000))
        async with _registry(tmpfs_root(tmp_path), sessions_limits, clock) as sessions:
            token = await _new(sessions)
            async with sessions.lease(token, write=True):
                pass
            clock.advance(LIMITS.idle_seconds - 1)
            with pytest.raises(PublicError):  # over the write budget: not activity
                async with sessions.lease(token, write=True):
                    pass
            clock.advance(1)
            with pytest.raises(PublicError) as caught:
                async with sessions.lease(token, write=False):
                    pass
            assert _error(caught) == (401, "session_expired")

    _run(main())


def test_reopening_a_live_session_keeps_it_and_reports_what_is_left(tmp_path):
    async def main():
        clock = Clock()
        async with _registry(tmpfs_root(tmp_path), clock=clock) as sessions:
            token = await _new(sessions)
            clock.advance(100)
            again = await sessions.open(token, "198.51.100.9")
            assert again.token is None
            assert again.seconds_left == int(LIMITS.absolute_seconds - 100)
            assert again.idle_seconds_left == int(LIMITS.idle_seconds)
            assert sessions.counts()["sessions"] == 1

    _run(main())


#: Monotonic readings where ``created + duration - now`` is not the duration: below it
#: (14399.999999999998; both 14399.99...985 and 1799.99...854) or above it (both
#: 14400.00...058 and 1800.00...0582). A runner's uptime is whatever it is, so the
#: countdown must not depend on the clock's magnitude.
AWKWARD_CLOCKS = [1_000.0, 10531.264649500112, 130210.882, 523259.942]


def _only(sessions: Sessions) -> public_sessions.Session:
    (session,) = sessions._sessions.values()
    return session


@pytest.mark.parametrize("start", AWKWARD_CLOCKS)
def test_a_new_session_reports_its_full_lifetimes_whatever_the_clock_reads(tmp_path, start):
    async def main():
        clock = Clock(start)
        async with _registry(tmpfs_root(tmp_path), clock=clock) as sessions:
            opened = await sessions.open(None, "203.0.113.1")
            assert (opened.idle_seconds_left, opened.seconds_left) == (1800, 14400)
            assert _only(sessions).seconds_left(clock(), LIMITS) == (1800, 14400)

    _run(main())


@pytest.mark.parametrize(
    ("elapsed", "left"),
    [
        (0.0, (1800, 14400)),
        (0.25, (1800, 14400)),  # part of a second gone: still the whole second it is in
        (0.999, (1800, 14400)),  # just below the one-second boundary
        (1.0, (1799, 14399)),  # at it
        (1.001, (1799, 14399)),  # just past it
        (100.5, (1700, 14300)),
    ],
)
def test_the_countdown_rounds_what_is_left_up_to_whole_seconds(tmp_path, elapsed, left):
    async def main():
        clock = Clock()
        async with _registry(tmpfs_root(tmp_path), clock=clock) as sessions:
            await _new(sessions)
            clock.advance(elapsed)
            assert _only(sessions).seconds_left(clock(), LIMITS) == left

    _run(main())


def test_the_idle_countdown_reaches_zero_exactly_when_idle_expiry_is_enforced(tmp_path):
    async def main():
        clock = Clock()
        async with _registry(tmpfs_root(tmp_path), _limits(sweep_seconds=10_000), clock) as s:
            token = await _new(s)
            session = _only(s)
            clock.advance(LIMITS.idle_seconds - 0.5)
            assert session.seconds_left(clock(), LIMITS) == (1, 12601)
            assert session.usable(clock(), LIMITS)
            clock.advance(0.5)  # exactly at the idle deadline
            assert session.seconds_left(clock(), LIMITS) == (0, 12600)
            assert not session.usable(clock(), LIMITS)
            with pytest.raises(PublicError) as caught:
                async with s.lease(token, write=False):
                    pytest.fail("leased")
            assert _error(caught) == (401, "session_expired")
            clock.advance(LIMITS.absolute_seconds * 3)  # far beyond both: never negative
            assert session.seconds_left(clock(), LIMITS) == (0, 0)

    _run(main())


def test_activity_renews_the_idle_countdown_and_never_the_absolute_one(tmp_path):
    async def main():
        clock = Clock()
        async with _registry(tmpfs_root(tmp_path), clock=clock) as sessions:
            token = await _new(sessions)
            session = _only(sessions)
            step = LIMITS.idle_seconds / 2
            while clock.now + step < 1_000 + LIMITS.absolute_seconds:
                clock.advance(step)
                async with sessions.lease(token, write=False):
                    pass
                elapsed = clock.now - 1_000
                idle = min(LIMITS.idle_seconds, LIMITS.absolute_seconds - elapsed)
                assert session.seconds_left(clock(), LIMITS) == (
                    idle,
                    LIMITS.absolute_seconds - elapsed,
                )
            clock.now = 1_000 + LIMITS.absolute_seconds - 0.5
            async with sessions.lease(token, write=False):
                pass  # renewed half a second before the end: the end does not move
            assert session.seconds_left(clock(), LIMITS) == (1, 1)
            reopened = await sessions.open(token, "203.0.113.1")
            assert (reopened.token, reopened.idle_seconds_left, reopened.seconds_left) == (
                None,
                1,
                1,
            )
            clock.now = 1_000 + LIMITS.absolute_seconds  # exactly at the absolute deadline
            assert session.seconds_left(clock(), LIMITS) == (0, 0)
            with pytest.raises(PublicError) as caught:
                async with sessions.lease(token, write=False):
                    pytest.fail("leased")
            assert _error(caught) == (401, "session_expired")
            clock.advance(1)
            assert session.seconds_left(clock(), LIMITS) == (0, 0)

    _run(main())


def test_a_revoked_session_is_refused_and_reclaimed(tmp_path):
    async def main():
        root = tmpfs_root(tmp_path)
        async with _registry(root) as sessions:
            token = await _new(sessions)
            await sessions.revoke(token)
            with pytest.raises(PublicError) as caught:
                async with sessions.lease(token, write=False):
                    pytest.fail("leased")
            assert _error(caught) == (401, "session_invalid")
            assert _folders(root) == []
            await sessions.revoke(token)  # twice, or unknown: nothing happens
            await sessions.revoke("A" * 43)

    _run(main())


# --- leases and reclaiming ----------------------------------------------------------------------


def test_the_sweeper_never_removes_a_workspace_a_request_holds(tmp_path):
    async def main():
        clock = Clock()
        root = tmpfs_root(tmp_path)
        async with _registry(root, clock=clock) as sessions:
            token = await _new(sessions)
            holder = Holder(sessions, token)
            await holder.entered.wait()
            clock.advance(LIMITS.absolute_seconds + 1)
            assert await sessions.sweep() == 0
            assert len(_folders(root)) == 1
            assert sessions.counts()["sessions"] == 1
            # Revoked while held: still not removed.
            await sessions.revoke(token)
            assert len(_folders(root)) == 1
            await holder.release()
            # Out of the registry the moment the last lease ends; the folder at the next sweep.
            assert sessions.counts() == {
                "sessions": 0,
                "making": 0,
                "pending": 1,
                "reserved": 0,
                "slot_waiters": 0,
            }
            assert await sessions.sweep() == 1
            assert _folders(root) == []

    _run(main())


def test_a_session_ending_mid_request_is_refused_once_it_gets_its_turn(tmp_path):
    async def main():
        async with _registry(tmpfs_root(tmp_path)) as sessions:
            token = await _new(sessions)
            holder = Holder(sessions, token)
            await holder.entered.wait()
            waiter = asyncio.create_task(_lease_once(sessions, token))
            await asyncio.sleep(0)
            await sessions.revoke(token)
            await holder.release()
            with pytest.raises(PublicError) as caught:
                await waiter
            assert _error(caught) == (401, "session_invalid")
            assert sessions.counts()["sessions"] == 0

    _run(main())


async def _lease_once(sessions: Sessions, token: str, *, write: bool = False) -> None:
    async with sessions.lease(token, write=write):
        pass


def test_an_exception_in_the_work_releases_the_lock_the_slot_and_the_reference(tmp_path):
    async def main():
        async with _registry(tmpfs_root(tmp_path), _limits(db_slots=1)) as sessions:
            token = await _new(sessions)
            with pytest.raises(ZeroDivisionError):
                async with sessions.lease(token, write=True):
                    _ = 1 / 0
            session = next(iter(sessions._sessions.values()))
            assert (session.refs, session.waiters, session.lock.locked()) == (0, 0, False)
            assert not sessions._slots.locked()
            await _lease_once(sessions, token)  # usable as before

    _run(main())


def test_a_cancelled_request_releases_everything(tmp_path):
    async def main():
        async with _registry(tmpfs_root(tmp_path), _limits(db_slots=1)) as sessions:
            token = await _new(sessions)
            holder = Holder(sessions, token)
            await holder.entered.wait()
            holder.task.cancel()
            with pytest.raises(asyncio.CancelledError):
                await holder.task
            session = next(iter(sessions._sessions.values()))
            assert (session.refs, session.lock.locked(), sessions._slots.locked()) == (
                0,
                False,
                False,
            )

    _run(main())


def test_one_request_at_a_time_per_workspace_then_409_after_the_wait(tmp_path):
    async def main():
        loop = asyncio.get_running_loop()
        async with _registry(tmpfs_root(tmp_path)) as sessions:
            token = await _new(sessions)
            holder = Holder(sessions, token)
            await holder.entered.wait()
            started = loop.time()
            with pytest.raises(PublicError) as caught:
                await _lease_once(sessions, token)
            waited = loop.time() - started
            assert _error(caught) == (409, "workspace_busy")
            assert caught.value.headers == {"Retry-After": "1"}
            assert LIMITS.lock_wait_seconds * 0.9 <= waited < LIMITS.lock_wait_seconds + 1
            await holder.release()
            await _lease_once(sessions, token)

    _run(main())


def test_the_default_wait_is_five_seconds_and_the_other_targets_are_as_designed():
    limits = Limits()
    assert (limits.max_sessions, limits.idle_seconds, limits.absolute_seconds) == (32, 1800, 14400)
    assert (limits.lock_wait_seconds, limits.db_slots) == (5.0, 4)


def test_waiters_on_one_workspace_are_bounded(tmp_path):
    async def main():
        limits = _limits(max_waiters_per_workspace=2, lock_wait_seconds=30)
        async with _registry(tmpfs_root(tmp_path), limits) as sessions:
            token = await _new(sessions)
            holder = Holder(sessions, token)
            await holder.entered.wait()
            waiting = [asyncio.create_task(_lease_once(sessions, token)) for _ in range(2)]
            await asyncio.sleep(0)
            assert next(iter(sessions._sessions.values())).waiters == 2
            loop = asyncio.get_running_loop()
            started = loop.time()
            with pytest.raises(PublicError) as caught:
                await _lease_once(sessions, token)
            assert _error(caught) == (409, "workspace_busy")
            assert loop.time() - started < 1  # refused at once, not after the 30 s wait
            await holder.release()
            await asyncio.gather(*waiting)
            assert next(iter(sessions._sessions.values())).refs == 0

    _run(main())


def test_never_more_than_the_global_slots_at_work_and_503_after_the_wait(tmp_path):
    async def main():
        limits = _limits(max_sessions=10, max_sessions_per_client=10, db_slots=4)
        async with _registry(tmpfs_root(tmp_path), limits) as sessions:
            tokens = [await _new(sessions) for _ in range(6)]
            inside = 0
            peak = 0
            gate = asyncio.Event()

            async def work(token: str) -> None:
                nonlocal inside, peak
                async with sessions.lease(token, write=False):
                    inside += 1
                    peak = max(peak, inside)
                    await gate.wait()
                    inside -= 1

            first = [asyncio.create_task(work(t)) for t in tokens[:4]]
            while inside < 4:
                await asyncio.sleep(0)
            with pytest.raises(PublicError) as caught:
                await work(tokens[4])
            assert _error(caught) == (503, "db_capacity_exceeded")
            assert caught.value.headers == {"Retry-After": "1"}
            gate.set()
            await asyncio.gather(*first)
            # With slots free again, many at once still never exceed four.
            gate.clear()
            many = [asyncio.create_task(work(t)) for t in tokens]
            while inside < 4:
                await asyncio.sleep(0)
            for _ in range(20):
                await asyncio.sleep(0)
            assert inside == 4
            gate.set()
            await asyncio.gather(*many)
            assert peak == 4
            assert not sessions._slots.locked()
            assert sessions.counts()["slot_waiters"] == 0

    _run(main())


def test_waiters_for_a_global_slot_are_bounded(tmp_path):
    async def main():
        limits = _limits(
            max_sessions=8,
            max_sessions_per_client=8,
            db_slots=1,
            max_db_waiters=2,
            lock_wait_seconds=30,
        )
        async with _registry(tmpfs_root(tmp_path), limits) as sessions:
            tokens = [await _new(sessions) for _ in range(4)]
            holder = Holder(sessions, tokens[0])
            await holder.entered.wait()
            waiting = [asyncio.create_task(_lease_once(sessions, t)) for t in tokens[1:3]]
            while sessions.counts()["slot_waiters"] < 2:
                await asyncio.sleep(0)
            loop = asyncio.get_running_loop()
            started = loop.time()
            with pytest.raises(PublicError) as caught:
                await _lease_once(sessions, tokens[3])
            assert _error(caught) == (503, "db_capacity_exceeded")
            assert loop.time() - started < 1
            await holder.release()
            await asyncio.gather(*waiting)

    _run(main())


def test_many_concurrent_leases_leave_every_count_at_zero(tmp_path):
    async def main():
        limits = _limits(max_waiters_per_workspace=64, max_db_waiters=64, lock_wait_seconds=30)
        async with _registry(tmpfs_root(tmp_path), limits) as sessions:
            tokens = [await _new(sessions) for _ in range(3)]
            one_day = AdvanceClockRequest(days=1)
            async with sessions.lease(tokens[0], write=False) as service:
                start = (await asyncio.to_thread(service.status)).clock.today

            async def write(token: str) -> None:
                # The real work, in a thread as the routes run it, under the lease.
                async with sessions.lease(token, write=True) as service:
                    await asyncio.to_thread(service.advance_clock, one_day)

            await asyncio.gather(*(write(tokens[i % 3]) for i in range(45)))
            # Each workspace moved by exactly its own fifteen days: none lost, none shared.
            days = set()
            for token in tokens:
                async with sessions.lease(token, write=False) as service:
                    days.add((await asyncio.to_thread(service.status)).clock.today)
            assert days == {start + datetime.timedelta(days=15)}
            for session in sessions._sessions.values():
                assert (session.refs, session.waiters, session.lock.locked()) == (0, 0, False)
            assert sessions.counts()["slot_waiters"] == 0

    _run(main())


# --- capacity -----------------------------------------------------------------------------------


def test_exactly_the_limit_can_be_reached_then_a_safe_503(tmp_path):
    async def main():
        root = tmpfs_root(tmp_path)
        limits = _limits(max_sessions=3, max_sessions_per_client=3)
        async with _registry(root, limits) as sessions:
            tokens = [await _new(sessions) for _ in range(3)]
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            status, error = _error(caught)
            assert (status, error) == (503, "session_capacity_exceeded")
            assert 1 <= int(caught.value.headers["Retry-After"]) <= 60
            assert len(_folders(root)) == 3
            # Never evicted: every live session still works.
            for token in tokens:
                await _lease_once(sessions, token)

    _run(main())


def test_expired_sessions_are_reclaimed_before_a_capacity_refusal(tmp_path):
    async def main():
        clock = Clock()
        root = tmpfs_root(tmp_path)
        limits = _limits(max_sessions=2, max_sessions_per_client=2, sweep_seconds=10_000)
        async with _registry(root, limits, clock) as sessions:
            old = await _new(sessions)
            clock.advance(LIMITS.idle_seconds - 10)
            live = await _new(sessions)
            clock.advance(10)  # the first is now idle-expired; the second is not
            fresh = await _new(sessions)
            assert len(_folders(root)) == 2
            await _lease_once(sessions, live)
            await _lease_once(sessions, fresh)
            with pytest.raises(PublicError):
                await _lease_once(sessions, old)

    _run(main())


def test_a_held_expired_session_still_holds_its_capacity(tmp_path):
    async def main():
        clock = Clock()
        limits = _limits(max_sessions=1, max_sessions_per_client=1)
        async with _registry(tmpfs_root(tmp_path), limits, clock) as sessions:
            token = await _new(sessions)
            holder = Holder(sessions, token)
            await holder.entered.wait()
            clock.advance(LIMITS.absolute_seconds)
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "198.51.100.2")
            assert _error(caught) == (503, "session_capacity_exceeded")
            await holder.release()
            assert (await sessions.open(None, "198.51.100.2")).token

    _run(main())


def test_one_client_gets_at_most_its_share_of_live_sessions(tmp_path):
    async def main():
        limits = _limits(max_sessions=8, max_sessions_per_client=2)
        async with _registry(tmpfs_root(tmp_path), limits) as sessions:
            await _new(sessions, "203.0.113.1")
            await _new(sessions, "203.0.113.1")
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            assert _error(caught) == (503, "session_capacity_exceeded")
            await _new(sessions, "203.0.113.2")

    _run(main())


def test_creation_is_rate_limited_per_client_before_anything_is_allocated(tmp_path, monkeypatch):
    async def main():
        clock = Clock()
        root = tmpfs_root(tmp_path)
        calls = []
        create = root.create
        monkeypatch.setattr(root, "create", lambda name: calls.append(1) or create(name))
        limits = _limits(creations=RateLimit(burst=2, per_seconds=60.0))
        async with _registry(root, limits, clock) as sessions:
            a = await _new(sessions, "203.0.113.1")
            await sessions.revoke(a)
            await _new(sessions, "203.0.113.1")
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            assert _error(caught) == (429, "rate_limited")
            assert caught.value.headers == {"Retry-After": "60"}
            assert len(calls) == 2  # the refused one allocated nothing
            assert sessions.counts()["reserved"] == 0
            await _new(sessions, "203.0.113.2")  # another client has its own budget
            clock.advance(60)
            await _new(sessions, "203.0.113.1")

    _run(main())


def test_the_creation_budget_remembers_a_bounded_number_of_clients(tmp_path, monkeypatch):
    async def main():
        monkeypatch.setattr(public_sessions, "MAX_TRACKED_CLIENTS", 3)
        limits = _limits(max_sessions=10, max_sessions_per_client=10)
        async with _registry(tmpfs_root(tmp_path), limits) as sessions:
            for n in range(6):
                await _new(sessions, f"203.0.113.{n}")
            assert len(sessions._creations) == 3

    _run(main())


def test_writes_are_budgeted_per_session_and_reads_are_not(tmp_path):
    async def main():
        clock = Clock()
        limits = _limits(writes=RateLimit(burst=2, per_seconds=2.0))
        async with _registry(tmpfs_root(tmp_path), limits, clock) as sessions:
            a, b = await _new(sessions), await _new(sessions)
            await _lease_once(sessions, a, write=True)
            await _lease_once(sessions, a, write=True)
            with pytest.raises(PublicError) as caught:
                await _lease_once(sessions, a, write=True)
            assert _error(caught) == (429, "rate_limited")
            assert caught.value.headers == {"Retry-After": "2"}
            await _lease_once(sessions, a, write=False)  # reads go on
            await _lease_once(sessions, b, write=True)  # B's budget is its own
            clock.advance(2)
            await _lease_once(sessions, a, write=True)

    _run(main())


# --- storage ------------------------------------------------------------------------------------


def test_an_unavailable_root_refuses_creation_and_makes_nothing_anywhere(tmp_path):
    async def main():
        root = make_root(tmp_path, "root")
        plain = WorkspaceRoot(root, mountinfo=base_mounts)  # not a tmpfs
        async with _registry(plain) as sessions:
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            assert _error(caught) == (503, "storage_unavailable")
            assert caught.value.detail == "Demo workspaces are unavailable right now."
            assert sessions.counts() == {
                "sessions": 0,
                "making": 0,
                "pending": 0,
                "reserved": 0,
                "slot_waiters": 0,
            }
            assert sessions.ready() is False
        assert list(root.iterdir()) == []
        assert list(Path(tmp_path).iterdir()) == [root]

    _run(main())


def test_a_database_that_cannot_be_made_leaves_no_folder_and_no_session(tmp_path, monkeypatch):
    async def main():
        root = tmpfs_root(tmp_path)

        def broken(self):
            raise public_sessions.StoreError("disk I/O error at /secret/path")

        monkeypatch.setattr(public_sessions.WorkflowService, "ensure_scenario", broken)
        async with _registry(root) as sessions:
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            assert _error(caught) == (503, "storage_unavailable")
            assert "/secret" not in str(caught.value.detail)
            assert sessions.counts()["sessions"] == 0
        assert _folders(root) == []

    _run(main())


def test_startup_removes_only_stale_workspace_folders(tmp_path):
    async def main():
        root = tmpfs_root(tmp_path)
        stale = [made(root), made(root)]
        (root.path / stale[0] / DATABASE).write_bytes(b"x")
        (root.path / "lost+found").mkdir()
        (root.path / "notes.txt").write_text("keep")
        (root.path / "ws-not-ours").mkdir()
        async with _registry(root):
            assert _folders(root) == ["lost+found", "notes.txt", "ws-not-ours"]

    _run(main())


def test_a_folder_that_cannot_be_removed_holds_capacity_and_is_logged_once(tmp_path, caplog):
    async def main():
        root = tmpfs_root(tmp_path)
        limits = _limits(max_sessions=2, max_sessions_per_client=2)
        async with _registry(root, limits) as sessions:
            token = await _new(sessions)
            name = _folders(root)[0]
            (root.path / name / "planted").write_text("x")
            await sessions.revoke(token)
            for _ in range(3):
                await sessions.sweep()
            assert sessions.counts()["pending"] == 1
            await _new(sessions)
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.9")
            assert _error(caught) == (503, "session_capacity_exceeded")
            (root.path / name / "planted").unlink()
            assert await sessions.sweep() == 1

    with caplog.at_level(logging.ERROR, logger=public_sessions.__name__):
        _run(main())
    messages = [r.getMessage() for r in caplog.records if r.name == public_sessions.__name__]
    assert messages == ["a public workspace could not be removed (unexpected content)"]
    assert not any(str(tmp_path) in m or "ws-" in m for m in messages)


def test_stop_removes_every_workspace(tmp_path):
    async def main():
        root = tmpfs_root(tmp_path)
        sessions = Sessions(root, LIMITS, Clock())
        await sessions.start()
        await _new(sessions)
        await _new(sessions)
        assert len(_folders(root)) == 2
        await sessions.stop()
        assert _folders(root) == []
        assert sessions._sweeper is None

    _run(main())


def test_the_sweeper_runs_on_its_own_and_survives_a_failed_pass(tmp_path, monkeypatch, caplog):
    async def main():
        clock = Clock()
        root = tmpfs_root(tmp_path)
        limits = _limits(sweep_seconds=0.01)
        calls = 0
        original = Sessions.sweep

        async def flaky(self):
            nonlocal calls
            calls += 1
            if calls == 1:
                raise OSError("boom")
            return await original(self)

        monkeypatch.setattr(Sessions, "sweep", flaky)
        async with _registry(root, limits, clock) as sessions:
            await _new(sessions)
            clock.advance(LIMITS.absolute_seconds)
            for _ in range(500):
                if not _folders(root):
                    break
                await asyncio.sleep(0.01)
            assert _folders(root) == []
            assert calls >= 2

    with caplog.at_level(logging.ERROR):
        _run(main())


def test_limits_are_validated():
    for bad in (
        {"max_sessions": 0},
        {"db_slots": True},
        {"max_pages": 1.5},
        {"idle_seconds": 0},
        {"idle_seconds": 20_000},
        {"lock_wait_seconds": -1},
        {"drain_seconds": 0},
    ):
        with pytest.raises(ValueError):
            _limits(**bad)


def test_the_mount_line_helper_is_what_the_check_reads(tmp_path):
    # Guards the fixtures themselves: a mount table without the root is refused.
    root = make_root(tmp_path, "r")
    WorkspaceRoot(root, mountinfo=lambda: base_mounts() + mount_line(root)).check()


# --- making a workspace: cancellation, failure, shutdown ----------------------------------------


class Gate:
    """Stops the worker thread making a workspace at one point, until the test opens it.

    Threading events, not sleeps: the test waits until the thread is exactly there, does
    what it tests, then lets the thread go on.
    """

    def __init__(self) -> None:
        self.reached = threading.Event()
        self.go = threading.Event()

    def __call__(self) -> None:
        self.reached.set()
        assert self.go.wait(30), "the test never opened the gate"

    async def wait(self) -> None:
        assert await asyncio.to_thread(self.reached.wait, 30), "the thread never got there"


def _gate_seeding(monkeypatch, gate: Gate, *, after: bool = False) -> None:
    """Hold the thread as it seeds the scenario: the folder and database already exist; with
    ``after``, the seeded workspace is complete and only its registration is left."""
    seed = public_sessions.WorkflowService.ensure_scenario

    def gated(self):
        if not after:
            gate()
        result = seed(self)
        if after:
            gate()
        return result

    monkeypatch.setattr(public_sessions.WorkflowService, "ensure_scenario", gated)


async def _until(condition, seconds: float = 30.0) -> None:
    """Wait until ``condition()`` holds: a bound for a hung test, never a timing assumption."""
    deadline = asyncio.get_running_loop().time() + seconds
    while not condition():
        assert asyncio.get_running_loop().time() < deadline, "the state was never reached"
        await asyncio.sleep(0.001)


def _settled(sessions: Sessions) -> None:
    """Every count, reservation, slot, waiter and tracking set back at rest."""
    assert sessions.counts() == {
        "sessions": 0,
        "making": 0,
        "pending": 0,
        "reserved": 0,
        "slot_waiters": 0,
    }
    assert sessions._reserved_by == {}
    assert sessions._removing == set()
    assert not sessions._slots.locked()


async def _cancelled_while_held(sessions: Sessions, gate: Gate, root: WorkspaceRoot) -> None:
    """Cancel a creation held in its thread; it must neither end nor free anything before the
    thread does, then leave nothing at all."""
    opening = asyncio.create_task(sessions.open(None, "203.0.113.1"))
    await gate.wait()
    assert len(_folders(root)) == 1
    opening.cancel()
    for _ in range(5):
        await asyncio.sleep(0)
    # The thread is still at work: the request waits for it, holding its slot and capacity.
    assert not opening.done()
    assert sessions._slots.locked()
    assert sessions.counts()["making"] == 1
    assert sessions.counts()["reserved"] == 1
    # The sweeper, run now, never touches a folder being made.
    assert await sessions.sweep() == 0
    assert len(_folders(root)) == 1
    gate.go.set()
    with pytest.raises(asyncio.CancelledError):
        await opening
    assert _folders(root) == []


@pytest.mark.parametrize("after", [False, True], ids=["while-seeding", "before-registration"])
def test_a_creation_cancelled_in_its_thread_leaves_no_folder_and_frees_everything(
    tmp_path, monkeypatch, after
):
    async def main():
        gate = Gate()
        _gate_seeding(monkeypatch, gate, after=after)
        root = tmpfs_root(tmp_path)
        async with _registry(root, _limits(db_slots=1)) as sessions:
            await _cancelled_while_held(sessions, gate, root)
            _settled(sessions)
            await _new(sessions)  # the registry is as usable as before
            assert len(_folders(root)) == 1

    _run(main())


def test_a_creation_that_times_out_in_its_thread_says_timeout_and_leaves_nothing(
    tmp_path, monkeypatch
):
    async def main():
        gate = Gate()
        _gate_seeding(monkeypatch, gate)
        root = tmpfs_root(tmp_path)
        async with _registry(root) as sessions:
            loop = asyncio.get_running_loop()

            async def bounded():
                async with asyncio.timeout(None) as limit:
                    await gate.wait()
                    limit.reschedule(loop.time())  # the deadline passes while it works
                    return await opening

            opening = asyncio.ensure_future(sessions.open(None, "203.0.113.1"))
            waiting = asyncio.create_task(bounded())
            await gate.wait()
            await _until(lambda: waiting.cancelling() > 0)  # the deadline has passed
            for _ in range(5):
                await asyncio.sleep(0)
            assert not opening.done()
            gate.go.set()
            with pytest.raises(TimeoutError):
                await waiting
            with pytest.raises(asyncio.CancelledError):
                await opening
            assert _folders(root) == []
            _settled(sessions)

    _run(main())


def test_cancelling_again_while_the_thread_works_still_waits_for_it(tmp_path, monkeypatch):
    async def main():
        gate = Gate()
        _gate_seeding(monkeypatch, gate)
        root = tmpfs_root(tmp_path)
        async with _registry(root) as sessions:
            opening = asyncio.create_task(sessions.open(None, "203.0.113.1"))
            await gate.wait()
            for _ in range(3):
                opening.cancel()
                for _ in range(3):
                    await asyncio.sleep(0)
                assert not opening.done()
            gate.go.set()
            with pytest.raises(asyncio.CancelledError):
                await opening
            assert _folders(root) == []
            _settled(sessions)

    _run(main())


def test_a_creation_cancelled_while_waiting_for_a_slot_makes_nothing(tmp_path, monkeypatch):
    async def main():
        root = tmpfs_root(tmp_path)
        async with _registry(root, _limits(db_slots=1)) as sessions:
            token = await _new(sessions)
            holder = Holder(sessions, token)  # holds the only slot
            await holder.entered.wait()
            opening = asyncio.create_task(sessions.open(None, "203.0.113.2"))
            # Its root check runs in a thread first: wait for the state, not for a time.
            await _until(lambda: sessions.counts()["slot_waiters"] == 1)
            opening.cancel()
            with pytest.raises(asyncio.CancelledError):
                await opening
            assert len(_folders(root)) == 1  # the holder's only
            counts = sessions.counts()
            assert (counts["making"], counts["pending"], counts["reserved"]) == (0, 0, 0)
            assert counts["slot_waiters"] == 0
            await holder.release()
            await sessions.revoke(token)
            _settled(sessions)

    _run(main())


@pytest.mark.parametrize("where", ["store", "seeding"])
@pytest.mark.parametrize("error", [RuntimeError, ValueError, MemoryError])
def test_an_unexpected_error_after_the_folder_is_made_removes_it_and_is_raised(
    tmp_path, monkeypatch, where, error
):
    async def main():
        root = tmpfs_root(tmp_path)

        def broken(*_args, **_kwargs):
            raise error("unexpected")

        if where == "store":
            monkeypatch.setattr(public_sessions, "Store", broken)
        else:
            monkeypatch.setattr(public_sessions.WorkflowService, "ensure_scenario", broken)
        async with _registry(root) as sessions:
            with pytest.raises(error):  # a bug stays a bug: not answered as storage
                await sessions.open(None, "203.0.113.1")
            assert _folders(root) == []
            _settled(sessions)
            monkeypatch.undo()
            await _new(sessions)

    _run(main())


def test_a_folder_whose_clean_up_fails_stays_pending_and_holds_its_capacity(
    tmp_path, monkeypatch, caplog
):
    async def main():
        root = tmpfs_root(tmp_path)

        def broken(self):
            raise public_sessions.StoreError("disk I/O error")

        monkeypatch.setattr(public_sessions.WorkflowService, "ensure_scenario", broken)
        remove = root.remove

        def unavailable(name):
            raise public_sessions.StorageUnavailable("the workspace root cannot be written")

        monkeypatch.setattr(root, "remove", unavailable)
        limits = _limits(max_sessions=2, max_sessions_per_client=2)
        async with _registry(root, limits) as sessions:
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            assert _error(caught) == (503, "storage_unavailable")
            # Left on disk, and in the books: pending, counted, never forgotten.
            assert len(_folders(root)) == 1
            counts = sessions.counts()
            assert (counts["pending"], counts["making"], counts["reserved"]) == (1, 0, 0)
            monkeypatch.setattr(public_sessions.WorkflowService, "ensure_scenario", _seed)
            await _new(sessions)
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.9")
            assert _error(caught) == (503, "session_capacity_exceeded")
            monkeypatch.setattr(root, "remove", remove)
            assert await sessions.sweep() == 1
            assert len(_folders(root)) == 1  # the live session's only
            await _new(sessions)

    with caplog.at_level(logging.ERROR, logger=public_sessions.__name__):
        _run(main())
    messages = [r.getMessage() for r in caplog.records if r.name == public_sessions.__name__]
    assert messages == [
        "a public workspace could not be removed (StorageUnavailable)",
        "a public workspace could not be made (StoreError)",
    ]
    assert not any(str(tmp_path) in m or "ws-" in m for m in messages)


_seed = public_sessions.WorkflowService.ensure_scenario


def test_a_folder_left_by_a_failed_create_is_accounted_for(tmp_path, monkeypatch):
    async def main():
        root = tmpfs_root(tmp_path)

        def refused(*_args, **_kwargs):
            raise PermissionError("no")

        monkeypatch.setattr(public_storage.os, "fchmod", refused)
        monkeypatch.setattr(public_storage.os, "rmdir", refused)
        async with _registry(root) as sessions:
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            assert _error(caught) == (503, "storage_unavailable")
            assert len(_folders(root)) == 1
            assert sessions.counts()["pending"] == 1  # neither lost nor counted as made
            monkeypatch.undo()
            assert await sessions.sweep() == 1
            _settled(sessions)

    _run(main())


def test_a_root_that_fails_its_check_inside_create_leaves_nothing_pending(tmp_path):
    async def main():
        root = tmpfs_root(tmp_path)
        async with _registry(root) as sessions:
            table = base_mounts()  # from now on, not a tmpfs

            def ready_once(self=sessions) -> bool:
                root._mountinfo = lambda: table  # the check inside create fails
                return True

            sessions.ready = ready_once
            with pytest.raises(PublicError) as caught:
                await sessions.open(None, "203.0.113.1")
            assert _error(caught) == (503, "storage_unavailable")
            # Nothing was made, so nothing is pending: no phantom holds capacity.
            assert _folders(root) == []
            _settled(sessions)

    _run(main())


def test_capacity_is_never_exceeded_while_a_creation_or_its_clean_up_is_under_way(
    tmp_path, monkeypatch
):
    async def main():
        gate = Gate()
        _gate_seeding(monkeypatch, gate)
        root = tmpfs_root(tmp_path)
        limits = _limits(max_sessions=1, max_sessions_per_client=1)
        async with _registry(root, limits) as sessions:
            opening = asyncio.create_task(sessions.open(None, "203.0.113.1"))
            await gate.wait()
            for client in ("203.0.113.1", "203.0.113.2"):
                with pytest.raises(PublicError) as caught:
                    await sessions.open(None, client)
                assert _error(caught) == (503, "session_capacity_exceeded")
            opening.cancel()
            for _ in range(5):
                await asyncio.sleep(0)
            with pytest.raises(PublicError) as caught:  # cancelled, its thread still at work
                await sessions.open(None, "203.0.113.2")
            assert _error(caught) == (503, "session_capacity_exceeded")
            gate.go.set()
            with pytest.raises(asyncio.CancelledError):
                await opening
            monkeypatch.undo()
            await _new(sessions, "203.0.113.2")  # the capacity came back, once and whole

    _run(main())


def test_a_restart_clean_up_never_takes_a_folder_being_made(tmp_path, monkeypatch):
    async def main():
        gate = Gate()
        _gate_seeding(monkeypatch, gate)
        root = tmpfs_root(tmp_path)
        async with _registry(root) as sessions:
            opening = asyncio.create_task(sessions.open(None, "203.0.113.1"))
            await gate.wait()
            sessions._reconciled = False  # the reconciliation runs again, mid-creation
            await sessions._ensure_root()
            assert len(_folders(root)) == 1
            assert sessions.counts()["pending"] == 0
            gate.go.set()
            assert (await opening).token is not None
            assert len(_folders(root)) == 1

    _run(main())


def test_a_creation_under_way_when_the_registry_stops_registers_nothing(tmp_path, monkeypatch):
    async def main():
        gate = Gate()
        _gate_seeding(monkeypatch, gate)
        root = tmpfs_root(tmp_path)
        calls = []
        create = root.create
        monkeypatch.setattr(root, "create", lambda name: calls.append(name) or create(name))
        sessions = Sessions(root, LIMITS, Clock())
        await sessions.start()
        opening = asyncio.create_task(sessions.open(None, "203.0.113.1"))
        await gate.wait()
        await sessions.stop()
        assert len(_folders(root)) == 1  # still being made: stop leaves it to its maker
        gate.go.set()
        with pytest.raises(PublicError) as caught:
            await opening
        assert _error(caught) == (503, "storage_unavailable")
        assert _folders(root) == []
        assert sessions.counts()["sessions"] == 0
        # And a request after the stop is refused before anything is allocated.
        with pytest.raises(PublicError) as caught:
            await sessions.open(None, "203.0.113.2")
        assert _error(caught) == (503, "storage_unavailable")
        assert _folders(root) == []
        assert sessions.counts()["reserved"] == 0
        assert len(calls) == 1  # the one under way; nothing was even asked for after

    _run(main())


def test_a_removal_cancelled_in_its_thread_is_waited_for(tmp_path, monkeypatch):
    async def main():
        gate = Gate()
        root = tmpfs_root(tmp_path)
        async with _registry(root) as sessions:
            token = await _new(sessions)
            remove = root.remove

            def gated(name):
                gate()
                return remove(name)

            monkeypatch.setattr(root, "remove", gated)
            revoking = asyncio.create_task(sessions.revoke(token))
            await gate.wait()
            revoking.cancel()
            for _ in range(5):
                await asyncio.sleep(0)
            assert not revoking.done()
            # Not removed twice at once: a second pass skips the folder being removed.
            assert await sessions.sweep() == 0
            gate.go.set()
            with pytest.raises(asyncio.CancelledError):
                await revoking
            # Removed, and its books settled in the thread: nothing left for a later pass.
            assert _folders(root) == []
            assert sessions.counts()["pending"] == 0
            assert await sessions.sweep() == 0
            _settled(sessions)

    _run(main())


def test_in_thread_returns_the_result_or_raises_the_error_when_not_cancelled():
    async def main():
        assert await public_sessions._in_thread(lambda: 42) == 42
        with pytest.raises(ZeroDivisionError):
            await public_sessions._in_thread(lambda: 1 / 0)

    _run(main())


def test_in_thread_drops_a_cancelled_works_error_without_a_lost_exception_warning():
    async def main():
        gate = Gate()
        lost: list[dict] = []
        asyncio.get_running_loop().set_exception_handler(lambda _loop, ctx: lost.append(ctx))

        def failing():
            gate()
            raise ZeroDivisionError

        task = asyncio.create_task(public_sessions._in_thread(failing))
        await gate.wait()
        task.cancel()
        gate.go.set()
        with pytest.raises(asyncio.CancelledError):
            await task
        gc.collect()
        assert lost == []

    _run(main())


def test_in_thread_waits_for_its_work_even_through_the_event_loops_shutdown():
    # asyncio.run's shutdown cancels every task - the one awaiting and the threadpool's own -
    # and waits for them: the work, still running then, must be waited for too.
    gate = Gate()
    finished = threading.Event()

    def work() -> None:
        gate()
        time.sleep(0.2)  # still running when the shutdown cancels everything
        finished.set()

    running: list[asyncio.Task[None]] = []

    async def main() -> None:
        running.append(asyncio.create_task(public_sessions._in_thread(work)))
        await gate.wait()
        gate.go.set()  # and return at once: the loop shuts down around the running work

    asyncio.run(main())
    assert finished.is_set()
    assert running[0].cancelled()


def test_in_thread_gives_up_work_its_thread_never_took(monkeypatch):
    # Its task cancelled before the threadpool took the work: the work never runs, and the
    # call ends. Run in a loop of its own, in a thread joined with a bound, so a call that
    # waited forever fails this test rather than hanging the suite.
    ran = threading.Event()

    async def never_runs(_func):
        await asyncio.Event().wait()  # the threadpool never gets to it

    monkeypatch.setattr(public_sessions, "run_in_threadpool", never_runs)

    def threadpool_tasks() -> list[asyncio.Task]:
        return [t for t in asyncio.all_tasks() if t.get_coro().__name__ == "never_runs"]

    async def main():
        task = asyncio.create_task(public_sessions._in_thread(ran.set))
        await _until(lambda: len(threadpool_tasks()) == 1)
        threadpool_tasks()[0].cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    ended: list[BaseException | None] = []

    def in_its_own_loop() -> None:
        try:
            asyncio.run(main())
        except BaseException as error:  # noqa: BLE001 - reported to the test below
            ended.append(error)
        else:
            ended.append(None)

    runner = threading.Thread(target=in_its_own_loop, daemon=True)
    runner.start()
    runner.join(30)
    assert not runner.is_alive(), "the call waited forever for work no thread would do"
    assert ended == [None]
    assert not ran.is_set()
