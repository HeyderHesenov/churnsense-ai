"""The public V2 API: a visitor's anonymous session, the workflow on that visitor's workspace,
and the stateless reads and checks that need neither.

**Behind the public gate only.** ``install`` adds these routes only where the public
synthetic V2 gate is open (``churnsense.workspace.public_gate``: ``deployment.v2:
public_synthetic`` beside ``public_demo`` and ``synthetic``) - no environment variable
opens it, and the local preview's switches neither need nor reach it. Every route checks
the gate again on every request, so a route mounted by hand stays 404 where it is shut.
The local preview's own routes are never added here: they stay local-only.

**The session.** ``POST /api/v2/session`` keeps the caller's usable session (200) or makes
a new one (201) and sets its cookie: ``__Host-churnsense-v2``, ``Secure``, ``HttpOnly``,
``SameSite=Strict``, ``Path=/``, no ``Domain``, ``Max-Age`` the absolute lifetime. The
body says only that a session is active and how long it has; it never carries the token,
a workspace name or a path. ``DELETE /api/v2/session`` ends it and clears the cookie.

**The workflow.** Every route of ``churnsense.workspace.workflow_api.routes`` is served
under ``/api/v2/workflow``, with the public status
(``workflow_api.public_status_routes``: anonymous session, a workspace per session, no
tenant model), each behind the gate and a session lease
(``churnsense.workspace.public_sessions.Sessions.lease``): the route runs on the service
of the caller's own workspace, held for exactly the route's work. The routes are plain
``def`` functions run in a worker thread, and a thread is not stopped by its request's
cancellation: the lease lasts until the thread's calls into the workspace are over, never
only until the request is (``public_sessions._Held``). A request with no usable session
gets 401 and touches no workspace; nothing in a request selects one.

**Reading without a workspace.** A read that says ``X-ChurnSense-Workspace: shared`` and
carries no session cookie is answered from the one read-only copy of the starting scenario
(``Sessions.read_shared``); the status says so (``workspace``). Only a page that knows the
copy asks for it: without the header a request with no session gets its 401 as ever, so a
page that does not know the copy can never show it to somebody whose own work has just
expired. A cookie always wins: it is answered by its own workspace or refused, never by the
copy. A page that shows the copy opens the session, by the same header, before its first
change: a visitor whose session has ended is told so (401) instead of being given another,
and one with a live session, opened in another tab, is told that (``created`` is false). A
change that itself carries the header is never made: 401 without a session, and otherwise 409
``workspace_opened``, since the page shows something else than what it would change.

**The Workbench reads.** ``GET /api/v2/portfolio/summary``, ``/api/v2/accounts`` and
``/api/v2/accounts/{account_id}`` (``churnsense.workspace.workbench_api.routes``), behind
the gate on every request and nothing else: each generates the documented synthetic book
for itself and discards it with the response, so there is no visitor state to keep apart
and no session or lease is asked for, made or held. Each spends the caller's ``query``
budget, the account path included (``middleware.add_local_paths``, ``query_prefixes``).

**The forecast.** The four reads under ``/api/v2/forecast`` (``forecast_api.routes``) are added
on the same terms only where ``deployment.v2_forecast`` shows them.

**The Data Hub check.** ``POST /api/v2/imports/preview``
(``churnsense.workspace.api.routes``), behind the gate on every request: a CSV is read
in memory, checked and answered, and then gone - not stored, not imported, not written
to any database, not given to the Workbench; only counts are logged, never a value. It
needs no session and makes no workspace. The path takes the upload body limit and spends the ``batch`` budget, and
the check holds one of the service's shared batch slots, as V1's batch scoring does.
It is for synthetic or test files; it cannot tell whether a file holds real customer data.
``POST /api/v2/imports/files`` (``churnsense.workspace.data_files.api``) checks up to seven files
together on the same terms, and ``GET /api/v2/imports/example`` reads the ready answer for the
seven example files where the generated history is shown.

**Lifecycle.** ``lifecycle`` makes the registry when the application starts and stops it
when it stops (``churnsense.api.main``); ``storage_ready`` is the readiness check's part.
Without a running registry every route here answers 503 ``storage_unavailable``.

Refusals are ``ErrorResponse`` bodies with stable codes: ``session_required``,
``session_invalid``, ``session_expired`` (401), ``rate_limited`` (429),
``workspace_busy``, ``workspace_opened`` (409), ``session_capacity_exceeded``,
``db_capacity_exceeded``, ``storage_unavailable`` (503) and ``workspace_full`` (507).
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from typing import Final, Literal

from fastapi import APIRouter, Depends, FastAPI, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict

from churnsense.api import middleware
from churnsense.api.schemas import ErrorResponse
from churnsense.config import Config
from churnsense.workspace import (
    accounts,
    forecast_api,
    public_gate,
    workbench_api,
    workflow_api,
)
from churnsense.workspace import api as data_hub_api
from churnsense.workspace.data_files import api as data_files_api
from churnsense.workspace.public_sessions import (
    COOKIE,
    PublicError,
    Sessions,
    storage_unavailable,
    workspace_opened,
)
from churnsense.workspace.workflow import WorkflowError
from churnsense.workspace.workflow_store import StorageBusy, StorageFull, StoreError

logger = logging.getLogger(__name__)

PREFIX: Final = "/api/v2"
SESSION_PATH: Final = f"{PREFIX}/session"
#: How a page says that it reads, or shows, the shared copy: this header with this value.
SHARED_HEADER: Final = "x-churnsense-workspace"
SHARED: Final = "shared"
#: ``app.state`` attributes: the factory ``install`` registers, and the running registry.
_FACTORY: Final = "public_v2_sessions_factory"
_RUNNING: Final = "public_v2_sessions"

_SESSION_ERRORS: Final = {status: {"model": ErrorResponse} for status in (403, 404, 429, 503)}


class PublicSession(BaseModel):
    """The caller's demo session: active, and how long it lasts. Nothing that identifies it."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    status: Literal["active"]
    created: bool
    idle_seconds_left: int
    seconds_left: int


def _sessions(request: Request) -> Sessions:
    """The application's running registry; without one, nothing here is served."""
    running = getattr(request.app.state, _RUNNING, None)
    if not isinstance(running, Sessions):
        raise storage_unavailable()
    return running


def _client(request: Request) -> str:
    """Whose creation budget a request spends: the visitor's address, as the layers resolved it
    (a trusted proxy's ``X-Forwarded-For``, else the peer), keyed as every budget is."""
    peer = request.client.host if request.client else ""
    return middleware.client_key(peer)


# --- the session --------------------------------------------------------------------------------

session_router = APIRouter(
    prefix=PREFIX, tags=["v2 public session"], dependencies=[Depends(public_gate.require)]
)


@session_router.post(
    "/session",
    response_model=PublicSession,
    responses={201: {"model": PublicSession}, **_SESSION_ERRORS},
)
async def open_session(request: Request, response: Response) -> PublicSession:
    """Keep the caller's session (200), or start a new one with its own workspace (201).

    A page that shows the shared copy says so by its header, and is not given a new session in
    place of one that has ended: that is refused (401), for the visitor to be told."""
    sessions, token = _sessions(request), request.cookies.get(COOKIE)
    if _shared(request) and token is not None:
        sessions.check(token)
    opened = await sessions.open(token, _client(request))
    if opened.token is not None:
        response.status_code = 201
        response.set_cookie(
            COOKIE,
            opened.token,
            max_age=int(sessions.limits.absolute_seconds),
            path="/",
            secure=True,
            httponly=True,
            samesite="strict",
        )
    return PublicSession(
        status="active",
        created=opened.token is not None,
        idle_seconds_left=opened.idle_seconds_left,
        seconds_left=opened.seconds_left,
    )


@session_router.delete("/session", status_code=204, responses=_SESSION_ERRORS)
async def close_session(request: Request) -> Response:
    """End the caller's session, if it has one, and clear its cookie."""
    await _sessions(request).revoke(request.cookies.get(COOKIE))
    response = Response(status_code=204)
    response.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="strict")
    return response


# --- the workflow, on the caller's own workspace ------------------------------------------------


def _shared(request: Request) -> bool:
    """Whether the page says that it reads, or shows, the shared copy."""
    return request.headers.get(SHARED_HEADER) == SHARED


async def _lease(request: Request) -> AsyncIterator[None]:
    """Hold the caller's workspace - or, for a read that asks for it and has no session, the
    shared copy - for the route's work, and bind its service to the request: the service as the
    lease hands it out, every call into it counted until the call returns."""
    sessions, token = _sessions(request), request.cookies.get(COOKIE)
    write = request.method not in middleware.SAFE_METHODS
    shared = _shared(request)
    if shared and write:
        sessions.check(token)
        raise workspace_opened()
    reading = shared and token is None
    held = sessions.read_shared() if reading else sessions.lease(token, write=write)
    async with held as service:
        workflow_api.bind(request, lambda: service)
        yield


#: The workflow routes on a visitor's workspace: the gate, then the lease, on every request.
#: ``scope="function"``: the lease ends when the route's work does, before the response is
#: sent, so a slow reader never holds a workspace; and never before the route's thread is done
#: with the workspace, even when the request is cancelled first.
workflow_router = APIRouter(
    tags=["v2 public workflow"],
    dependencies=[Depends(public_gate.require), Depends(_lease, scope="function")],
)
workflow_router.include_router(workflow_api.public_status_routes)
workflow_router.include_router(workflow_api.routes)


# --- the stateless reads and checks: the gate on every request, no session, no lease ------------

#: Paths whose whole-dataset reads spend the ``query`` budget: the summary and the list
#: exactly, and every account under the list's path (``QUERY_PREFIXES``).
QUERY_PATHS: Final = frozenset(PREFIX + path for path in workbench_api.QUERY_PATHS)
QUERY_PREFIXES: Final = frozenset({PREFIX + workbench_api.ACCOUNTS_PATH + "/"})

#: The Workbench's reads of the synthetic accounts.
workbench_router = APIRouter(
    tags=["v2 public workbench"], dependencies=[Depends(public_gate.require)]
)
workbench_router.include_router(workbench_api.routes)
#: Those that only the generated history has: installed where it is the data shown.
history_router = APIRouter(tags=workbench_router.tags, dependencies=workbench_router.dependencies)
history_router.include_router(workbench_api.history_routes)
forecast_router = APIRouter(tags=["v2 forecast"], dependencies=workbench_router.dependencies)
forecast_router.include_router(forecast_api.routes)

#: The Data Hub's validation-only checks: of one CSV, and of up to seven together.
data_hub_router = APIRouter(
    tags=["v2 public data hub"], dependencies=[Depends(public_gate.require)]
)
data_hub_router.include_router(data_hub_api.routes)
data_hub_router.include_router(data_files_api.routes)
#: The seven example files: installed only where the generated history is shown.
example_router = APIRouter(tags=data_hub_router.tags, dependencies=data_hub_router.dependencies)
example_router.include_router(data_files_api.example_routes)


async def _storage_error(_request: Request, exc: Exception) -> JSONResponse:
    """A workspace database's failure, with a stable code: no path, no SQLite text."""
    assert isinstance(exc, StoreError)
    if isinstance(exc, StorageFull):
        return middleware.error_response(
            507,
            "Your demo workspace is full. Start a new session to begin again.",
            error="workspace_full",
        )
    if isinstance(exc, StorageBusy):
        return middleware.error_response(
            409,
            "Your workspace is busy with another request. Try again.",
            error="workspace_busy",
            headers={"Retry-After": "1"},
        )
    logger.error("a public workspace database cannot be used: %s", exc)
    return middleware.error_response(
        503, "Demo workspaces are unavailable right now.", error="storage_unavailable"
    )


# --- installation and lifecycle -----------------------------------------------------------------


def install(
    app: FastAPI,
    cfg: Config | None = None,
    *,
    factory: Callable[[], Sessions] = Sessions.production,
) -> bool:
    """Add the public routes to ``app`` if the public gate is open; whether they were added.

    ``factory`` makes the registry when the application starts (``lifecycle``): the
    deployed root and limits unless a test passes its own, as an argument.
    """
    if not public_gate.enabled(cfg):
        return False
    accounts.chosen()  # a missing or a foreign file of the history: the server does not start
    app.include_router(session_router)
    app.include_router(workflow_router, prefix=PREFIX)
    app.include_router(workbench_router, prefix=PREFIX)
    queries = workflow_api.QUERY_PATHS | QUERY_PATHS
    if accounts.history_shown():
        app.include_router(history_router, prefix=PREFIX)
        queries |= {PREFIX + path for path in workbench_api.HISTORY_QUERY_PATHS}
        app.include_router(example_router, prefix=PREFIX)
        queries |= data_files_api.QUERY_PATHS
    prefixes = QUERY_PREFIXES
    if accounts.forecast_shown():
        app.include_router(forecast_router, prefix=PREFIX)
        queries |= {PREFIX + path for path in forecast_api.QUERY_PATHS}
        prefixes |= {f"{PREFIX}{forecast_api.ACCOUNTS_PATH}/"}
    app.include_router(data_hub_router, prefix=PREFIX)
    # The workflow's whole-table reads and the Workbench's reads spend the per-client
    # ``query`` budget; the Data Hub check takes the upload limit and the ``batch`` budget.
    middleware.add_local_paths(
        app,
        uploads={data_hub_api.PREVIEW_PATH, data_files_api.FILES_PATH},
        queries=queries,
        query_prefixes=prefixes,
    )
    # The workflow's own refusals, answered as the local preview answers them.
    app.add_exception_handler(WorkflowError, workflow_api._workflow_error)
    app.add_exception_handler(StoreError, _storage_error)
    setattr(app.state, _FACTORY, factory)
    logger.info("the public V2 session API is installed under %s", PREFIX)
    return True


def installed(app: FastAPI) -> bool:
    return getattr(app.state, _FACTORY, None) is not None


@asynccontextmanager
async def lifecycle(app: FastAPI) -> AsyncIterator[None]:
    """Run the registry for the application's lifetime; nothing at all where not installed."""
    factory = getattr(app.state, _FACTORY, None)
    if factory is None:
        yield
        return
    sessions = factory()
    await sessions.start()
    setattr(app.state, _RUNNING, sessions)
    try:
        yield
    finally:
        setattr(app.state, _RUNNING, None)
        await sessions.stop()


def storage_ready(app: FastAPI) -> bool | None:
    """The readiness of public workspace storage: None where the public API is not installed."""
    if not installed(app):
        return None
    running = getattr(app.state, _RUNNING, None)
    return isinstance(running, Sessions) and running.ready()


__all__ = [
    "COOKIE",
    "PREFIX",
    "QUERY_PATHS",
    "QUERY_PREFIXES",
    "SESSION_PATH",
    "SHARED",
    "SHARED_HEADER",
    "PublicError",
    "PublicSession",
    "install",
    "installed",
    "lifecycle",
    "storage_ready",
]
