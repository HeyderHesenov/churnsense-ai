"""Serve the built front end: its page routes and its hashed assets.

Explicit routes, not a catch-all mount at ``/``: a mount there answers every
path itself, so an unknown path would get the page instead of a JSON 404 and a
wrong method would get 200 instead of 405. Each page of the single-page app has
its own route returning ``index.html``; the bundle's files are served from
``/assets`` by a name checked against a strict pattern, never a joined path.

A browser that navigates to an address no route has (a stale link, a typo) gets
the same shell with status 404, so the app can show its own Not found page;
everything else - a program's request, another method, any API, asset or docs
path - keeps the JSON 404 (``not_found_page``).

The V2 workspace's pages (``V2_PAGES``) are routed only where the public synthetic
V2 gate is open (``churnsense.workspace.public_gate``); everywhere else each is an
address no route has, answered exactly as before.

**One bundle per application, chosen with its routes.** The image holds two builds:
``frontend/dist`` (``npm run build``, the dashboard alone) and ``frontend/public-v2``
(``npm run build:public-v2``, the public V2 demo). ``install`` records which one the
application serves - the public V2 build exactly where it is given ``v2=True``, which
``churnsense.api.main`` passes only from the public gate, and the default build
everywhere else - and every page, asset, the icon, the not-found shell and readiness
(``is_built``) read that one. Nothing falls back from one to the other: a missing chosen
build is a missing build. The local V2 Preview's build (``build/v2-preview``) is no
choice here at all, and its switches select nothing.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Final

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from churnsense.config import PROJECT_ROOT
from churnsense.workspace import public_gate

#: The default Vite build: the dashboard alone, served wherever the public V2 gate is
#: shut. Module-level and read per request, so tests can point it elsewhere and a
#: rebuild needs no restart; never taken from a request.
FRONTEND_DIST: Path = PROJECT_ROOT / "frontend" / "dist"
#: The public V2 demo's build (``npm run build:public-v2``; the image copies it here),
#: served only by an application installed with the public V2 pages. Read like
#: ``FRONTEND_DIST``; never taken from a request.
PUBLIC_V2_DIST: Path = PROJECT_ROOT / "frontend" / "public-v2"

#: The two bundles an application can serve, by the name ``install`` records.
DEFAULT_BUNDLE: Final = "default"
PUBLIC_V2_BUNDLE: Final = "public-v2"
#: Where ``install`` records the application's bundle (``app.state``).
_BUNDLE_STATE: Final = "frontend_bundle"

#: The front end's pages, one route each.
PAGES: tuple[str, ...] = (
    "/",
    "/explorer",
    "/patterns",
    "/performance",
    "/explainability",
    "/customer",
    "/simulator",
    "/batch",
)

#: The V2 workspace's pages, one route each - only where the public synthetic V2 gate
#: is open. With ``V2_HISTORY_PAGES``, the same addresses as the front end's V2 routes
#: (``frontend/src/v2/routes.ts``) and the local preview's (``scripts/v2_preview.py``).
V2_PAGES: tuple[str, ...] = (
    "/v2",
    "/v2/about",
    "/v2/data-hub",
    "/v2/portfolio",
    "/v2/accounts",
    "/v2/account",
    "/v2/actions",
    "/v2/actions/task",
    "/v2/measure",
)

#: The V2 pages that show only the generated history (``deployment.v2_accounts``), routed with
#: ``V2_PAGES`` where it is shown. Beside the 500 accounts each is an address no route has.
V2_HISTORY_PAGES: tuple[str, ...] = ("/v2/cohorts",)

#: The dashboard's own pages that only the public V2 demo's build has at an address of
#: their own: there ``/`` opens the demo, so the executive overview is at ``/overview``
#: (``frontend/src/app/routes.ts``). Routed with the V2 pages, behind the same gate.
PUBLIC_V2_DASHBOARD_PAGES: tuple[str, ...] = ("/overview",)

#: A bundle file name: no separator, no leading dot, nothing a path could hide in.
_ASSET_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}")
#: The file types a build contains, with the type each is served as.
MEDIA_TYPES = {
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".svg": "image/svg+xml",
    ".png": "image/png",
}
#: Bundle files carry a content hash in their name, so they never change.
IMMUTABLE = "public, max-age=31536000, immutable"


class FrontendNotBuiltError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=404, detail="The front end has not been built. Run `make frontend`."
        )
        self.error = "frontend_not_built"


def served(app: object) -> Path | None:
    """The build ``app`` serves, as ``install`` recorded it; None where it was not installed.

    Looked up on every call, so a test's or a rebuild's folder is the one read. There is no
    default: an application that was never installed serves no build at all, and one
    installed with the public V2 pages serves none while the public gate reads shut.
    """
    chosen = getattr(getattr(app, "state", None), _BUNDLE_STATE, None)
    if chosen == PUBLIC_V2_BUNDLE:
        # The public build, while the same gate that routed the V2 pages is open: should it
        # ever read shut, nothing is served - never the default build in its place.
        return PUBLIC_V2_DIST if public_gate.enabled() else None
    if chosen == DEFAULT_BUNDLE:
        return FRONTEND_DIST
    return None


def is_built(app: object) -> bool:
    """Whether the shell of the build ``app`` serves is there: never another build's."""
    bundle = served(app)
    return bundle is not None and (bundle / "index.html").is_file()


def page(request: Request) -> FileResponse:
    """The app shell; the page itself is chosen in the browser from the path."""
    bundle = served(request.app)
    index = None if bundle is None else bundle / "index.html"
    if index is None or not index.is_file():
        raise FrontendNotBuiltError
    return FileResponse(index, media_type="text/html; charset=utf-8")


def asset(request: Request, name: str) -> FileResponse:
    """One file of the served bundle, by name only."""
    bundle = served(request.app)
    if bundle is None:
        raise HTTPException(status_code=404, detail="Not Found")
    directory = (bundle / "assets").resolve()
    path = (directory / name).resolve() if _ASSET_NAME.fullmatch(name) else None
    if (
        path is None
        or path.parent != directory
        or path.suffix not in MEDIA_TYPES
        or not path.is_file()
    ):
        raise HTTPException(status_code=404, detail="Not Found")
    return FileResponse(
        path, media_type=MEDIA_TYPES[path.suffix], headers={"Cache-Control": IMMUTABLE}
    )


def favicon(request: Request) -> FileResponse:
    bundle = served(request.app)
    path = None if bundle is None else bundle / "favicon.svg"
    if path is None or not path.is_file():
        raise HTTPException(status_code=404, detail="Not Found")
    return FileResponse(
        path, media_type=MEDIA_TYPES[".svg"], headers={"Cache-Control": "public, max-age=86400"}
    )


def reserved_segments(app: FastAPI) -> frozenset[str]:
    """The first path segments the app's other routes claim: ``api``, ``docs``, ``health``...

    Read from the app itself, so a new top-level route is never answered with a
    page: the OpenAPI paths hold every API route, included routers too (FastAPI
    caches the schema), and the top-level routes add the docs, assets and icon.
    A route hidden from the schema inside an included router is in neither (an
    included router has no ``path`` of its own): there is none, and one would
    only give a browser's typo under it the shell instead of the JSON 404.
    """
    top_level = (path for route in app.routes if (path := getattr(route, "path", None)))
    pages = frozenset((*PAGES, *V2_PAGES, *V2_HISTORY_PAGES, *PUBLIC_V2_DASHBOARD_PAGES))
    return frozenset(
        path.split("/")[1] for path in (*app.openapi()["paths"], *top_level) if path not in pages
    )


def not_found_page(request: Request, exc: StarletteHTTPException) -> FileResponse | None:
    """The app shell with status 404 for a page address the app does not have, else None.

    Only a browser navigation qualifies: a GET or HEAD that accepts ``text/html``,
    to a path outside every route's first segment, answered by the router's own
    404 (one that names its ``error``, ``frontend_not_built`` say, keeps it).
    The address is never used to read a file; the shell is the served build's.
    """
    bundle = served(request.app)
    index = None if bundle is None else bundle / "index.html"
    if (
        index is None
        or exc.status_code != 404
        or getattr(exc, "error", None) is not None
        or request.method not in {"GET", "HEAD"}
        or "text/html" not in request.headers.get("accept", "").lower()
        or request.url.path.split("/")[1] in reserved_segments(request.app)
        or not index.is_file()
    ):
        return None
    return FileResponse(index, status_code=404, media_type="text/html; charset=utf-8")


def install(app: FastAPI, *, v2: bool = False, history: bool = False) -> None:
    """Add the front end's routes to ``app``; call it after every API route.

    ``v2`` adds the V2 pages too, and the public build's own dashboard addresses
    (``PUBLIC_V2_DASHBOARD_PAGES``): pass ``public_gate.enabled()``, nothing else. Each of
    them checks the gate again on every request (``public_gate.require``). It also chooses
    the build every route here serves (``served``): ``PUBLIC_V2_DIST`` with the V2 pages,
    ``FRONTEND_DIST`` without them. ``history`` adds ``V2_HISTORY_PAGES`` to the V2 pages: pass
    ``accounts.history_shown()``.
    """
    setattr(app.state, _BUNDLE_STATE, PUBLIC_V2_BUNDLE if v2 else DEFAULT_BUNDLE)
    for path in PAGES:
        app.add_api_route(path, page, methods=["GET"], include_in_schema=False, name=f"page:{path}")
    if v2:
        shown = V2_HISTORY_PAGES if history else ()
        for path in (*V2_PAGES, *shown, *PUBLIC_V2_DASHBOARD_PAGES):
            app.add_api_route(
                path,
                page,
                methods=["GET"],
                include_in_schema=False,
                name=f"page:{path}",
                dependencies=[Depends(public_gate.require)],
            )
    app.add_api_route("/assets/{name}", asset, methods=["GET"], include_in_schema=False)
    app.add_api_route("/favicon.svg", favicon, methods=["GET"], include_in_schema=False)
