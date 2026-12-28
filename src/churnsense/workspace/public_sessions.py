"""Anonymous public V2 sessions: whose workspace a request may use, for how long, how many.

**A session is the server's.** ``Sessions.open`` makes a token of 256 random bits
(``secrets.token_urlsafe(32)``); the visitor holds it in a host-only cookie
(``COOKIE``, see ``churnsense.workspace.public_api``) and the registry keeps only its
SHA-256 digest. Nothing a request sends - a header, a query, a body, a path parameter -
names a workspace: a request's token is looked up, and the session found holds the one
workspace, store and ``WorkflowService`` it may use. A malformed, unknown, revoked or
expired token resolves to nothing, and a request never creates a session by itself.

**Each session has its own everything.** Its own folder (``public_storage``), SQLite
file (``workflow_store`` with the public profile: rollback journal, a page cap) and
service. The simulated date lives in that file, so one visitor moving it moves nobody
else's. Nothing mutable is shared between sessions.

**Bounded.** At most ``Limits.max_sessions`` workspaces exist at once - live sessions,
ones being made, and ones whose folder is still to be removed all count - and at most
``max_sessions_per_client`` live ones per client address. Making one spends from a
per-client budget before anything is allocated. A full registry answers 503; a live
session is never evicted to make room, though expired ones are reclaimed first.

**Made whole, or accounted for.** A new workspace's name is chosen before anything is
made and tracked from then on (``_making``): it counts against ``max_sessions`` (as a
reservation) until it is either a registered session or, should anything go wrong, a
folder pending removal (``_pending``), never neither. The folder, its database and the
seeded scenario are made in a worker thread, and cancelling the request does not stop
that thread: Starlette's ``run_in_threadpool`` shields it from anyio's cancellation only,
and a plain ``Task.cancel`` or ``asyncio.timeout`` ends the await while the thread goes
on. So the thread is always waited for to its end (``_in_thread``), its global slot held
until then; whatever it left is then removed, or kept pending - and counted - until it
can be; and the cancellation is raised only after that, never turned into a session. A
registry being stopped registers nothing more.

**Expiry on the server, by the monotonic clock.** A session ends ``idle_seconds`` after
its last authorised request or ``absolute_seconds`` after it was made, whichever comes
first. Authorised activity renews the idle deadline only; nothing extends the absolute
one. An expired session is refused at once, before any sweep; the sweeper only reclaims
its folder, and only once no request holds it.

**Leases.** Every request that uses a workspace holds a lease for the whole of its work,
taken in one order and given back in reverse, however the request ends:

1. the registry's mutex (a ``threading.Lock`` held for dictionary work only, never across
   an ``await`` or any I/O): the token is resolved, the write budget spent, and the
   session's reference count raised;
2. the session's own ``asyncio.Lock``, waited for until the request's deadline
   (``lock_wait_seconds``): one request at a time per workspace, else 409;
3. one of ``db_slots`` global slots (an ``asyncio.Semaphore``), until the same deadline:
   else 503.

Waiters are bounded too: past ``max_waiters_per_workspace`` waiting on one workspace, or
``max_db_waiters`` waiting for a slot, the answer is immediate. The routes are plain
``def`` functions that FastAPI runs in its threadpool; the lease is taken and released on
the event loop around them (``Depends(scope="function")``), so the asyncio primitives are
only ever used from the loop that made them, and the thread doing the SQLite work holds
nothing that belongs to a loop. A workspace's folder is removed only from the registry's
own bookkeeping, after the session has left the dictionary with no reference held.

**The thread's work, not the request, decides when a lease ends.** A request's task can
be cancelled while its route's thread is still at work - uvicorn does exactly that to
every request left when its graceful shutdown times out, and then stops the application
at once - and the thread goes on: nothing stops a running thread. So a lease hands out
the session's service wrapped (``_Held``): every call into it, from whichever thread,
is counted while it runs, and no call starts once the lease is over. Ending, the lease
first waits for the calls still running - through any cancellation, which it raises
after - and only then gives back its slot, its lock and its reference. Every database
access of a route is a call into that service (``churnsense.workspace.workflow_api``),
so while a thread can touch a workspace's file, its session is held: it is neither
retired nor removed, no other request enters it, and the slot it uses stays taken.
``stop`` refuses new leases and waits for those held to end (``drain_seconds`` at most)
before it removes anything; a workspace still held then is left in place, never removed.

**Reading needs no session** (``read_shared``). A request that says it reads the shared copy
and carries no cookie is answered from one read-only copy of the starting scenario
(``workflow_store.SharedCopy``): bytes in this process's memory, made once, the same for
everybody, holding nothing any visitor did. It is no session and no workspace: it has no
folder, counts against no capacity, is never swept, and takes none of the places above.
Readers wait for places of their own (``shared_slots``, ``max_shared_waiters``), never for
one another's lock, so none gets 409. A cookie - live, expired, revoked or unknown - always
means the visitor had a workspace, and is never answered from the copy: ``lease`` answers it.

**One process.** The registry is in this process's memory, made and stopped with the
application (``start``, ``stop``). The deployed command runs one worker
(``Dockerfile``, checked by ``tests/test_deploy.py``); several workers or replicas would
each have their own registry and are not supported. A restart forgets every session: a
cookie from before it resolves to nothing, and the folders it left are removed - names of
the workspace pattern only - before the first new workspace is made.
"""

from __future__ import annotations

import asyncio
import concurrent.futures
import contextlib
import functools
import hashlib
import hmac
import logging
import math
import re
import secrets
import time
from collections import OrderedDict
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from threading import Lock
from typing import Final, cast

from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException

from churnsense.config import RateLimit
from churnsense.workspace.public_storage import StorageUnavailable, WorkspaceRoot, new_name
from churnsense.workspace.workflow import WorkflowService, shared_scenario
from churnsense.workspace.workflow_store import Store, StoreError, public_profile

logger = logging.getLogger(__name__)

#: The session cookie: host-only (``__Host-``: Secure, Path=/, no Domain), HttpOnly, Strict.
COOKIE: Final = "__Host-churnsense-v2"
#: What ``secrets.token_urlsafe(32)`` makes: 43 characters of URL-safe base64, 256 bits.
_TOKEN: Final = re.compile(r"[A-Za-z0-9_-]{43}")
#: Client addresses whose creation budget is remembered at once (the oldest is forgotten).
MAX_TRACKED_CLIENTS: Final = 1024
#: Per client address: a few sessions, then one a minute.
CREATIONS: Final = RateLimit(burst=3, per_seconds=60.0)
#: Per session: the changes one visitor makes by hand, then one every two seconds.
WRITES: Final = RateLimit(burst=30, per_seconds=2.0)


@dataclass(frozen=True, slots=True)
class Limits:
    """Every bound of the public sessions. The defaults are the deployed demo's.

    ``max_pages`` is the page cap of each workspace database, whose pages are 4,096 bytes
    (``workflow_store.PUBLIC_PAGE_SIZE``, set on a new file, checked on every connection):
    the seeded scenario is 127 pages, also with every unknown outcome of its pilot recorded,
    and two hundred rounds of the heaviest flow (an experiment declared, enrolled, matured
    and given synthetic outcomes) added 138 when they were measured; 384 (1.5 MiB) holds
    both, and past it a change is refused whole (507 ``workspace_full``) rather than the file growing.

    ``drain_seconds`` bounds how long ``Sessions.stop`` waits for the leases still held:
    uvicorn's graceful shutdown (20 s) and this (5 s) fit in the container's stop grace
    period (30 s, ``deploy/compose.yaml``).
    """

    max_sessions: int = 32
    max_sessions_per_client: int = 4
    idle_seconds: float = 30 * 60
    absolute_seconds: float = 4 * 60 * 60
    lock_wait_seconds: float = 5.0
    db_slots: int = 4
    max_waiters_per_workspace: int = 4
    max_db_waiters: int = 32
    shared_slots: int = 4
    #: A page reads four things at once: room for 64 such pages beside each other.
    max_shared_waiters: int = 256
    max_pages: int = 384
    creations: RateLimit = CREATIONS
    writes: RateLimit = WRITES
    sweep_seconds: float = 60.0
    drain_seconds: float = 5.0

    def __post_init__(self) -> None:
        counts = (
            self.max_sessions,
            self.max_sessions_per_client,
            self.db_slots,
            self.max_waiters_per_workspace,
            self.max_db_waiters,
            self.shared_slots,
            self.max_shared_waiters,
            self.max_pages,
        )
        if not all(isinstance(n, int) and not isinstance(n, bool) and n >= 1 for n in counts):
            raise ValueError("session limits must be whole numbers of at least 1")
        seconds = (
            self.idle_seconds,
            self.absolute_seconds,
            self.lock_wait_seconds,
            self.sweep_seconds,
            self.drain_seconds,
        )
        if not all(s > 0 for s in seconds):
            raise ValueError("session durations must be positive")
        if self.idle_seconds > self.absolute_seconds:
            raise ValueError("the idle timeout cannot exceed the absolute lifetime")


# --- errors: a status, a stable code, and nothing else ----------------------------------------


class PublicError(StarletteHTTPException):
    """A refusal in the ErrorResponse shape: the status, a stable ``error`` code, a plain
    message. No token, path, address or SQLite text is ever part of one."""

    def __init__(
        self, status: int, error: str, message: str, retry_after: int | None = None
    ) -> None:
        headers = None if retry_after is None else {"Retry-After": str(retry_after)}
        super().__init__(status_code=status, detail=message, headers=headers)
        self.error = error


def session_required() -> PublicError:
    return PublicError(401, "session_required", "Start a demo session first.")


def session_invalid() -> PublicError:
    return PublicError(401, "session_invalid", "The demo session is not valid. Start a new one.")


def session_expired() -> PublicError:
    return PublicError(401, "session_expired", "The demo session has expired. Start a new one.")


def session_capacity(retry_after: int) -> PublicError:
    return PublicError(
        503,
        "session_capacity_exceeded",
        "The demo is at capacity. Try again in a few minutes.",
        retry_after,
    )


def workspace_opened() -> PublicError:
    return PublicError(
        409,
        "workspace_opened",
        "Your workspace was opened elsewhere since this page was read. Nothing was changed.",
    )


def workspace_busy() -> PublicError:
    return PublicError(
        409, "workspace_busy", "Your workspace is busy with another request. Try again.", 1
    )


def db_capacity() -> PublicError:
    return PublicError(503, "db_capacity_exceeded", "The demo is busy. Try again in a moment.", 1)


def storage_unavailable() -> PublicError:
    return PublicError(503, "storage_unavailable", "Demo workspaces are unavailable right now.")


def rate_limited(retry_after: float) -> PublicError:
    return PublicError(
        429,
        "rate_limited",
        "Too many requests. Try again shortly.",
        max(1, math.ceil(retry_after)),
    )


# --- one session --------------------------------------------------------------------------------


class _Bucket:
    """A token bucket: ``burst`` tokens, one more every ``per_seconds``."""

    __slots__ = ("at", "rule", "tokens")

    def __init__(self, rule: RateLimit, now: float) -> None:
        self.rule, self.tokens, self.at = rule, float(rule.burst), now

    def take(self, now: float) -> float:
        """Spend one token: 0 if there was one, else the seconds until there will be."""
        self.tokens = min(
            float(self.rule.burst), self.tokens + (now - self.at) / self.rule.per_seconds
        )
        self.at = now
        if self.tokens >= 1:
            self.tokens -= 1
            return 0.0
        return (1 - self.tokens) * self.rule.per_seconds


@dataclass(eq=False, slots=True)
class Session:
    """A live session: its workspace and the bookkeeping of the requests that hold it."""

    digest: bytes
    workspace: str
    service: WorkflowService
    client: bytes
    created: float
    last_active: float
    writes: _Bucket
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    refs: int = 0
    waiters: int = 0
    revoked: bool = False

    def expired(self, now: float, limits: Limits) -> bool:
        return (
            now - self.created >= limits.absolute_seconds
            or now - self.last_active >= limits.idle_seconds
        )

    def usable(self, now: float, limits: Limits) -> bool:
        return not self.revoked and not self.expired(now, limits)

    def seconds_left(self, now: float, limits: Limits) -> tuple[int, int]:
        """Whole seconds to the idle deadline and to the absolute one: a display, not a policy.

        Each is the lifetime less the time elapsed, measured exactly as ``expired`` measures
        it. ``created + lifetime - now`` would round below the lifetime for some clock
        readings - a session made this instant reported 14399 of 14400 - and truncating
        made that a whole second lost. The fraction left is rounded up instead, and never
        below 0, so the first count reaches 0 exactly when ``expired`` turns true, never
        before; the second, exactly at the absolute deadline.
        """
        idle = limits.idle_seconds - (now - self.last_active)
        absolute = limits.absolute_seconds - (now - self.created)
        return max(0, math.ceil(min(idle, absolute))), max(0, math.ceil(absolute))


@dataclass(frozen=True, slots=True)
class Opened:
    """What ``Sessions.open`` did: the new token (None when an existing session was kept)."""

    token: str | None
    idle_seconds_left: int
    seconds_left: int


def _digest(token: str) -> bytes:
    return hashlib.sha256(token.encode("ascii")).digest()


@dataclass(slots=True)
class _Making:
    """A workspace being made: its name, and whether a folder of that name may exist yet."""

    name: str
    made: bool = False


def _retrieved(future: asyncio.Future[object]) -> None:
    if not future.cancelled():
        future.exception()  # read, so a dropped error is never reported as lost


class LeaseEnded(RuntimeError):
    """A call into a workspace's service after its lease was over: refused, never run."""


class _Held:
    """A session's service as one lease hands it out.

    Each call of one of its public methods is counted while it runs, from whatever thread
    makes it (a ``threading.Lock`` guards the count: it is touched by worker threads and
    the loop alike, never across the call itself). ``end`` - on the loop - stops any new
    call from starting and waits for those running; the last of them wakes it through
    ``call_soon_threadsafe``, so no asyncio primitive is ever touched from a thread.
    By name it offers the service's public methods only, each wrapped (no attribute, no
    private method, no ``__wrapped__``); it is a guard for the routes, which use nothing
    else, not a sandbox: the service itself stays in a slot of its own.

    Not shielded from anyio: ``end`` catches each cancellation and waits again, so a task
    inside a cancelled anyio scope that is also natively cancelled while the thread works
    goes round once per turn of the loop until the thread is done - correct, but busy. The
    public routes run in no such scope (their thread is awaited under Starlette's shield).
    """

    __slots__ = ("_calls", "_guard", "_idle", "_loop", "_over", "_service")

    def __init__(self, service: WorkflowService, loop: asyncio.AbstractEventLoop) -> None:
        self._service = service
        self._loop = loop
        self._guard = Lock()
        self._calls = 0
        self._over = False
        self._idle = asyncio.Event()

    def __getattr__(self, name: str) -> Callable[..., object]:
        method = None if name.startswith("_") else getattr(self._service, name, None)
        if not callable(method):
            raise AttributeError(f"a leased workspace service offers its methods only: {name}")

        def held(*args: object, **kwargs: object) -> object:
            with self._guard:
                if self._over:
                    raise LeaseEnded("the workspace's lease is over")
                self._calls += 1
            try:
                return method(*args, **kwargs)
            finally:
                with self._guard:
                    self._calls -= 1
                    last = self._over and self._calls == 0
                if last:
                    with contextlib.suppress(RuntimeError):  # the loop is already closed
                        self._loop.call_soon_threadsafe(self._idle.set)

        return held

    def running(self) -> int:
        with self._guard:
            return self._calls

    async def end(self) -> None:
        """No call starts from now on; return once none is running. A cancellation that
        arrives meanwhile is raised after that, never before: the thread's work, not the
        request, decides when the workspace is free."""
        with self._guard:
            self._over = True
        cancelled = False
        while self.running():
            try:
                await self._idle.wait()
            except asyncio.CancelledError:
                cancelled = True
        if cancelled:
            raise asyncio.CancelledError


async def _in_thread[T](work: Callable[[], T]) -> T:
    """``work`` in the threadpool, waited for to its end however this task is cancelled.

    ``run_in_threadpool`` alone shields the thread from anyio's cancellation only: a plain
    ``Task.cancel`` or an ``asyncio.timeout`` ends the await at once while the thread goes
    on with the work, and so does cancelling the task that awaits it - as the event loop's
    own shutdown does to every task. So what is waited for is the work itself: ``outcome``,
    which only the thread settles. Its task ending first means either that the thread has
    the work, and is waited for, or that it never took it, and then never will
    (``outcome.cancel`` succeeds only before ``set_running_or_notify_cancel``). A
    cancellation that arrived meanwhile is raised once the work is over, its result or
    error dropped: the caller accounts for the work from its own records.
    """
    outcome: concurrent.futures.Future[T] = concurrent.futures.Future()

    def run() -> None:
        if not outcome.set_running_or_notify_cancel():
            return  # given up before it began: it never runs
        try:
            result = work()
        except BaseException as error:  # noqa: BLE001 - handed to the awaiting task, not lost
            outcome.set_exception(error)
        else:
            outcome.set_result(result)

    worker = asyncio.ensure_future(run_in_threadpool(run))
    finished = asyncio.wrap_future(outcome)
    finished.add_done_callback(_retrieved)
    cancelled = False
    while not outcome.done():
        if worker.done() and outcome.cancel():
            break  # its task ended before the thread took the work: it never will
        try:
            await asyncio.wait(
                (finished,) if worker.done() else (finished, worker),
                return_when=asyncio.FIRST_COMPLETED,
            )
        except asyncio.CancelledError:
            cancelled = True
    if cancelled or outcome.cancelled():
        raise asyncio.CancelledError
    return outcome.result()


# --- the registry -------------------------------------------------------------------------------


class Sessions:
    """This process's public sessions. Made and stopped with the application."""

    def __init__(
        self,
        root: WorkspaceRoot,
        limits: Limits | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.root = root
        self.limits = limits or Limits()
        self._clock = clock
        self._mutex = Lock()
        self._sessions: dict[bytes, Session] = {}
        #: Folders whose session is gone but which are still on disk: they hold capacity.
        self._pending: set[str] = set()
        #: Folders being made: each is a reservation too, until registered or pending.
        self._making: set[str] = set()
        self._removing: set[str] = set()
        self._reported: set[str] = set()
        self._reserved = 0
        self._reserved_by: dict[bytes, int] = {}
        self._creations: OrderedDict[bytes, _Bucket] = OrderedDict()
        #: Client addresses are kept only as a keyed hash, with a key that dies with the process.
        self._client_key = secrets.token_bytes(32)
        self._slots: asyncio.Semaphore | None = None
        self._slot_waiters = 0
        #: The copy read without a session, once somebody has asked for it, and its places.
        self._shared: WorkflowService | None = None
        self._shared_lock: asyncio.Lock | None = None
        self._shared_slots: asyncio.Semaphore | None = None
        self._shared_waiters = 0
        self._reconciled = False
        self._reconcile_lock: asyncio.Lock | None = None
        self._sweeper: asyncio.Task[None] | None = None
        self._root_ok: bool | None = None
        self._closed = False
        #: Set on the loop whenever a lease ends: what ``stop`` waits on.
        self._released: asyncio.Event | None = None

    @classmethod
    def production(cls) -> Sessions:
        """The deployed demo's registry: ``public_storage.ROOT``, the default limits."""
        return cls(WorkspaceRoot())

    # --- lifecycle --------------------------------------------------------------------------

    async def start(self) -> None:
        """Make the loop-bound primitives, clean up after a restart, and start the sweeper."""
        self._slots = asyncio.Semaphore(self.limits.db_slots)
        self._shared_lock = asyncio.Lock()
        self._shared_slots = asyncio.Semaphore(self.limits.shared_slots)
        self._reconcile_lock = asyncio.Lock()
        self._released = asyncio.Event()
        with contextlib.suppress(PublicError):
            await self._ensure_root()  # unavailable now: refused per request until it is
        self._sweeper = asyncio.create_task(self._sweep_forever(), name="public-v2-sweeper")

    async def stop(self) -> None:
        """Register and lease no more, wait for the leases held to end, then remove every
        workspace no lease holds.

        A held lease ends once its route's calls into the workspace have (``_Held.end``):
        however its request was cancelled, the thread is waited for before its folder is
        touched. A lease waiting for its turn is refused when it gets it. The wait lasts
        ``drain_seconds`` at most: a workspace still held then is left in place, never
        removed under a thread - the next start's reconciliation removes it. A ``stop``
        itself cancelled removes nothing more.
        """
        with self._mutex:
            self._closed = True
        if self._sweeper is not None:
            self._sweeper.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._sweeper
            self._sweeper = None
        released = self._released
        if released is not None:
            try:
                async with asyncio.timeout(self.limits.drain_seconds):
                    while True:
                        released.clear()
                        with self._mutex:
                            if not any(s.refs for s in self._sessions.values()):
                                break
                        await released.wait()
            except TimeoutError:
                with self._mutex:
                    held = sum(1 for s in self._sessions.values() if s.refs)
                logger.warning(
                    "%d public workspace(s) still in use at shutdown were left in place", held
                )
        with self._mutex:
            for session in [s for s in self._sessions.values() if s.refs == 0]:
                session.revoked = True
                self._retire(session)
        await self._remove_pending()

    async def _sweep_forever(self) -> None:
        while True:
            await asyncio.sleep(self.limits.sweep_seconds)
            try:
                await self.sweep()
            except Exception:  # the sweeper must outlive one failed pass
                logger.exception("a public workspace sweep failed")

    # --- the root ---------------------------------------------------------------------------

    def ready(self) -> bool:
        """Whether the root can hold workspaces now (readiness). Logs a change, not every poll."""
        try:
            self.root.check()  # I/O: outside the mutex
        except (StorageUnavailable, OSError) as error:
            reason = str(error) if isinstance(error, StorageUnavailable) else "an I/O error"
            ok = False
        else:
            ok = True
        with self._mutex:
            was, self._root_ok = self._root_ok, ok
        if not ok and was is not False:
            logger.error("public V2 workspace storage is unavailable: %s", reason)
        elif ok and was is False:
            logger.warning("public V2 workspace storage is available again")
        return ok

    async def _ensure_root(self) -> None:
        """The root checked, and - once, before the first workspace - the restart cleaned up."""
        if not await run_in_threadpool(self.ready):
            raise storage_unavailable()
        if self._reconciled:
            return
        assert self._reconcile_lock is not None, "start() was not called"
        async with self._reconcile_lock:
            if self._reconciled:
                return
            try:
                stale = await run_in_threadpool(self.root.stale)
            except (StorageUnavailable, OSError):
                raise storage_unavailable() from None
            with self._mutex:
                live = {s.workspace for s in self._sessions.values()} | self._making
                self._pending.update(name for name in stale if name not in live)
            if stale:
                logger.warning("removing %d public workspace(s) left from before", len(stale))
            await self._remove_pending()
            self._reconciled = True

    # --- opening and closing ----------------------------------------------------------------

    def _client(self, address: str) -> bytes:
        return hmac.digest(self._client_key, address.encode("utf-8", "surrogateescape"), "sha256")

    def _find(self, token: str | None) -> Session | None:
        """The session of a well-formed token, if the registry holds one. Call under the mutex."""
        if token is None or not _TOKEN.fullmatch(token):
            return None
        return self._sessions.get(_digest(token))

    def _held(self) -> int:
        """Workspaces that exist or are being made: what the capacity counts."""
        return len(self._sessions) + len(self._pending) + self._reserved

    async def open(self, token: str | None, client: str) -> Opened:
        """Keep the caller's usable session, or make a new one; never someone else's.

        A token that is missing, malformed, unknown, revoked or expired makes a new
        session: this is the one place that does.
        """
        now = self._clock()
        limits = self.limits
        with self._mutex:
            found = self._find(token)
            if found is not None and found.usable(now, limits):
                found.last_active = now
                idle, absolute = found.seconds_left(now, limits)
                return Opened(None, idle, absolute)
            who = self._client(client)
            bucket = self._creations.pop(who, None) or _Bucket(limits.creations, now)
            self._creations[who] = bucket
            while len(self._creations) > MAX_TRACKED_CLIENTS:
                self._creations.popitem(last=False)
            if wait := bucket.take(now):
                raise rate_limited(wait)
        await self._make_room(now)
        making = _Making(new_name())
        with self._mutex:
            if self._closed:
                raise storage_unavailable()
            if self._held() >= limits.max_sessions:
                raise session_capacity(self._retry_after(now))
            mine = sum(
                1 for s in self._sessions.values() if s.client == who and s.usable(now, limits)
            )
            if mine + self._reserved_by.get(who, 0) >= limits.max_sessions_per_client:
                raise session_capacity(self._retry_after(now))
            self._reserved += 1
            self._reserved_by[who] = self._reserved_by.get(who, 0) + 1
            self._making.add(making.name)
        try:
            return await self._make(making, who)
        finally:
            with self._mutex:
                self._reserved -= 1
                left = self._reserved_by[who] - 1
                if left:
                    self._reserved_by[who] = left
                else:
                    del self._reserved_by[who]

    async def _make(self, making: _Making, who: bytes) -> Opened:
        """The new session, registered; or else whatever this attempt made, accounted for.

        On any error or cancellation, from the root check to the registration, a folder
        that may have been made goes from ``_making`` to ``_pending`` in one step under the
        mutex - so it is counted throughout - and is then removed, or stays pending (and
        counted) for the sweeper if it cannot be. Only then is the error raised.
        """
        limits = self.limits
        try:
            await self._ensure_root()
            async with self._slot(asyncio.get_running_loop().time() + limits.lock_wait_seconds):
                service = await _in_thread(functools.partial(self._new_workspace, making))
            token = secrets.token_urlsafe(32)
            now = self._clock()
            session = Session(
                digest=_digest(token),
                workspace=making.name,
                service=service,
                client=who,
                created=now,
                last_active=now,
                writes=_Bucket(limits.writes, now),
            )
            idle, absolute = session.seconds_left(now, limits)
            with self._mutex:
                if self._closed:
                    raise storage_unavailable()
                self._making.discard(making.name)
                self._sessions[session.digest] = session
            return Opened(token, idle, absolute)
        except BaseException as error:
            with self._mutex:
                self._making.discard(making.name)
                if making.made:
                    self._pending.add(making.name)
            if making.made:
                await self._remove([making.name])
            if isinstance(error, (StoreError, OSError)):
                logger.error("a public workspace could not be made (%s)", type(error).__name__)
            if isinstance(error, (StorageUnavailable, StoreError, OSError)):
                raise storage_unavailable() from None
            raise

    def _new_workspace(self, making: _Making) -> WorkflowService:
        """The folder, its database and the seeded scenario. In a thread.

        ``making.made`` is set before the folder is asked for, and cleared only when
        ``create`` says it left nothing: whatever is raised after, a folder may exist.
        """
        making.made = True
        try:
            self.root.create(making.name)
        except StorageUnavailable:
            making.made = False
            raise
        store = Store(
            self.root.database(making.name), profile=public_profile(self.limits.max_pages)
        )
        service = WorkflowService(store)
        service.ensure_scenario()
        return service

    async def revoke(self, token: str | None) -> None:
        """End the caller's session now. Its folder goes once no request holds it."""
        with self._mutex:
            found = self._find(token)
            if found is None:
                return
            found.revoked = True
            if found.refs == 0:
                self._retire(found)
        await self._remove_pending()

    def _retry_after(self, now: float) -> int:
        """Seconds until the soonest session could expire, at least 1, at most a minute."""
        deadlines = [
            min(s.last_active + self.limits.idle_seconds, s.created + self.limits.absolute_seconds)
            for s in self._sessions.values()
        ]
        soonest = min(deadlines, default=now + 60) - now
        return max(1, min(60, math.ceil(soonest)))

    # --- leases -----------------------------------------------------------------------------

    def _authorised(self, token: str | None, now: float) -> Session:
        """The token's usable session, or the precise refusal. Call under the mutex."""
        if token is None:
            raise session_required()
        session = self._find(token)
        if session is None or session.revoked:
            raise session_invalid()
        if session.expired(now, self.limits):
            raise session_expired()
        return session

    @contextlib.asynccontextmanager
    async def lease(self, token: str | None, *, write: bool) -> AsyncIterator[WorkflowService]:
        """The service of the token's workspace, held for the body of the ``async with`` and
        for as long after as a call into it, from any thread, is still running (``_Held``).

        What it gives is a ``_Held``, typed as the service on purpose (``cast``): the routes
        (``workflow_api.Service``) call its methods and nothing else; an attribute read
        through it fails at once, as an ``AttributeError``."""
        assert self._slots is not None, "start() was not called"
        loop = asyncio.get_running_loop()
        deadline = loop.time() + self.limits.lock_wait_seconds
        now = self._clock()
        with self._mutex:
            if self._closed:
                raise storage_unavailable()
            session = self._authorised(token, now)
            if write and (wait := session.writes.take(now)):
                raise rate_limited(wait)
            if session.lock.locked() and session.waiters >= self.limits.max_waiters_per_workspace:
                raise workspace_busy()
            session.last_active = now
            session.refs += 1
            session.waiters += 1
        try:
            try:
                async with asyncio.timeout_at(deadline):
                    await session.lock.acquire()
            except TimeoutError:
                raise workspace_busy() from None
            finally:
                with self._mutex:
                    session.waiters -= 1
            try:
                async with self._slot(deadline):
                    with self._mutex:
                        if self._closed:  # stopped while this request waited
                            raise storage_unavailable()
                        # Revoked, or past its absolute lifetime, while this request waited.
                        if not session.usable(self._clock(), self.limits):
                            raise session_invalid() if session.revoked else session_expired()
                    held = _Held(session.service, loop)
                    try:
                        # The service's methods, each call counted: all a route uses.
                        yield cast(WorkflowService, held)
                    finally:
                        # Before the slot, the lock and the reference: the thread's calls.
                        await held.end()
            finally:
                session.lock.release()
        finally:
            with self._mutex:
                session.refs -= 1
                # Revoked or expired while held: out of the registry now; the sweeper (or the
                # next capacity check) removes its folder.
                if (
                    session.refs == 0
                    and self._sessions.get(session.digest) is session
                    and not session.usable(self._clock(), self.limits)
                ):
                    self._retire(session)
            if self._released is not None:
                self._released.set()  # for a stop waiting on held leases

    def check(self, token: str | None) -> None:
        """Pass a usable session, or raise its precise refusal; nothing is renewed by it."""
        with self._mutex:
            self._authorised(token, self._clock())

    @contextlib.asynccontextmanager
    async def read_shared(self) -> AsyncIterator[WorkflowService]:
        """The shared copy's service, for one request that reads: no session is asked for, made,
        held or renewed. A place among its readers, waited for as a database slot is (503 past
        the bounds), is kept until the route's thread is done, as a lease's is (``_Held``)."""
        slots, lock = self._shared_slots, self._shared_lock
        assert slots is not None and lock is not None, "start() was not called"
        loop = asyncio.get_running_loop()
        with self._mutex:
            if self._closed:
                raise storage_unavailable()
            if slots.locked() and self._shared_waiters >= self.limits.max_shared_waiters:
                raise db_capacity()
            self._shared_waiters += 1
        try:
            async with asyncio.timeout(self.limits.lock_wait_seconds):
                await slots.acquire()
        except TimeoutError:
            raise db_capacity() from None
        finally:
            with self._mutex:
                self._shared_waiters -= 1
        try:
            async with lock:
                if self._shared is None:
                    profile = public_profile(self.limits.max_pages)
                    self._shared = await _in_thread(functools.partial(shared_scenario, profile))
            held = _Held(self._shared, loop)
            try:
                yield cast(WorkflowService, held)
            finally:
                await held.end()
        finally:
            slots.release()

    @contextlib.asynccontextmanager
    async def _slot(self, deadline: float) -> AsyncIterator[None]:
        """One of the global database slots, waited for until ``deadline`` at most."""
        slots = self._slots
        assert slots is not None, "start() was not called"
        with self._mutex:
            if slots.locked() and self._slot_waiters >= self.limits.max_db_waiters:
                raise db_capacity()
            self._slot_waiters += 1
        try:
            try:
                async with asyncio.timeout_at(deadline):
                    await slots.acquire()
            except TimeoutError:
                raise db_capacity() from None
        finally:
            with self._mutex:
                self._slot_waiters -= 1
        try:
            yield
        finally:
            slots.release()

    # --- reclaiming -------------------------------------------------------------------------

    def _retire(self, session: Session) -> None:
        """Out of the dictionary, its folder pending removal. Call under the mutex, refs 0."""
        assert session.refs == 0
        del self._sessions[session.digest]
        self._pending.add(session.workspace)

    def _reap(self, now: float) -> None:
        """Retire every ended session no request holds. Call under the mutex."""
        for session in [s for s in self._sessions.values() if s.refs == 0]:
            if not session.usable(now, self.limits):
                self._retire(session)

    async def _make_room(self, now: float) -> None:
        """Before refusing for capacity: reclaim what has ended. A live session is never touched."""
        with self._mutex:
            if self._held() < self.limits.max_sessions:
                return
            self._reap(now)
        await self._remove_pending()

    async def sweep(self) -> int:
        """Retire ended sessions no request holds and remove their folders; how many went."""
        with self._mutex:
            self._reap(self._clock())
        return await self._remove_pending()

    async def _remove_pending(self) -> int:
        with self._mutex:
            names = sorted(self._pending)
        return await self._remove(names)

    async def _remove(self, names: list[str]) -> int:
        """Remove these pending folders, each in a thread waited for to its end; how many went.

        A name no longer pending, or being removed by another pass, is skipped; one that
        cannot be removed stays pending, counted, and is logged once.
        """
        with self._mutex:
            names = [n for n in names if n in self._pending and n not in self._removing]
            self._removing.update(names)
        removed = 0
        try:
            for name in names:
                if await _in_thread(functools.partial(self._remove_one, name)):
                    removed += 1
        finally:
            with self._mutex:
                self._removing.difference_update(names)
        return removed

    def _remove_one(self, name: str) -> bool:
        """Remove one pending folder and settle its books, both in the thread: a caller
        cancelled meanwhile cannot lose the outcome. Whether it is gone."""
        try:
            gone = self.root.remove(name)
        except (StorageUnavailable, OSError, ValueError) as error:
            gone, reason = False, type(error).__name__
        else:
            reason = "unexpected content"
        with self._mutex:
            if gone:
                self._pending.discard(name)
                self._reported.discard(name)
                report = False
            else:
                report = name not in self._reported
                self._reported.add(name)
        if report:
            logger.error("a public workspace could not be removed (%s)", reason)
        return gone

    # --- for readiness and tests ------------------------------------------------------------

    def counts(self) -> dict[str, int]:
        """How many sessions, folders being made or pending removal, reservations and slot
        waiters there are."""
        with self._mutex:
            return {
                "sessions": len(self._sessions),
                "making": len(self._making),
                "pending": len(self._pending),
                "reserved": self._reserved,
                "slot_waiters": self._slot_waiters,
            }
