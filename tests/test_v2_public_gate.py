"""The public synthetic V2 gate: which configuration opens it, and what the open gate serves.

Only ``deployment.v2: public_synthetic`` beside ``public_demo`` and ``synthetic`` opens
it (``churnsense.workspace.public_gate``); no environment variable does. At this stage
the open gate serves the seven V2 page addresses, the anonymous session
(``POST``/``DELETE /api/v2/session``) and the workflow under ``/api/v2/workflow`` on each
visitor's own workspace (``churnsense.workspace.public_api``) - and nothing else under
``/api/v2``: no upload, no Workbench read. Shut, every V2 address answers as it always
has, and V1 and the local preview are exactly as they were.

The real application decides its routes when it is imported, so the service-level
tests import it in a process of its own under each configuration (as
``tests/test_workspace_api.py`` does). No model, book or dataset is loaded.
"""

from __future__ import annotations

import ast
import asyncio
import dataclasses
import json
import logging
import os
import re
import subprocess
import sys
import textwrap
from pathlib import Path
from typing import Any

import pytest
import yaml
from fastapi import FastAPI
from fastapi.testclient import TestClient

from churnsense.api import spa
from churnsense.config import PROJECT_ROOT, Config, Deployment, load_config
from churnsense.exceptions import ModelNotAvailableError
from churnsense.workspace import api as preview_api
from churnsense.workspace import public_api, public_gate, workflow_api

LOCAL_CONFIG = PROJECT_ROOT / "configs" / "config.yaml"
DEPLOY_CONFIG = PROJECT_ROOT / "configs" / "deploy.yaml"
#: Every local preview switch, set: none of them may open the public gate.
FLAGS = {preview_api.FLAG: "1", workflow_api.FLAG: "1", "VITE_CHURNSENSE_V2_PREVIEW": "1"}
NAVIGATION = {"Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"}
PROGRAM = {"Accept": "application/json"}
SHELL = b"<!doctype html><title>ChurnSense AI</title>"
#: Addresses no configuration routes: a 404 whether the gate is open or shut.
UNKNOWN = ("/v2/nope", "/v2/data-hub/x", "/v2/account/DEMO-ACC-000001", "/v3", "/V2")
#: Each V2 page with a trailing slash: redirected (307) to the page where the gate is open,
#: as every V1 page's is, and a 404 where it is shut.
REDIRECTS = {f"{path}/": path for path in spa.V2_PAGES}


def _with(cfg: Config, **deployment: str) -> Config:
    return dataclasses.replace(cfg, deployment=Deployment(**deployment))


@pytest.fixture
def built(tmp_path: Path, monkeypatch) -> Path:
    """A built front end of one shell page, in place of ``frontend/dist``."""
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_bytes(SHELL)
    monkeypatch.setattr(spa, "FRONTEND_DIST", dist)
    return dist


# --- the gate itself ---------------------------------------------------------------------


def _script_v2_pages() -> tuple[str, ...]:
    """``V2_PAGES`` as ``scripts/v2_preview.py`` states it, read without running the script."""
    tree = ast.parse((PROJECT_ROOT / "scripts" / "v2_preview.py").read_text(encoding="utf-8"))
    (value,) = (
        node.value
        for node in tree.body
        if isinstance(node, ast.AnnAssign)
        and isinstance(node.target, ast.Name)
        and node.target.id == "V2_PAGES"
    )
    return ast.literal_eval(value)


#: The seven V2 pages, written out: a route added or dropped anywhere fails the test below.
EXPECTED_V2_PAGES = (
    "/v2",
    "/v2/data-hub",
    "/v2/portfolio",
    "/v2/accounts",
    "/v2/account",
    "/v2/actions",
    "/v2/measure",
)
#: A ``path`` key with its quoted value: single or double quotes, any spacing, a comma or not.
_ROUTE_PATH = re.compile(r"""\bpath\s*:\s*(['"])([^'"\n]*)\1\s*,?""")


def _front_end_v2_pages() -> tuple[str, ...]:
    """Every ``path`` of ``V2_ROUTES`` in ``frontend/src/v2/routes.ts``, in order."""
    source = (PROJECT_ROOT / "frontend" / "src" / "v2" / "routes.ts").read_text(encoding="utf-8")
    start = source.index("export const V2_ROUTES")
    table = source[source.index("[", source.index("=", start)) : source.index("];", start)]
    paths = tuple(match.group(2) for match in _ROUTE_PATH.finditer(table))
    # A path written any other way (a template string, a constant) is not skipped silently.
    assert len(paths) == len(re.findall(r"\bpath\s*:", table)), table
    return paths


@pytest.mark.parametrize(
    "text",
    [
        "path: '/v2',",
        'path: "/v2",',
        "path:'/v2'",
        'path :  "/v2"  ,',
        "path:\t'/v2'",
    ],
)
def test_the_route_reader_takes_either_quote_any_spacing_and_an_optional_comma(text: str):
    assert [m.group(2) for m in _ROUTE_PATH.finditer(text)] == ["/v2"]


def test_the_seven_v2_pages_are_the_front_ends_and_the_local_previews():
    declared = _front_end_v2_pages()
    assert len(declared) == len(set(declared)) == 7
    assert declared == EXPECTED_V2_PAGES
    assert spa.V2_PAGES == EXPECTED_V2_PAGES == _script_v2_pages()
    assert not set(spa.V2_PAGES) & set(spa.PAGES)


@pytest.mark.parametrize(
    ("deployment", "open_"),
    [
        ({"mode": "public_demo", "customer_records": "synthetic", "v2": "public_synthetic"}, True),
        ({"mode": "public_demo", "customer_records": "synthetic", "v2": "off"}, False),
        ({"mode": "public_demo", "customer_records": "synthetic"}, False),
        ({"mode": "local", "customer_records": "synthetic", "v2": "off"}, False),
        ({"mode": "local", "customer_records": "dataset"}, False),
    ],
)
def test_only_a_public_synthetic_deployment_opens_the_gate(cfg: Config, deployment, open_):
    assert public_gate.enabled(_with(cfg, **deployment)) is open_


def test_the_committed_configurations_keep_the_gate_shut():
    assert not public_gate.enabled(load_config(LOCAL_CONFIG))
    assert not public_gate.enabled(load_config(DEPLOY_CONFIG))


def test_a_deployment_that_skipped_its_checks_still_fails_closed(cfg: Config):
    """``enabled`` checks all three settings itself, not only ``v2``."""
    for mode, records in (("local", "synthetic"), ("local", "dataset"), ("public_demo", "dataset")):
        forged = object.__new__(Deployment)  # no __post_init__: a combination that cannot load
        for name, value in (
            ("mode", mode),
            ("customer_records", records),
            ("v2", "public_synthetic"),
        ):
            object.__setattr__(forged, name, value)
        assert not public_gate.enabled(dataclasses.replace(cfg, deployment=forged))


def test_the_gate_reads_no_environment_variable(cfg: Config, monkeypatch):
    for name, value in FLAGS.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("CHURNSENSE_V2_PUBLIC", "public_synthetic")
    shut = _with(cfg, mode="public_demo", customer_records="synthetic")
    assert not public_gate.enabled(shut)
    assert not preview_api.preview_enabled(None, shut)
    assert not workflow_api.workflow_enabled(None, shut)


def test_the_open_gate_never_opens_the_local_preview(cfg: Config):
    opened = _with(cfg, mode="public_demo", customer_records="synthetic", v2="public_synthetic")
    assert public_gate.enabled(opened)
    assert not preview_api.preview_enabled(FLAGS, opened)
    assert not workflow_api.workflow_enabled(FLAGS, opened)
    fresh = FastAPI()
    assert not preview_api.install(fresh, FLAGS, opened)
    assert not workflow_api.install(fresh, FLAGS, opened)
    fresh.openapi_schema = None
    assert not fresh.openapi()["paths"]


def test_the_gate_state_is_logged_once_at_startup_after_logging_is_configured(monkeypatch, caplog):
    from churnsense.api import main

    def gate_lines() -> list[str]:
        return [r.getMessage() for r in caplog.records if "V2 gate" in r.getMessage()]

    seen_when_configured: list[list[str]] = []
    monkeypatch.setattr(
        main, "configure_logging", lambda: seen_when_configured.append(gate_lines())
    )

    def no_model():
        raise ModelNotAvailableError("no model in this test")

    monkeypatch.setattr(main, "get_predictor", no_model)

    async def start_and_stop() -> None:
        async with main.lifespan(main.app):
            pass

    with caplog.at_level(logging.DEBUG):
        asyncio.run(start_and_stop())
    assert seen_when_configured == [[]]  # nothing about the gate before logging is set up
    assert gate_lines() == [f"public synthetic V2 gate open={main.PUBLIC_V2_PAGES}"]
    assert main.PUBLIC_V2_PAGES is public_gate.enabled() is False  # the committed config


@pytest.mark.parametrize("v2", [False, True])
def test_installing_the_pages_logs_nothing(caplog, v2: bool):
    with caplog.at_level(logging.DEBUG):
        _pages(v2=v2)
    assert not [r for r in caplog.records if r.name.startswith("churnsense")]


# --- the page routes, on an application of their own ----------------------------------------


def _pages(v2: bool) -> FastAPI:
    application = FastAPI()
    spa.install(application, v2=v2)
    return application


def _gate(monkeypatch, cfg: Config, *, open_: bool) -> None:
    """What ``public_gate.require`` reads on each request."""
    state = (
        _with(cfg, mode="public_demo", customer_records="synthetic", v2="public_synthetic")
        if open_
        else _with(cfg, mode="public_demo", customer_records="synthetic")
    )
    monkeypatch.setattr(public_gate, "load_config", lambda: state)


@pytest.mark.parametrize("path", spa.V2_PAGES)
def test_with_the_gate_open_every_v2_page_serves_the_shell(cfg, built, monkeypatch, path):
    _gate(monkeypatch, cfg, open_=True)
    client = TestClient(_pages(v2=True))
    answer = client.get(path, headers=NAVIGATION)
    assert (answer.status_code, answer.content) == (200, SHELL)
    assert answer.headers["content-type"] == "text/html; charset=utf-8"
    assert client.post(path).status_code == 405


@pytest.mark.parametrize("path", spa.V2_PAGES)
def test_mounted_by_hand_with_the_gate_shut_a_v2_page_is_still_404(cfg, built, monkeypatch, path):
    _gate(monkeypatch, cfg, open_=False)
    client = TestClient(_pages(v2=True))
    assert client.get(path, headers=PROGRAM).status_code == 404
    assert client.get(path, headers=NAVIGATION).status_code == 404


@pytest.mark.parametrize("path", spa.V2_PAGES)
def test_without_the_v2_pages_each_address_is_unknown_as_before(built, path):
    client = TestClient(_pages(v2=False))
    program = client.get(path, headers=PROGRAM)
    assert program.status_code == 404
    assert program.headers["content-type"].startswith("application/json")
    # The service's own handler turns a browser's 404 into the shell (the service-level
    # tests below); on an application without it, the 404 is all there is.
    assert client.get(path, headers=NAVIGATION).status_code == 404
    assert path not in {getattr(route, "path", None) for route in _pages(v2=False).routes}


def test_the_v2_pages_add_exactly_seven_routes_and_change_no_v1_route():
    def routes(application: FastAPI) -> set[tuple[str, frozenset[str]]]:
        return {
            (route.path, frozenset(route.methods))
            for route in application.routes
            if getattr(route, "methods", None)
        }

    shut, opened = routes(_pages(v2=False)), routes(_pages(v2=True))
    assert shut < opened
    assert opened - shut == {(path, frozenset({"GET"})) for path in spa.V2_PAGES}
    assert {path for path, _ in shut} >= set(spa.PAGES)


@pytest.mark.parametrize("path", UNKNOWN)
def test_an_unknown_address_stays_404_with_the_gate_open(cfg, built, monkeypatch, path):
    _gate(monkeypatch, cfg, open_=True)
    client = TestClient(_pages(v2=True), follow_redirects=False)
    assert client.get(path, headers=PROGRAM).status_code == 404


@pytest.mark.parametrize(("slashed", "page"), REDIRECTS.items())
def test_a_v2_page_with_a_trailing_slash_redirects_only_where_it_is_routed(
    cfg, built, monkeypatch, slashed, page
):
    """A trailing slash redirects (307) to the page, as every V1 page's does."""
    _gate(monkeypatch, cfg, open_=True)
    answer = TestClient(_pages(v2=True), follow_redirects=False).get(slashed, headers=PROGRAM)
    assert (answer.status_code, answer.headers["location"]) == (307, f"http://testserver{page}")
    shut = TestClient(_pages(v2=False), follow_redirects=False).get(slashed, headers=PROGRAM)
    assert shut.status_code == 404


def test_the_v2_pages_reserve_no_first_segment():
    assert spa.reserved_segments(_pages(v2=True)) == spa.reserved_segments(_pages(v2=False))


# --- the real service, imported under each configuration ------------------------------------

_PROBE = textwrap.dedent(
    """
    import json, sys
    from pathlib import Path
    from fastapi.testclient import TestClient
    from churnsense.api import main, middleware, spa

    middleware.RATE_LIMITS = {}
    spa.FRONTEND_DIST = Path(sys.argv[1])
    probes = json.loads(sys.argv[2])
    client = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5))
    main.app.openapi_schema = None
    schema = main.app.openapi()
    headers = {
        "nav": {"Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"},
        "api": {"Accept": "application/json"},
    }

    def answer(method, path, kind):
        r = client.request(method, path, headers=headers[kind], follow_redirects=False)
        said = [r.status_code, r.headers.get("content-type", "").split(";")[0]]
        return said + [r.headers["location"]] if r.is_redirect else said

    deployment = main.load_config().deployment
    print(json.dumps({
        "deployment": [deployment.mode, deployment.customer_records, deployment.v2],
        "public_v2_pages": main.PUBLIC_V2_PAGES,
        "operations": sorted(
            f"{m.upper()} {p}" for p, ops in schema["paths"].items() for m in ops
        ),
        "hidden_routes": sorted(
            f"{sorted(r.methods)} {r.path}" for r in main.app.routes
            if getattr(r, "methods", None) and not getattr(r, "include_in_schema", True)
        ),
        "local_uploads": sorted(middleware.local_upload_paths(main.app)),
        "local_queries": sorted(middleware.local_query_paths(main.app)),
        "local_query_prefixes": sorted(middleware.local_query_prefixes(main.app)),
        "reserved": sorted(spa.reserved_segments(main.app)),
        "answers": {f"{m} {p} {k}": answer(m, p, k) for m, p, k in probes},
    }))
    """
)


def _service(
    tmp_path: Path, config: Path, environ: dict[str, str], probes: list[tuple[str, str, str]]
) -> dict[str, Any]:
    """The real application, imported in its own process under ``config`` and ``environ``."""
    dist = tmp_path / "dist"
    if not dist.exists():
        (dist / "assets").mkdir(parents=True)
        (dist / "index.html").write_bytes(SHELL)
    env = {k: v for k, v in os.environ.items() if not k.startswith("CHURNSENSE_")}
    env.update(
        {
            "CHURNSENSE_CONFIG": str(config),
            # Never the project's own workflow file, should anything open one.
            "CHURNSENSE_V2_WORKFLOW_DB": str(tmp_path / "workflow" / "workflow.sqlite3"),
            **environ,
        }
    )
    done = subprocess.run(
        [sys.executable, "-c", _PROBE, str(dist), json.dumps(probes)],
        capture_output=True,
        text=True,
        env=env,
        cwd=PROJECT_ROOT,
        timeout=180,
        check=False,
    )
    assert done.returncode == 0, done.stderr[-4000:]
    return json.loads(done.stdout.strip().splitlines()[-1])


def _public_synthetic(tmp_path: Path) -> Path:
    """The deploy configuration with only ``deployment.v2`` changed: never the file itself."""
    raw = yaml.safe_load(DEPLOY_CONFIG.read_text(encoding="utf-8"))
    raw["deployment"] = {**raw["deployment"], "v2": "public_synthetic"}
    path = tmp_path / "public_synthetic.yaml"
    path.write_text(yaml.safe_dump(raw), encoding="utf-8")
    return path


def _concrete(path: str) -> str:
    return re.sub(r"\{[^}]+\}", "00000000-0000-4000-8000-000000000000", path)


def _page_probes() -> list[tuple[str, str, str]]:
    return [
        ("GET", path, kind)
        for path in (*spa.PAGES, *spa.V2_PAGES, *UNKNOWN, *REDIRECTS)
        for kind in ("nav", "api")
    ]


@pytest.fixture(scope="module")
def local_v2_operations(tmp_path_factory) -> list[str]:
    """Every /api/v2 operation the local preview serves with all of its switches on."""
    tmp = tmp_path_factory.mktemp("local-preview")
    served = _service(tmp, LOCAL_CONFIG, FLAGS, [])
    operations = [op for op in served["operations"] if op.split(" ", 1)[1].startswith("/api/v2")]
    # The control: the harness does see the workflow's reads and its mutations.
    assert any(op.startswith("POST /api/v2/workflow") for op in operations)
    assert any(op.startswith("GET /api/v2/workflow") for op in operations)
    assert "POST /api/v2/imports/preview" in operations
    return operations


def _v2_api_probes(operations: list[str]) -> list[tuple[str, str, str]]:
    probes = [(op.split(" ", 1)[0], _concrete(op.split(" ", 1)[1]), "api") for op in operations]
    # Nothing a later stage might add answers yet either.
    for path in ("/api/v2", "/api/v2/session", "/api/v2/sessions", "/api/v2/workspace"):
        probes += [("GET", path, "api"), ("POST", path, "api"), ("DELETE", path, "api")]
    return probes


@pytest.fixture(scope="module")
def baseline(tmp_path_factory, local_v2_operations) -> dict[str, Any]:
    """The public demo as deployed today: v2 off, no switch set."""
    tmp = tmp_path_factory.mktemp("baseline")
    return _service(tmp, DEPLOY_CONFIG, {}, _page_probes() + _v2_api_probes(local_v2_operations))


def _v1_view(served: dict[str, Any]) -> dict[str, Any]:
    """Everything V1 consists of: its documented operations, its hidden routes, its answers."""
    v2 = set(spa.V2_PAGES)
    return {
        "operations": [op for op in served["operations"] if " /api/v2" not in op],
        "hidden_routes": [r for r in served["hidden_routes"] if r.split(" ", 1)[1] not in v2],
        "pages": {k: v for k, v in served["answers"].items() if k.split(" ")[1] in spa.PAGES},
        "reserved": served["reserved"],
    }


def test_the_deployed_public_demo_serves_no_v2_even_with_every_local_switch_set(
    tmp_path, baseline, local_v2_operations
):
    probes = _page_probes() + _v2_api_probes(local_v2_operations)
    served = _service(tmp_path, DEPLOY_CONFIG, FLAGS, probes)
    assert served["deployment"] == ["public_demo", "synthetic", "off"]
    assert served == baseline
    assert not [op for op in served["operations"] if "/v2" in op]
    assert not [r for r in served["hidden_routes"] if "/v2" in r]
    assert served["local_uploads"] == served["local_queries"] == []
    assert served["local_query_prefixes"] == []
    for path in spa.V2_PAGES:
        assert served["answers"][f"GET {path} api"] == [404, "application/json"]
        # A browser gets the shell with 404, as for any address the app does not have.
        assert served["answers"][f"GET {path} nav"] == [404, "text/html"]
    for method, path, kind in _v2_api_probes(local_v2_operations):
        assert served["answers"][f"{method} {path} {kind}"][0] == 404, (method, path)
    for path in (*UNKNOWN, *REDIRECTS):
        assert served["answers"][f"GET {path} api"] == [404, "application/json"], path
        assert served["answers"][f"GET {path} nav"] == [404, "text/html"], path
    assert served["public_v2_pages"] is False


def _public_v2_operations(local_v2_operations: list[str]) -> set[str]:
    """What the open gate serves under /api/v2: the session, and every operation the local
    preview serves with all of its switches on - its workflow (on a visitor's own workspace),
    its Workbench reads and its Data Hub check - exactly, and nothing else."""
    return {"POST /api/v2/session", "DELETE /api/v2/session"} | set(local_v2_operations)


#: What the stateless public routes answer to the bare probe (no session, no lifespan): the
#: reads of the synthetic book, an unknown account, and a check sent no form.
STATELESS_ANSWERS = {
    "GET /api/v2/portfolio/summary": [200, "application/json"],
    "GET /api/v2/accounts": [200, "application/json"],
    f"GET {_concrete('/api/v2/accounts/{account_id}')}": [404, "application/json"],
    "POST /api/v2/imports/preview": [422, "application/json"],
}


@pytest.mark.parametrize("switches", ["none", "every local switch"])
def test_the_open_gate_serves_the_v2_pages_and_only_the_session_scoped_v2_api(
    tmp_path, baseline, local_v2_operations, switches
):
    environ = FLAGS if switches == "every local switch" else {}
    probes = _page_probes() + _v2_api_probes(local_v2_operations)
    served = _service(tmp_path, _public_synthetic(tmp_path), environ, probes)
    assert served["deployment"] == ["public_demo", "synthetic", "public_synthetic"]
    for path in spa.V2_PAGES:
        for kind in ("nav", "api"):
            assert served["answers"][f"GET {path} {kind}"] == [200, "text/html"], path
    # The V2 API is the session, the workflow on it, the Workbench reads and the Data Hub
    # check: the local preview's operations, each once, and nothing else.
    public = _public_v2_operations(local_v2_operations)
    assert {op for op in served["operations"] if "/v2" in op} == public
    assert not [r for r in served["hidden_routes"] if "/api/v2" in r]
    # The check takes the upload limit and the batch budget; the workflow's whole-table
    # reads and the Workbench's reads spend the query budget, every account path included.
    assert served["local_uploads"] == [preview_api.PREVIEW_PATH]
    assert served["local_queries"] == sorted(workflow_api.QUERY_PATHS | public_api.QUERY_PATHS)
    assert served["local_query_prefixes"] == ["/api/v2/accounts/"]
    for method, path, kind in _v2_api_probes(local_v2_operations):
        status = served["answers"][f"{method} {path} {kind}"][0]
        if f"{method} {path}" in STATELESS_ANSWERS:
            # Served with no session registry at all: they never need one.
            assert (
                served["answers"][f"{method} {path} {kind}"]
                == STATELESS_ANSWERS[f"{method} {path}"]
            ), (method, path)
        elif f"{method} {path}" in {
            f"{m} {_concrete(p)}" for m, p in (op.split(" ", 1) for op in public)
        }:
            # Served, but with no running session registry (this probe starts no lifespan)
            # every one of them fails closed: no workspace exists to be touched.
            assert served["answers"][f"{method} {path} {kind}"] == [503, "application/json"], (
                method,
                path,
            )
        elif path == "/api/v2/session":
            assert status == 405, (method, path)
        else:
            assert status == 404, (method, path)
    for path in UNKNOWN:
        assert served["answers"][f"GET {path} api"] == [404, "application/json"], path
        # A browser gets the shell with 404, as for any V1 address the app does not have.
        assert served["answers"][f"GET {path} nav"] == [404, "text/html"], path
    for slashed, page in REDIRECTS.items():
        for kind in ("nav", "api"):
            assert served["answers"][f"GET {slashed} {kind}"][0::2] == [
                307,
                f"http://127.0.0.1{page}",
            ], slashed
    assert served["public_v2_pages"] is True
    # V1 is exactly the deployed demo's: the same operations, routes, pages and answers.
    assert _v1_view(served) == _v1_view(baseline)
    hidden_v2 = {r for r in served["hidden_routes"] if r.split(" ", 1)[1] in spa.V2_PAGES}
    assert hidden_v2 == {f"['GET'] {path}" for path in spa.V2_PAGES}


def test_the_local_preview_is_served_as_before_and_gets_no_v2_page_route(
    tmp_path, local_v2_operations
):
    served = _service(tmp_path, LOCAL_CONFIG, FLAGS, _page_probes())
    assert served["deployment"] == ["local", "dataset", "off"]
    assert served["public_v2_pages"] is False
    assert [op for op in served["operations"] if "/api/v2" in op] == local_v2_operations
    assert served["local_uploads"] == [preview_api.PREVIEW_PATH]
    # Its own budgets, as before: the summary and the list only, no account prefix.
    assert served["local_queries"] == sorted(
        workflow_api.QUERY_PATHS | {"/api/v2/portfolio/summary", "/api/v2/accounts"}
    )
    assert served["local_query_prefixes"] == []
    # Its pages come from its own front end server (scripts/v2_preview.py), never from here.
    assert not [r for r in served["hidden_routes"] if "/v2" in r]
    for path in spa.V2_PAGES:
        assert served["answers"][f"GET {path} api"] == [404, "application/json"]
    for path in spa.PAGES:
        assert served["answers"][f"GET {path} nav"] == [200, "text/html"]
