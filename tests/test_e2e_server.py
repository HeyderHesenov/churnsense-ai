"""The e2e server's guards: synthetic customers only, and no path outside its temporary folder.

The server itself (training, caching, serving) runs in the browser tests; these
are the parts that decide what it may touch, checked without running it.
"""

from __future__ import annotations

import copy
import importlib.util
import os
import re
from dataclasses import replace
from pathlib import Path

import pytest
import yaml

from churnsense.config import (
    DEFAULT_CONFIG_PATH,
    DEFAULT_RATE_LIMITS,
    PROJECT_ROOT,
    RateLimit,
    load_config,
)

_SPEC = importlib.util.spec_from_file_location(
    "e2e_server", PROJECT_ROOT / "scripts" / "e2e_server.py"
)
assert _SPEC is not None and _SPEC.loader is not None
e2e_server = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(e2e_server)

#: The IBM Telco ID format (tests/test_governance.py).
_DATASET_ID = re.compile(r"\b[0-9]{4}-[A-Z]{5}\b")


@pytest.fixture(scope="module")
def base() -> dict:
    return yaml.safe_load(DEFAULT_CONFIG_PATH.read_text(encoding="utf-8"))


@pytest.fixture
def e2e_cfg(base, tmp_path):
    """The e2e configuration, written under ``tmp_path`` and loaded the way the server loads it."""
    conf = e2e_server.e2e_config(base, tmp_path, sha256="0" * 64, rows=2000)
    path = tmp_path / "config.yaml"
    path.write_text(yaml.safe_dump(conf), encoding="utf-8")
    return load_config(path)


def test_the_synthetic_customers_are_all_e2e_ids_with_one_of_the_longest_kind():
    ids = e2e_server.synthetic_customers(rows=300, seed=1)["customerID"]
    assert ids.is_unique and len(ids) == 300
    assert ids.str.startswith(e2e_server.ID_PREFIX).all()
    assert not ids.str.startswith("DEMO-").any()  # the batch demo file's rows never match one
    assert (ids.str.len() == 32).sum() == 1
    assert ids.str.fullmatch(r"[A-Za-z0-9-]{1,32}").all()  # the API's ID pattern
    assert not ids.str.contains(_DATASET_ID).any()


def test_the_e2e_configuration_keeps_every_section_and_moves_every_path(base, tmp_path):
    conf = e2e_server.e2e_config(base, tmp_path, sha256="ab" * 32, rows=2000)
    assert conf.keys() == base.keys()
    assert conf["paths"].keys() == base["paths"].keys()
    for path in conf["paths"].values():
        assert Path(path).is_absolute() and Path(path).is_relative_to(tmp_path.resolve())
    assert conf["dataset"]["sha256"] == "ab" * 32 and conf["dataset"]["expected_rows"] == 2000
    assert conf["training"]["n_jobs"] == 1
    assert conf["api"]["rate_limits"] == e2e_server.RATE_LIMITS
    # The repository's configuration is read, never changed.
    assert base == yaml.safe_load(DEFAULT_CONFIG_PATH.read_text(encoding="utf-8"))


def test_the_e2e_configuration_is_one_the_api_accepts_and_stays_inside_its_folder(
    e2e_cfg, tmp_path
):
    e2e_server.confine(e2e_cfg, tmp_path)
    assert e2e_cfg.raw_data_file.is_relative_to(tmp_path)
    assert dict(e2e_cfg.api.rate_limits)["explain"].burst == 1000


# --- the budgets: raised for the browser tests only ----------------------------------------

#: The service's real per-client budgets. A change here is a change to a public
#: limit: it belongs in a reviewed change of its own, never in the test server.
PRODUCTION_BUDGETS = {
    "explain": RateLimit(burst=10, per_seconds=2.0),
    "batch": RateLimit(burst=5, per_seconds=6.0),
    "query": RateLimit(burst=30, per_seconds=0.5),
    "predict": RateLimit(burst=20, per_seconds=0.5),
    "export": RateLimit(burst=3, per_seconds=10.0),
}


def _drive(budgets, path: str, times: int, *, method: str = "GET") -> list[tuple[int, str | None]]:
    """``times`` requests, one after another, from one loopback client: (status, error code)."""
    import asyncio
    import json

    from churnsense.api import middleware

    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": 204, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    limiter = middleware.RateLimit(app, clock=lambda: 0.0)  # no time passes: no refill
    scope = {
        "type": "http",
        "method": method,
        "path": path,
        "headers": [],
        "client": ("127.0.0.1", 50000),
    }
    answers = []
    before = middleware.RATE_LIMITS
    middleware.RATE_LIMITS = budgets
    try:
        for _ in range(times):
            sent: list[dict] = []

            async def send(message, sent=sent):
                sent.append(message)

            asyncio.run(limiter(dict(scope), receive, send))
            status = sent[0]["status"]
            error = json.loads(sent[1]["body"])["error"] if status != 204 else None
            answers.append((status, error))
    finally:
        middleware.RATE_LIMITS = before
    return answers


def test_every_budget_the_service_has_is_raised_for_the_browser_tests(e2e_cfg):
    """A budget left at its real value lets one browser test starve another (PR #34's e2e run)."""
    from churnsense.api.middleware import RATE_LIMITED

    budgeted = set(RATE_LIMITED.values())
    assert budgeted == {name for name, _ in DEFAULT_RATE_LIMITS} == set(e2e_server.RATE_LIMITS)
    loaded = dict(e2e_cfg.api.rate_limits)
    assert set(loaded) == budgeted
    for name in budgeted:
        assert loaded[name] == RateLimit(burst=1000, per_seconds=0.001), name


@pytest.mark.parametrize("path", ["/api/customers", "/api/segments", "/api/threshold/sweep"])
def test_one_client_at_the_real_query_budget_is_refused_and_at_the_e2e_one_is_not(e2e_cfg, path):
    """What the browser suite met: sequential queries, never two in flight, refused by budget."""
    real = _drive(PRODUCTION_BUDGETS, path, 40)
    assert real[:30] == [(204, None)] * 30
    assert real[30:] == [(429, "rate_limited")] * 10, "the budget refuses, not the in-flight cap"
    assert _drive(dict(e2e_cfg.api.rate_limits), path, 400) == [(204, None)] * 400


def _concurrent(cap: int, clients: int, each: int) -> list[str | None]:
    """``clients`` browsers sending ``each`` requests at once, all from 127.0.0.1, held in
    flight until every one has been answered or refused: each one's error code."""
    import asyncio
    import json

    from churnsense.api import middleware

    async def run() -> list[str | None]:
        release = asyncio.Event()

        async def app(scope, receive, send):
            await release.wait()
            await send({"type": "http.response.start", "status": 204, "headers": []})
            await send({"type": "http.response.body", "body": b""})

        async def receive():
            return {"type": "http.request", "body": b"", "more_body": False}

        limiter = middleware.RateLimit(app, clock=lambda: 0.0)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/customers",
            "headers": [],
            "client": ("127.0.0.1", 50000),
        }

        async def one() -> str | None:
            sent: list[dict] = []

            async def send(message):
                sent.append(message)

            await limiter(dict(scope), receive, send)
            status = sent[0]["status"]
            return None if status == 204 else json.loads(sent[1]["body"])["error"]

        tasks = [asyncio.create_task(one()) for _ in range(clients * each)]
        await asyncio.sleep(0)
        release.set()
        return await asyncio.gather(*tasks)

    before = (middleware.RATE_LIMITS, middleware.MAX_CLIENT_REQUESTS)
    middleware.RATE_LIMITS, middleware.MAX_CLIENT_REQUESTS = {}, cap
    try:
        return asyncio.run(run())
    finally:
        middleware.RATE_LIMITS, middleware.MAX_CLIENT_REQUESTS = before


def test_two_browsers_behind_one_address_share_one_in_flight_cap():
    """What the browser suite met under load: two pages loading at once from 127.0.0.1,
    eight requests each, against one browser's twelve slots - four refused, by the in-flight
    cap, not a budget. With a browser's slots for each browser, none is."""
    from churnsense.api import middleware

    production = middleware.MAX_CLIENT_REQUESTS
    refused = _concurrent(production, clients=2, each=8)
    assert refused.count("too_many_in_flight") == 16 - production
    assert set(refused) == {None, "too_many_in_flight"}
    assert _concurrent(production, clients=1, each=8) == [None] * 8
    assert _concurrent(e2e_server.in_flight_cap(), clients=2, each=8) == [None] * 16


def test_the_e2e_server_counts_as_many_browsers_as_playwright_runs():
    config = (Path(__file__).resolve().parents[1] / "frontend" / "playwright.config.ts").read_text()
    workers = re.search(r"^\s*workers:\s*(\d+),", config, re.MULTILINE)
    assert workers is not None
    assert int(workers.group(1)) == e2e_server.E2E_CLIENTS
    from churnsense.api import middleware

    assert middleware.MAX_CLIENT_REQUESTS == 12, "importing the e2e server changes nothing"
    assert e2e_server.in_flight_cap() == 12 * e2e_server.E2E_CLIENTS


def test_the_e2e_budgets_do_not_alter_the_production_defaults(cfg):
    """Importing and using the test server leaves every real limit exactly as it was."""
    from churnsense.api import middleware

    e2e_server.e2e_config(
        yaml.safe_load(DEFAULT_CONFIG_PATH.read_text(encoding="utf-8")),
        Path("/nonexistent-e2e-root"),
        sha256="0" * 64,
        rows=10,
    )
    assert dict(DEFAULT_RATE_LIMITS) == PRODUCTION_BUDGETS
    assert dict(cfg.api.rate_limits) == PRODUCTION_BUDGETS
    deployed = load_config(PROJECT_ROOT / "configs" / "deploy.yaml")
    assert dict(deployed.api.rate_limits) == PRODUCTION_BUDGETS
    assert middleware.MAX_CLIENT_REQUESTS == 12
    assert middleware.RATE_LIMITED == {
        ("POST", "/api/explain"): "explain",
        ("POST", "/api/batch/score"): "batch",
        ("POST", "/api/predict/batch"): "batch",
        ("POST", "/predict/batch"): "batch",
        ("POST", "/predict"): "predict",
        ("POST", "/api/predict"): "predict",
        ("GET", "/api/customers"): "query",
        ("GET", "/api/segments"): "query",
        ("GET", "/api/threshold/sweep"): "query",
        ("GET", "/api/customers/export"): "export",
    }


def test_the_in_flight_cap_still_applies_under_the_e2e_budgets(e2e_cfg):
    """The test server raises budgets only: a client past the cap is still refused."""
    import asyncio

    from churnsense.api import middleware

    held = asyncio.Event()
    statuses: list[int] = []

    async def app(scope, receive, send):
        await held.wait()
        await send({"type": "http.response.start", "status": 204, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def one(limiter):
        async def send(message):
            if message["type"] == "http.response.start":
                statuses.append(message["status"])

        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/customers",
            "headers": [],
            "client": ("127.0.0.1", 50000),
        }
        await limiter(scope, receive, send)

    async def run():
        limiter = middleware.RateLimit(app)
        tasks = [asyncio.create_task(one(limiter)) for _ in range(middleware.MAX_CLIENT_REQUESTS)]
        await asyncio.sleep(0)
        await one(limiter)  # one more, while the others are held open
        assert statuses == [429]
        held.set()
        await asyncio.gather(*tasks)

    before = middleware.RATE_LIMITS
    middleware.RATE_LIMITS = dict(e2e_cfg.api.rate_limits)
    try:
        asyncio.run(run())
    finally:
        middleware.RATE_LIMITS = before
    assert statuses == [429] + [204] * middleware.MAX_CLIENT_REQUESTS


def test_the_test_server_overrides_budgets_through_its_own_configuration_only():
    """Budgets through its own configuration file; of the middleware, only the in-flight cap,
    once, and only to give each browser the production cap (the browsers share one address:
    ``test_two_browsers_behind_one_address_share_one_in_flight_cap``); no place in a
    deployment."""
    import ast

    source = (PROJECT_ROOT / "scripts" / "e2e_server.py").read_text(encoding="utf-8")
    tree = ast.parse(source)
    touched = [
        node
        for node in ast.walk(tree)
        if isinstance(node, ast.Attribute)
        and isinstance(node.value, ast.Name)
        and node.value.id == "middleware"
    ]
    assert sorted(node.attr for node in touched) == ["MAX_CLIENT_REQUESTS", "MAX_CLIENT_REQUESTS"]
    assigned = [
        node
        for node in ast.walk(tree)
        if isinstance(node, ast.Assign)
        and any(
            isinstance(t, ast.Attribute) and t.attr == "MAX_CLIENT_REQUESTS" for t in node.targets
        )
    ]
    assert len(assigned) == 1
    assert ast.unparse(assigned[0].value) == "in_flight_cap()"
    assert "middleware.MAX_CLIENT_REQUESTS * E2E_CLIENTS" in source
    keys = [
        node.value
        for node in ast.walk(tree)
        if isinstance(node, ast.Constant) and node.value == "rate_limits"
    ]
    assert len(keys) == 1, "the budgets are set in one place: the temporary file"
    assert 'conf["api"]["rate_limits"] = copy.deepcopy(RATE_LIMITS)' in source
    dockerignore = (PROJECT_ROOT / ".dockerignore").read_text(encoding="utf-8")
    assert "!scripts/verify_deploy_bundle.py" in dockerignore
    assert "e2e_server" not in dockerignore and "!scripts/\n" not in dockerignore
    for name in ("config.yaml", "deploy.yaml"):
        text = (PROJECT_ROOT / "configs" / name).read_text(encoding="utf-8")
        assert "1000" not in text.split("rate_limits:")[1].split("\n\n")[0], name


@pytest.mark.parametrize("field", ["raw_dir", "artifacts_dir", "reports_dir", "figures_dir"])
def test_a_path_back_in_the_repository_is_refused(e2e_cfg, tmp_path, field):
    moved = replace(e2e_cfg, paths=replace(e2e_cfg.paths, **{field: PROJECT_ROOT / "artifacts"}))
    with pytest.raises(ValueError, match=field):
        e2e_server.confine(moved, tmp_path)


def test_a_relative_path_is_refused_even_where_it_would_land_inside(e2e_cfg, tmp_path, monkeypatch):
    # Run from the folder itself, a relative path resolves inside it; it is still
    # refused, since the API would resolve it against the repository instead.
    monkeypatch.chdir(tmp_path)
    moved = replace(e2e_cfg, paths=replace(e2e_cfg.paths, reports_dir=Path("reports")))
    with pytest.raises(ValueError, match="reports_dir"):
        e2e_server.confine(moved, tmp_path)


def test_a_dataset_file_outside_the_folder_is_refused(e2e_cfg, tmp_path):
    moved = replace(e2e_cfg, dataset=replace(e2e_cfg.dataset, filename="../../../elsewhere.csv"))
    with pytest.raises(ValueError, match="dataset"):
        e2e_server.confine(moved, tmp_path)


def test_a_temporary_folder_inside_the_repository_is_refused(e2e_cfg):
    with pytest.raises(ValueError, match="inside the repository"):
        e2e_server.confine(e2e_cfg, PROJECT_ROOT / "frontend")
    with pytest.raises(ValueError, match="inside the repository"):
        e2e_server.outside_repository(PROJECT_ROOT)


@pytest.mark.parametrize("escape", ["../elsewhere", "/elsewhere", "data/../../elsewhere"])
def test_a_base_path_that_leaves_the_folder_is_refused(base, tmp_path, escape):
    moved = copy.deepcopy(base)
    moved["paths"]["raw_dir"] = escape
    with pytest.raises(ValueError, match="raw_dir"):
        e2e_server.e2e_config(moved, tmp_path, sha256="0" * 64, rows=2000)


def test_nothing_is_written_before_the_paths_are_checked(base, tmp_path, monkeypatch):
    # The dataset and the configuration are the first writes; an escaping base
    # path is refused before either.
    moved = copy.deepcopy(base)
    moved["paths"]["raw_dir"] = "../escaped"
    config = tmp_path / "base.yaml"
    config.write_text(yaml.safe_dump(moved), encoding="utf-8")
    monkeypatch.setattr(e2e_server, "DEFAULT_CONFIG_PATH", config)
    root = tmp_path / "root"
    root.mkdir()
    with pytest.raises(ValueError, match="raw_dir"):
        e2e_server.prepare(root, rows=300, seed=1)
    assert not (tmp_path / "escaped").exists()
    assert list(root.iterdir()) == []


# --- the public server: the deployed demo's own deployment, with no dataset in reach ------------


def test_the_ordinary_server_lists_its_dataset_and_says_so(e2e_cfg):
    assert (e2e_cfg.deployment.mode, e2e_cfg.deployment.customer_records) == ("local", "dataset")


def test_the_public_server_states_the_deployed_demos_deployment(base, tmp_path):
    from scripts import verify_deploy_bundle as bundle

    assert e2e_server.PUBLIC_DEPLOYMENT == bundle.PUBLIC_DEPLOYMENT
    conf = e2e_server.e2e_config(base, tmp_path, sha256="0" * 64, rows=2000)
    conf["deployment"] = dict(e2e_server.PUBLIC_DEPLOYMENT)
    path = tmp_path / e2e_server.PUBLIC_CONFIG
    path.write_text(yaml.safe_dump(conf), encoding="utf-8")
    loaded = load_config(path)
    assert loaded.deployment.public and loaded.deployment.synthetic
    e2e_server.confine(loaded, tmp_path)


def test_a_public_server_counts_any_dataset_customer_it_would_list():
    import pandas as pd

    from churnsense.data import schema
    from churnsense.demo.customers import demo_customers

    assert e2e_server.listed_dataset_customers(demo_customers(n=50)) == 0
    mixed = pd.DataFrame({schema.ID_COLUMN: ["DEMO-000001", "E2E-00007", e2e_server.LONG_ID]})
    assert e2e_server.listed_dataset_customers(mixed) == 2


def test_publishing_touches_nothing_in_the_repository(e2e_cfg):
    """Refused before anything is built or deleted when the folder is the repository's."""
    with pytest.raises(ValueError, match="inside the repository"):
        e2e_server.publish(PROJECT_ROOT / "artifacts", e2e_cfg)


@pytest.fixture
def prepared(base, tmp_path, monkeypatch):
    """A prepared folder as ``publish`` finds it, with the evidence builder replaced.

    The builder records whether the dataset and the cache were still there when
    it ran; restoring ``CHURNSENSE_CONFIG`` and the config cache is the teardown.
    """
    from churnsense.demo import build

    root = tmp_path / "root"
    root.mkdir()
    (root / "config.yaml").write_text(
        yaml.safe_dump(e2e_server.e2e_config(base, root, sha256="0" * 64, rows=2000)),
        encoding="utf-8",
    )
    cfg = load_config(root / "config.yaml")
    for held in (cfg.raw_data_file, cfg.paths.shap_cache_file):
        held.parent.mkdir(parents=True, exist_ok=True)
        held.write_text("held", encoding="utf-8")
    built = []
    monkeypatch.setattr(
        build,
        "publish",
        lambda cfg, **_: built.append(
            (cfg.raw_data_file.exists(), cfg.paths.shap_cache_file.exists())
        ),
    )
    monkeypatch.setenv("CHURNSENSE_CONFIG", str(root / "config.yaml"))
    yield root, cfg, built
    load_config.cache_clear()


def test_publishing_builds_then_removes_the_dataset_and_states_the_public_deployment(prepared):
    root, cfg, built = prepared
    public = e2e_server.publish(root, cfg)
    assert built == [(True, True)], "the evidence is built from the dataset, then it is removed"
    assert not cfg.raw_data_file.exists() and not cfg.paths.shap_cache_file.exists()
    assert public.deployment.public and public.deployment.synthetic
    written = root.resolve() / e2e_server.PUBLIC_CONFIG
    assert os.environ["CHURNSENSE_CONFIG"] == str(written)
    stated = yaml.safe_load(written.read_text(encoding="utf-8"))
    assert stated["deployment"] == e2e_server.PUBLIC_DEPLOYMENT
    original = yaml.safe_load((root / "config.yaml").read_text(encoding="utf-8"))
    assert {k: v for k, v in stated.items() if k != "deployment"} == {
        k: v for k, v in original.items() if k != "deployment"
    }


def test_publishing_refuses_a_held_file_that_leads_out_of_the_folder(prepared, tmp_path):
    """A link inside the folder to a file outside it: nothing is built and nothing removed."""
    root, cfg, built = prepared
    outside = tmp_path / "outside.json"
    outside.write_text("kept", encoding="utf-8")
    cfg.paths.shap_cache_file.unlink()
    cfg.paths.shap_cache_file.symlink_to(outside)
    with pytest.raises(ValueError, match="is outside"):
        e2e_server.publish(root, cfg)
    assert built == []
    assert cfg.paths.shap_cache_file.is_symlink() and cfg.raw_data_file.exists()
    assert outside.read_text(encoding="utf-8") == "kept"


def test_publishing_refuses_to_write_beside_a_model_outside_the_folder(prepared, tmp_path):
    """The builder writes beside the model: its folder must be inside, even where the
    cache in it is a link back inside."""
    root, cfg, built = prepared
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    (elsewhere / cfg.paths.shap_cache_file.name).symlink_to(cfg.paths.shap_cache_file)
    moved = replace(cfg, paths=replace(cfg.paths, artifacts_dir=elsewhere))
    with pytest.raises(ValueError, match="artifacts_dir"):
        e2e_server.publish(root, moved)
    assert built == [] and cfg.raw_data_file.exists() and cfg.paths.shap_cache_file.exists()


def test_the_public_server_refuses_a_book_it_was_not_asked_for():
    """``serve`` cannot run here (it blocks): its refusals are read from its source."""
    source = (PROJECT_ROOT / "scripts" / "e2e_server.py").read_text(encoding="utf-8")
    serve = source[source.index("def serve(") : source.index("def listed_dataset_customers(")]
    assert "dashboard.synthetic is not public" in serve
    assert "listed_dataset_customers(dashboard.frame)" in serve


def test_the_public_server_holds_enough_customers_for_a_sweep_at_safe_cuts():
    """Its sweep is published only where twenty churners and twenty stayers lie between two
    cuts, the threshold among them (E8). The e2e model leaves about 7% of churners below its
    threshold: 2,000 rows leave too few there, so the public server holds more."""
    assert e2e_server.rows_for(None, public=False) == e2e_server.DEFAULT_ROWS == 2000
    assert e2e_server.rows_for(None, public=True) == e2e_server.PUBLIC_ROWS >= 8000
    assert e2e_server.rows_for(500, public=True) == 500


# --- the public V2 demo's server (--public-v2), for the browser tests only ----------------------


def test_the_public_v2_server_states_the_public_demo_with_its_synthetic_v2(base, tmp_path):
    assert e2e_server.PUBLIC_V2_DEPLOYMENT == {
        **e2e_server.PUBLIC_DEPLOYMENT,
        "v2": "public_synthetic",
    }
    conf = e2e_server.e2e_config(base, tmp_path, sha256="0" * 64, rows=2000)
    conf["deployment"] = dict(e2e_server.PUBLIC_V2_DEPLOYMENT)
    path = tmp_path / e2e_server.PUBLIC_CONFIG
    path.write_text(yaml.safe_dump(conf), encoding="utf-8")
    loaded = load_config(path)
    assert loaded.deployment.public and loaded.deployment.synthetic
    assert loaded.deployment.v2 == "public_synthetic"
    e2e_server.confine(loaded, tmp_path)


def test_the_public_v2_server_states_exactly_the_repository_s_own_deployment(base):
    # The development configuration keeps the gate shut; the deployed one opens it, and the
    # --public-v2 server the public V2 e2e specs run against states exactly that deployment.
    assert base["deployment"].get("v2", "off") == "off"
    deployed = yaml.safe_load((PROJECT_ROOT / "configs" / "deploy.yaml").read_text())
    assert deployed["deployment"] == e2e_server.PUBLIC_V2_DEPLOYMENT
    assert deployed["deployment"]["v2"] == "public_synthetic"


def test_the_public_v2_server_can_show_the_generated_history(prepared):
    root, cfg, _ = prepared
    shown = e2e_server.publish(root, cfg, public_v2=True, v2_accounts="saas_history")
    assert shown.deployment.v2_accounts == "saas_history"
    stated = yaml.safe_load((root / e2e_server.PUBLIC_CONFIG).read_text(encoding="utf-8"))
    assert stated["deployment"] == {
        **e2e_server.PUBLIC_V2_DEPLOYMENT,
        "v2_accounts": "saas_history",
    }


def test_the_generated_history_is_refused_where_v2_is_shut(monkeypatch, capsys):
    monkeypatch.setattr(e2e_server, "prepare", lambda *_, **__: pytest.fail("it began to build"))
    with pytest.raises(SystemExit) as stopped:
        e2e_server.main(["--public", "--v2-accounts", "saas_history"])
    assert stopped.value.code == 2
    assert "--v2-accounts" in capsys.readouterr().err


def test_the_public_v2_workspaces_are_an_owner_only_folder_of_the_server_s_own(tmp_path):
    from churnsense.workspace.public_storage import ROOT as DEPLOYED_ROOT

    workspaces = e2e_server.public_v2_root(tmp_path)
    workspaces.check()  # accepted as a tmpfs through the mount table it was handed
    folder = workspaces.path
    assert folder.is_relative_to(tmp_path.resolve()) and folder != DEPLOYED_ROOT
    assert folder.name == e2e_server.PUBLIC_V2_WORKSPACES
    assert folder.stat().st_mode & 0o777 == 0o700


def test_the_public_v2_workspaces_are_never_in_the_repository():
    with pytest.raises(ValueError):
        e2e_server.public_v2_root(PROJECT_ROOT / "build")


def test_the_public_v2_limits_raise_only_the_per_address_counts_and_budgets():
    from dataclasses import fields

    from churnsense.workspace.public_sessions import Limits

    deployed, raised = Limits(), e2e_server.public_v2_limits()
    changed = {
        f.name for f in fields(Limits) if getattr(deployed, f.name) != getattr(raised, f.name)
    }
    assert changed == {"max_sessions", "max_sessions_per_client", "creations", "writes"}
    # Every bound a visitor's workspace has - its lock, waiters, size and lifetime - is the
    # deployed one: the browser tests meet the real refusals.
    assert raised.max_waiters_per_workspace == deployed.max_waiters_per_workspace
    assert raised.max_pages == deployed.max_pages


# --- late reads: a delay of its own for every read of V2, asked for by one variable ---------

_TASK = "/api/v2/workflow/tasks/3f2b8c1e-0a4d-4a5e-9c55-0b6f3a2d1e00"


def _held(seed: int, asked: list[tuple[str, str, str]]) -> list[float | None]:
    """How long each ``(test, method, address)`` is held, one after another; None is not at all."""
    import asyncio

    held: list[float] = []
    answered: list[str] = []

    async def app(scope, receive, send):
        answered.append(scope["path"])

    async def sleep(seconds):
        held.append(seconds)

    late = e2e_server.LateReads(app, seed, sleep=sleep)
    times: list[float | None] = []
    for test, method, address in asked:
        path, _, query = address.partition("?")
        before = len(held)
        scope = {
            "type": "http",
            "method": method,
            "path": path,
            "query_string": query.encode(),
            "headers": [(e2e_server.DELAY_TEST_HEADER.encode(), test.encode())],
        }
        asyncio.run(late(scope, None, None))
        times.append(held[-1] if len(held) > before else None)
    assert len(answered) == len(asked), "every request reaches the application"
    return times


def test_the_certificate_is_for_this_machine_alone_and_stays_in_the_folder(tmp_path):
    """``--tls``: new in each run, for 127.0.0.1, valid for a day, its key the owner's only."""
    import ssl

    files = [Path(path) for path in e2e_server.certificate(tmp_path).values()]
    assert sorted(tmp_path.iterdir()) == sorted(files)
    key, cert = files
    assert key.stat().st_mode & 0o777 == 0o600
    told = ssl._ssl._test_decode_cert(str(cert))
    assert told["subjectAltName"] == (("IP Address", "127.0.0.1"),)
    start, end = (ssl.cert_time_to_seconds(told[at]) for at in ("notBefore", "notAfter"))
    assert end - start == 24 * 60 * 60
    # The two belong together: a server can be started with them.
    ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER).load_cert_chain(cert, key)


def test_late_reads_are_off_unless_a_seed_is_given(monkeypatch):
    monkeypatch.delenv(e2e_server.DELAY_SEED, raising=False)
    app = object()
    assert e2e_server.late_reads(app) is app
    monkeypatch.setenv(e2e_server.DELAY_SEED, "")
    assert e2e_server.late_reads(app) is app


def test_late_reads_say_their_seed_and_refuse_one_that_is_no_number(monkeypatch, capsys):
    monkeypatch.setenv(e2e_server.DELAY_SEED, "7")
    late = e2e_server.late_reads(object())
    assert isinstance(late, e2e_server.LateReads) and late.seed == 7
    assert f"{e2e_server.DELAY_SEED}=7" in capsys.readouterr().out
    for wrong in ("on", "-1", "1.5"):
        monkeypatch.setenv(e2e_server.DELAY_SEED, wrong)
        with pytest.raises(SystemExit, match=e2e_server.DELAY_SEED):
            e2e_server.late_reads(object())


def test_one_seed_holds_the_same_requests_for_the_same_times():
    status = "/api/v2/workflow/status"
    asked = [("a", "GET", status), ("a", "GET", _TASK), ("a", "GET", status), ("b", "GET", status)]
    times = _held(7, asked)
    assert times == _held(7, asked)
    assert times != _held(8, asked)
    assert len(set(times)) == 4, "each time a request is sent, and in each test, it has its own"
    # Another test's requests in between change nothing: two workers share the server.
    mixed = [("b", "GET", status), *asked[:2], ("b", "GET", _TASK), asked[2]]
    assert [_held(7, mixed)[i] for i in (1, 2, 4)] == times[:3]
    # A record's ID is new in every run: it is not part of what decides.
    other = _TASK.replace("3f2b8c1e", "11111111")
    assert _held(7, [("a", "GET", other)]) == _held(7, [("a", "GET", _TASK)])


def test_the_times_spread_over_the_whole_range():
    page = "/api/v2/accounts?page="
    times = _held(1, [("a", "GET", f"{page}{n}") for n in range(400)])
    held = [round(time * 1000) for time in times if time is not None]
    assert len(held) == 400
    assert min(held) < 60 and max(held) > e2e_server.DELAY_MAX_MS - 60
    assert all(0 <= time <= e2e_server.DELAY_MAX_MS for time in held)


def test_only_a_read_of_v2_is_held():
    asked = [("a", "POST", _TASK), ("a", "GET", "/api/overview"), ("a", "GET", "/v2/actions")]
    assert _held(7, asked) == [None, None, None]


def test_late_reads_are_in_the_test_server_and_nowhere_near_the_application():
    """Not in the package, the image, the deployment or the front end a visitor is served."""
    names = re.compile(f"{e2e_server.DELAY_SEED}|{e2e_server.DELAY_TEST_HEADER}|LateReads", re.I)
    served = [PROJECT_ROOT / "Dockerfile", PROJECT_ROOT / ".dockerignore"]
    for folder in ("src", "app", "configs", "deploy", "frontend/src", "frontend/public"):
        served += [path for path in (PROJECT_ROOT / folder).rglob("*") if path.is_file()]
    served += [PROJECT_ROOT / "frontend" / name for name in ("index.html", "vite.config.ts")]
    assert len(served) > 100, "the folders were read"
    found = [str(p) for p in served if names.search(p.read_text(encoding="utf-8", errors="ignore"))]
    assert found == []
    # The browser tests name themselves in the header the server reads.
    fixtures = (PROJECT_ROOT / "frontend" / "e2e" / "fixtures.ts").read_text(encoding="utf-8")
    assert f"'{e2e_server.DELAY_TEST_HEADER}'" in fixtures
    assert f"process.env['{e2e_server.DELAY_SEED}']" in fixtures
