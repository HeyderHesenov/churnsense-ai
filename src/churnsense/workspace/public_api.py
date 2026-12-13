"""The public V2 API: a visitor's anonymous session, and the workflow on that visitor's workspace.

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
under ``/api/v2/workflow``, each behind the gate and a session lease
(``churnsense.workspace.public_sessions.Sessions.lease``): the route runs on the service
of the caller's own workspace, held for exactly the route's work. The routes are plain
``def`` functions run in a worker thread, and a thread is not stopped by its request's
cancellation: the lease lasts until the thread's calls into the workspace are over, never
only until the request is (``public_sessions._Held``). A request with no usable session
gets 401 and touches no workspace; nothing in a request selects one.

**Not here yet.** No Data Hub upload and no Workbench read: those are later stages.

**Lifecycle.** ``lifecycle`` makes the registry when the application starts and stops it
when it stops (``churnsense.api.main``); ``storage_ready`` is the readiness check's part.
Without a running registry every route here answers 503 ``storage_unavailable``.

Refusals are ``ErrorResponse`` bodies with stable codes: ``session_required``,
``session_invalid``, ``session_expired`` (401), ``rate_limited`` (429),
``workspace_busy`` (409), ``session_capacity_exceeded``, ``db_capacity_exceeded``,
``storage_unavailable`` (503) and ``workspace_full`` (507).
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
from churnsense.workspace import public_gate, workflow_api
from churnsense.workspace.public_sessions import (
    COOKIE,
    PublicError,
    Sessions,
    storage_unavailable,
)
from churnsense.workspace.workflow import WorkflowError
from churnsense.workspace.workflow_store import StorageBusy, StorageFull, StoreError

logger = logging.getLogger(__name__)

PREFIX: Final = "/api/v2"
SESSION_PATH: Final = f"{PREFIX}/session"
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
    """Keep the caller's session (200), or start a new one with its own workspace (201)."""
    sessions = _sessions(request)
    opened = await sessions.open(request.cookies.get(COOKIE), _client(request))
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


async def _lease(request: Request) -> AsyncIterator[None]:
    """Hold the caller's workspace for the route's work, and bind its service to the request:
    the service as the lease hands it out, every call into it counted until the call returns."""
    write = request.method not in middleware.SAFE_METHODS
    async with _sessions(request).lease(request.cookies.get(COOKIE), write=write) as service:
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
workflow_router.include_router(workflow_api.routes)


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
    app.include_router(session_router)
    app.include_router(workflow_router, prefix=PREFIX)
    # Its whole-table reads spend the per-client ``query`` budget, as they do locally.
    middleware.add_local_paths(app, queries=workflow_api.QUERY_PATHS)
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
    "SESSION_PATH",
    "PublicError",
    "PublicSession",
    "install",
    "installed",
    "lifecycle",
    "storage_ready",
]
