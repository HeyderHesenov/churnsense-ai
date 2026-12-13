"""Shared pieces of the public V2 session tests: a root that passes for the dedicated tmpfs,
a clock the test moves, and an application wired as ``churnsense.api.main`` wires it.

The root is an ordinary folder under the test's ``tmp_path``. It passes
``WorkspaceRoot.check`` only because the test hands it a mount table, as a Python
argument, in which that folder is a tmpfs mounted at itself: production reads
``/proc/self/mountinfo`` and nothing a test or an environment variable sets changes that.
"""

from __future__ import annotations

import dataclasses
import os
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI

from churnsense.api import main as api_main
from churnsense.api import middleware
from churnsense.config import Config, Deployment, load_config
from churnsense.workspace import public_api, public_gate
from churnsense.workspace.public_sessions import Limits, Sessions
from churnsense.workspace.public_storage import WorkspaceRoot, new_name

HOST = "testserver"
ORIGIN = f"https://{HOST}"
TMPFS_OPTIONS = "rw,nosuid,nodev,noexec,relatime"


def escape(path: str) -> str:
    """A path as the kernel writes it in mountinfo: space, tab, newline and ``\\`` escaped."""
    return "".join(f"\\{ord(c):03o}" if c in " \t\n\\" else c for c in path)


def mount_line(path: Path, *, fstype: str = "tmpfs", options: str = TMPFS_OPTIONS) -> str:
    """One mountinfo line mounting ``fstype`` at ``path``, on the device ``path`` is on."""
    info = path.stat()
    major, minor = os.major(info.st_dev), os.minor(info.st_dev)
    return (
        f"812 29 {major}:{minor} / {escape(str(path))} {options} shared:412 - "
        f"{fstype} tmpfs rw,size=131072k,mode=700,uid={os.geteuid()}\n"
    )


def base_mounts() -> str:
    return (
        "29 1 0:26 / / rw,relatime shared:1 - overlay overlay rw,lowerdir=/x\n"
        "30 29 0:28 / /proc rw,nosuid,nodev,noexec,relatime shared:2 - proc proc rw\n"
    )


def make_root(tmp_path: Path, name: str = "run-churnsense-v2") -> Path:
    """An owner-only folder at a canonical path, for a root."""
    root = Path(os.path.realpath(tmp_path)) / name
    root.mkdir(mode=0o700)
    root.chmod(0o700)
    return root


def made(root: WorkspaceRoot) -> str:
    """A workspace folder made in ``root`` under a new name: the name."""
    name = new_name()
    root.create(name)
    return name


def tmpfs_root(tmp_path: Path, name: str = "run-churnsense-v2") -> WorkspaceRoot:
    """A ``WorkspaceRoot`` the check accepts: the folder, and a mount table naming it a tmpfs."""
    root = make_root(tmp_path, name)
    table = base_mounts() + mount_line(root)
    return WorkspaceRoot(root, mountinfo=lambda: table)


class Clock:
    """A monotonic clock that moves only when the test moves it."""

    def __init__(self, start: float = 1_000.0) -> None:
        self.now = start

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def public_config() -> Config:
    """The configuration that opens the public gate: public_demo, synthetic, public_synthetic."""
    return dataclasses.replace(
        load_config(),
        deployment=Deployment(
            mode="public_demo", customer_records="synthetic", v2="public_synthetic"
        ),
    )


def open_gate(monkeypatch, cfg: Config | None = None) -> Config:
    """Make the gate's request-time check read ``cfg`` (the public configuration)."""
    cfg = cfg or public_config()
    monkeypatch.setattr(public_gate, "load_config", lambda: cfg)
    return cfg


def build_app(cfg: Config, factory: Callable[[], Sessions]) -> FastAPI:
    """An application with the public API, wired as ``churnsense.api.main``: the same layers
    in the same order, the same exception handlers, the public routes installed by the gate."""
    app = FastAPI(lifespan=public_api.lifecycle)
    app.add_middleware(middleware.RateLimit)
    app.add_middleware(middleware.BodySizeLimit)
    app.add_middleware(middleware.TrustedHosts, allowed_hosts=[HOST])
    app.add_middleware(middleware.LoopbackOnly, trusted_proxies=[])
    app.add_middleware(middleware.SecurityHeaders)
    for exc, handler in api_main.app.exception_handlers.items():
        app.add_exception_handler(exc, handler)
    assert public_api.install(app, cfg, factory=factory)
    return app


def factory_for(root: WorkspaceRoot, limits: Limits | None = None, clock=None):
    """A registry factory, and the list of every registry it made (one per app start)."""
    made: list[Sessions] = []

    def make() -> Sessions:
        sessions = Sessions(root, limits, clock) if clock else Sessions(root, limits)
        made.append(sessions)
        return sessions

    return make, made


def client(app: FastAPI, address: str = "127.0.0.1") -> httpx.AsyncClient:
    """A browser-like client over HTTPS: it keeps cookies and sends a same-origin Origin."""
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app, client=(address, 50_000)),
        base_url=ORIGIN,
        headers={"Origin": ORIGIN, "Sec-Fetch-Site": "same-origin"},
    )


@asynccontextmanager
async def running(app: FastAPI) -> AsyncIterator[FastAPI]:
    async with app.router.lifespan_context(app):
        yield app
