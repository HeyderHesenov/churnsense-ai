"""The Workbench's three reads: what they return, where they are served, what guards them.

They share the Data Hub preview's gate: absent unless a local deployment
switches it on, never in a public demo. Every V1 layer stands in front of them,
and a request reads nothing from disk and writes nothing anywhere. No model,
book or dataset is loaded; every account is synthetic.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import textwrap
from collections import Counter
from collections.abc import Iterator
from datetime import timedelta
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import State

from churnsense.config import PROJECT_ROOT, load_config
from churnsense.workspace import api as preview_api
from churnsense.workspace import contract, risk, synthetic, workbench, workbench_api
from churnsense.workspace.data_files import api as files_api
from tests.workspace_csv import payload, row
from tests.workspace_snapshots import AS_OF, snap

PREFIX = preview_api.PREFIX
SUMMARY = PREFIX + workbench_api.SUMMARY_PATH
ACCOUNTS = PREFIX + workbench_api.ACCOUNTS_PATH
DETAIL = ACCOUNTS + "/{account_id}"
V2_PATHS = {preview_api.PREVIEW_PATH, files_api.FILES_PATH, SUMMARY, ACCOUNTS, DETAIL}
LOCAL = "http://localhost"
LOOPBACK = ("127.0.0.1", 50000)
ON = {preview_api.FLAG: "1"}
DEPLOY_CONFIG = PROJECT_ROOT / "configs" / "deploy.yaml"


def _paths(app) -> set[str]:
    app.openapi_schema = None
    return set(app.openapi()["paths"])


@pytest.fixture
def app(monkeypatch) -> Iterator:
    """The service's own application with V2 installed, for this test only."""
    from churnsense.api import main as api_main

    application = api_main.app
    routes = list(application.router.routes)
    # The paths install registers live on the application: put its state back afterwards.
    # A copy of what it holds (``State`` keeps it in ``_state``; iterating it gives names
    # only): the front end's chosen build (``spa.install``) is there already.
    monkeypatch.setattr(application, "state", State(dict(application.state._state)))
    application.openapi_schema = None
    assert preview_api.install(application, ON)
    yield application
    application.router.routes[:] = routes
    application.dependency_overrides.clear()
    application.openapi_schema = None


@pytest.fixture
def client(app) -> TestClient:
    # No `with`: the lifespan, which loads the model, never runs.
    return TestClient(app, base_url=LOCAL, client=LOOPBACK)


def _all_rows(client, **params) -> list[dict]:
    rows, page = [], 1
    while True:
        body = client.get(ACCOUNTS, params={**params, "page": page, "page_size": 100}).json()
        rows += body["rows"]
        if page >= body["pages"]:
            return rows
        page += 1


# --- where it is served ----------------------------------------------------------------------


def test_the_workbench_is_off_by_default():
    from churnsense.api import main as api_main
    from churnsense.api import middleware

    assert preview_api.FLAG not in os.environ
    assert not V2_PATHS & _paths(api_main.app)
    assert frozenset() == middleware.local_query_paths(api_main.app)
    plain = TestClient(api_main.app, base_url=LOCAL, client=LOOPBACK)
    for path in (SUMMARY, ACCOUNTS, ACCOUNTS + "/DEMO-ACC-000001"):
        answer = plain.get(path)
        assert answer.status_code == 404
        assert answer.json()["error"] == "not_found"


def test_a_local_opt_in_serves_exactly_the_v2_routes(app, client):
    from churnsense.api import middleware

    assert {p for p in _paths(app) if p.startswith(PREFIX)} == V2_PATHS
    assert {SUMMARY, ACCOUNTS} == middleware.local_query_paths(app)
    for path in (SUMMARY, ACCOUNTS, ACCOUNTS + "/DEMO-ACC-000001"):
        assert client.get(path).status_code == 200


def test_a_public_demo_never_installs_them_even_with_the_flag():
    from fastapi import FastAPI

    fresh = FastAPI()
    assert not preview_api.install(fresh, ON, load_config(DEPLOY_CONFIG))
    assert not V2_PATHS & _paths(fresh)


_SERVICE = textwrap.dedent(
    f"""
    import json
    from fastapi.testclient import TestClient
    from churnsense.api import main, middleware
    middleware.RATE_LIMITS = {{}}
    client = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 5))
    paths = [{SUMMARY!r}, {ACCOUNTS!r}, {ACCOUNTS + "/DEMO-ACC-000001"!r}]
    documented = main.app.openapi()["paths"]
    print(json.dumps({{
        "documented": sorted(p for p in documented if p.startswith({PREFIX!r})),
        "v1_documented": "/api/customers" in documented and "/predict" in documented,
        "statuses": [client.get(p).status_code for p in paths],
        "local_queries": sorted(middleware.local_query_paths(main.app)),
        "mode": main.load_config().deployment.mode,
    }}))
    """
)


def _service(config: Path, environ: dict[str, str]) -> tuple[dict, str]:
    """The real application, imported in its own process under ``config`` and ``environ``."""
    env = {k: v for k, v in os.environ.items() if k != preview_api.FLAG}
    env.update({"CHURNSENSE_CONFIG": str(config), **environ})
    done = subprocess.run(
        [sys.executable, "-c", _SERVICE],
        capture_output=True,
        text=True,
        env=env,
        cwd=PROJECT_ROOT,
        timeout=120,
        check=True,
    )
    return json.loads(done.stdout.strip().splitlines()[-1]), done.stderr


def test_the_public_demo_service_has_no_workbench_even_with_the_flag_set(deploy_config_gate_shut):
    # The deployed demo with its V2 gate shut: what the flag alone would add (the open gate
    # serves the reads itself, tests/test_v2_public_gate.py).
    result, stderr = _service(deploy_config_gate_shut, ON)
    assert result == {
        "documented": [],
        "v1_documented": True,
        "statuses": [404, 404, 404],
        "local_queries": [],
        "mode": "public_demo",
    }
    assert "stays off" in stderr


def test_the_local_service_serves_the_workbench_only_with_the_flag():
    """The control for the test above: the same harness sees the routes where they are served."""
    local = PROJECT_ROOT / "configs" / "config.yaml"
    result, _ = _service(local, ON)
    assert result == {
        "documented": sorted(V2_PATHS),
        "v1_documented": True,
        "statuses": [200, 200, 200],
        "local_queries": sorted({SUMMARY, ACCOUNTS}),
        "mode": "local",
    }
    result, _ = _service(local, {})
    assert (result["documented"], result["statuses"]) == ([], [404, 404, 404])


def test_the_routes_refuse_themselves_outside_a_local_deployment(client, monkeypatch):
    """Mounted into a public demo, each route still answers 404: the mode is read per request."""
    public = load_config(DEPLOY_CONFIG)
    monkeypatch.setattr(preview_api, "load_config", lambda: public)
    for path in (SUMMARY, ACCOUNTS, ACCOUNTS + "/DEMO-ACC-000001"):
        assert client.get(path).status_code == 404


def test_the_v2_openapi_text_makes_no_causal_claim(app):
    from tests.test_wording import _offending

    app.openapi_schema = None
    assert not _offending(json.dumps(app.openapi()))


def test_the_default_openapi_schema_has_no_v2_path():
    """The front end's types are generated from this schema, with the gate off."""
    from churnsense.api import main as api_main

    assert preview_api.FLAG not in os.environ
    paths = _paths(api_main.app)
    assert {"/api/customers", "/predict"} <= paths  # an empty schema would prove nothing
    assert not [p for p in paths if p.startswith(PREFIX)]


FRONTEND = PROJECT_ROOT / "frontend"
#: Where the V2 Preview's front end lives, and its generated schema.
V2_FRONT_END = FRONTEND / "src" / "v2"
V2_SCHEMA = FRONTEND / "src" / "api" / "v2.schema.d.ts"
#: The dashboard's only ways into the preview, both behind the build-time switch
#: (src/v2/flag.ts): the app loads the workspace, the sidebar shows its link.
V2_ENTRY_IMPORTS = {
    FRONTEND / "src" / "app" / "App.tsx": {"../v2/flag", "../v2/Workspace"},
    FRONTEND / "src" / "components" / "shell" / "Sidebar.tsx": {
        "../../v2/EntryLink",
        "../../v2/flag",
    },
}
_V2_IMPORT = re.compile(r"""['"](\.{1,2}/(?:\.\./)*v2/[^'"]*)['"]""")


def _front_end_sources() -> list[Path]:
    return [p for p in (FRONTEND / "src").rglob("*") if p.is_file()]


def test_no_dashboard_code_calls_or_computes_v2():
    """V2 code lives under src/v2/ alone: no dashboard file asks for /api/v2 or names a V2 figure.

    Every business number is the API's, and only the preview's own pages show one.
    """
    outside = [
        p
        for p in _front_end_sources()
        if not p.is_relative_to(V2_FRONT_END)
        and p not in (V2_SCHEMA, FRONTEND / "src" / "api" / "schema.d.ts")
    ]
    assert outside
    found = [
        p.relative_to(FRONTEND).as_posix()
        for p in outside
        if (text := p.read_text(errors="ignore"))
        and (
            "/api/v2" in text or "exposed_mrr" in text or "/v2/" in _without_entry_imports(p, text)
        )
    ]
    assert found == []


def _without_entry_imports(path: Path, text: str) -> str:
    """``text`` with the imports of the preview this file is allowed (``V2_ENTRY_IMPORTS``) removed."""
    allowed = V2_ENTRY_IMPORTS.get(path, set())
    return _V2_IMPORT.sub(lambda m: "" if m.group(1) in allowed else m.group(0), text)


def test_the_dashboard_enters_the_preview_only_through_its_switch():
    """Only App.tsx and Sidebar.tsx import the preview, and only its switch and entry points."""
    importers = {
        p: set(_V2_IMPORT.findall(p.read_text(errors="ignore")))
        for p in _front_end_sources()
        if not p.is_relative_to(V2_FRONT_END) and p.suffix in {".ts", ".tsx"}
    }
    assert {p: found for p, found in importers.items() if found} == V2_ENTRY_IMPORTS
    app = (FRONTEND / "src" / "app" / "App.tsx").read_text()
    # The lazy import sits behind the build-time switches themselves - the local preview's
    # and the public demo's, read in App.tsx - so a default build drops it.
    assert (
        "import.meta.env.VITE_CHURNSENSE_V2_PREVIEW === '1' || "
        "import.meta.env.VITE_CHURNSENSE_V2_PUBLIC === '1' ? lazy(() => import('../v2/Workspace'))"
        in (" ".join(app.split()))
    )


def _built_chunks() -> list[Path]:
    return sorted((FRONTEND / "dist" / "assets").glob("*.js"))


@pytest.mark.skipif(
    os.environ.get("CHURNSENSE_REQUIRE_FRONTEND_BUILD") != "1" and not _built_chunks(),
    reason="the front end is not built (make frontend)",
)
def test_the_built_front_end_has_no_v2_preview():
    """A default build (the one every deployment serves) holds no V2 page, link or request."""
    chunks = _built_chunks()
    assert chunks, "frontend/dist/assets holds no chunk"
    found = {
        p.name: marker
        for p in chunks
        for marker in (
            "/v2/portfolio/summary",
            "/v2/imports/preview",
            "/v2/workflow",
            "V2 Preview",
            "exposed_mrr",
            "illustrative only, not real customer results",
        )
        if marker in p.read_text(errors="ignore")
    }
    assert found == {}


# --- the service's own layers still stand in front -------------------------------------------


def test_another_host_site_or_machine_is_refused(app, client):
    assert client.get(SUMMARY, headers={"Host": "evil.example"}).status_code == 400
    assert client.get(ACCOUNTS, headers={"Origin": "https://evil.example"}).status_code == 403
    assert client.get(ACCOUNTS, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
    remote = TestClient(app, base_url=LOCAL, client=("203.0.113.9", 50000))
    assert remote.get(SUMMARY).status_code == 403


def test_every_answer_carries_the_security_headers_and_the_csp(client):
    from churnsense.api import middleware

    for answer in (client.get(SUMMARY), client.get(ACCOUNTS + "/DEMO-ACC-999999")):
        for name, value in middleware.SECURITY_HEADERS.items():
            assert answer.headers[name] == value


def test_a_body_gets_the_small_limit_not_the_upload_one(app, client):
    from churnsense.api import middleware

    limit = middleware.BodySizeLimit(lambda *_: None, max_bytes=5 * 1_048_576)
    for path in (SUMMARY, ACCOUNTS, ACCOUNTS + "/DEMO-ACC-000001"):
        assert limit.limit_for(path, app) == middleware.SMALL_BODY_BYTES
    big = b"x" * (middleware.SMALL_BODY_BYTES + 1)
    assert client.request("GET", ACCOUNTS, content=big).status_code == 413


def test_the_list_and_the_summary_spend_the_query_budget(client, monkeypatch):
    from churnsense.api import middleware
    from churnsense.config import RateLimit

    monkeypatch.setattr(middleware, "RATE_LIMITS", {"query": RateLimit(burst=1, per_seconds=3600)})
    assert client.get(SUMMARY).status_code == 200
    answer = client.get(ACCOUNTS)
    assert answer.status_code == 429 and "Retry-After" in answer.headers
    # One account is generated alone, so it is not budgeted, as V1's one customer is not.
    assert client.get(ACCOUNTS + "/DEMO-ACC-000001").status_code == 200


def test_v1_paths_and_budgets_are_unchanged(app):
    from churnsense.api import middleware, spa

    served = _paths(app)
    assert {"/api/customers", "/api/batch/score", "/predict", "/health"} <= served
    assert {"/api/batch/score", "/api/predict/batch", "/predict/batch"} == middleware.BATCH_PATHS
    assert not {path for _, path in middleware.RATE_LIMITED} & V2_PATHS
    assert not set(spa.PAGES) & V2_PATHS


# --- the portfolio summary ---------------------------------------------------------------------


def test_the_summary_is_the_books_own_numbers(client):
    body = client.get(SUMMARY).json()
    book = workbench.load_book()
    assessed = [e for e in book.entries if e.assessment.assessed]
    assert body["total_accounts"] == 500
    assert body["eligible_accounts"] == len(assessed)
    assert body["excluded_accounts"] == 500 - len(assessed)
    assert sum(body["not_assessed"].values()) == body["excluded_accounts"]
    assert sum(body["levels"].values()) == body["eligible_accounts"]
    assert sum(c["accounts"] for c in body["currencies"]) == 500
    for c in body["currencies"]:
        attention, watch = Decimal(c["attention_mrr"]), Decimal(c["watch_mrr"])
        assert Decimal(c["exposed_mrr"]) == attention + watch
        assert Decimal(c["active_mrr"]) == attention + watch + Decimal(c["no_signals_mrr"])
        own = [e for e in assessed if e.latest.currency == c["currency"]]
        assert Decimal(c["active_mrr"]) == sum((e.latest.mrr for e in own), Decimal(0))
        assert all(isinstance(c[k], str) for k in c if k.endswith("_mrr"))
    assert body["methodology"]["method"] == "rules"
    assert body["methodology"]["method_version"] == risk.METHOD_VERSION
    assert [r["code"] for r in body["methodology"]["rules"]] == list(risk.RULE_ORDER)
    assert body["dataset"]["source"] == "synthetic"
    assert client.get(SUMMARY).json() == body  # deterministic


def test_the_summary_counts_the_accounts_each_rule_marks(client):
    """Counted again from the dataset itself, without the summary's code or its book."""
    marked: dict[str, set[str]] = {code: set() for code in risk.RULE_ORDER}
    statuses: dict[str, str] = {}
    for account in synthetic.iter_accounts():
        assessment = risk.assess(account.latest, account.snapshots[:-1])
        if not assessment.assessed:
            assert not assessment.indicators
            continue
        statuses[account.account_id] = account.latest.status
        for indicator in assessment.indicators:
            marked[indicator.code].add(account.account_id)

    body = client.get(SUMMARY).json()
    counts = {r["code"]: r["accounts"] for r in body["rule_counts"]}
    assert [r["code"] for r in body["rule_counts"]] == list(risk.RULE_ORDER)
    assert counts == {code: len(ids) for code, ids in marked.items()}
    # An account under two rules is in both counts: they add up to no number of accounts.
    signalled = body["levels"]["attention"] + body["levels"]["watch"]
    assert len(set().union(*marked.values())) == signalled < sum(counts.values())
    # The rule on renewals marks both of its windows.
    assert counts["renewal_due"] == sum(w["accounts"] for w in body["renewals"])
    # "346 active, 49 past due" on the page: the rule marks the past due accounts, all of them
    # and no other, and the rest of the assessed ones are active.
    assert counts["payment_past_due"] == list(statuses.values()).count("past_due")
    assert body["eligible_accounts"] - counts["payment_past_due"] == list(statuses.values()).count(
        "active"
    )


def test_the_later_fields_are_optional_beside_the_old_ones(app):
    schemas = app.openapi()["components"]["schemas"]
    summary = schemas["PortfolioSummary"]
    later = {"rule_counts", "first_week_renewals"}
    assert later <= set(summary["properties"])
    assert set(summary["required"]) == set(summary["properties"]) - later


def test_the_summary_matches_a_hand_worked_book(client, monkeypatch):
    later = AS_OF + timedelta(days=40)
    entries = [
        snap(account_external_id="DEMO-ACC-900001", mrr=Decimal("0.10"), status="past_due"),
        snap(account_external_id="DEMO-ACC-900002", mrr=Decimal("0.20"), renewal_date=later),
        snap(account_external_id="DEMO-ACC-900003", currency="EUR", mrr=Decimal("7.00")),
        snap(account_external_id="DEMO-ACC-900004", mrr=Decimal(0), status="trialing"),
    ]
    book = workbench.Book(
        workbench.dataset_info(), tuple(workbench.Entry(s, risk.assess(s)) for s in entries)
    )
    monkeypatch.setattr(workbench, "load_book", lambda: book)
    body = client.get(SUMMARY).json()
    assert body["levels"] == {"attention": 1, "watch": 1, "no_signals": 1}
    assert body["not_assessed"] == {"trialing": 1, "paused": 0, "canceled": 0}
    eur, usd = body["currencies"]
    assert (eur["currency"], eur["active_mrr"], eur["exposed_mrr"]) == ("EUR", "7.00", "0")
    assert {k: usd[k] for k in ("active_mrr", "attention_mrr", "watch_mrr", "exposed_mrr")} == {
        "active_mrr": "0.30",
        "attention_mrr": "0.10",
        "watch_mrr": "0.20",
        "exposed_mrr": "0.30",
    }
    assert (usd["accounts"], usd["eligible_accounts"], usd["excluded_accounts"]) == (3, 2, 1)
    assert [w["accounts"] for w in body["renewals"]] == [0, 1]
    # No account is under a rule that did not fire: a count of zero is said, not left out.
    assert {r["code"]: r["accounts"] for r in body["rule_counts"]} == {
        "payment_past_due": 1,
        "renewal_due": 1,
        "inactivity": 0,
        "sessions_decline": 0,
        "key_actions_decline": 0,
        "low_active_user_coverage": 0,
    }


def test_no_number_adds_two_currencies(client):
    body = client.get(SUMMARY).json()
    assert len(body["currencies"]) == 3
    assert not [k for k in body if "mrr" in k]
    assert "not predicted revenue loss" in body["definitions"]["exposed_mrr"]


# --- the account list -------------------------------------------------------------------------


def _expected_priority(rows):
    rank = {"attention": 0, "watch": 1, "no_signals": 2, None: 3}
    return sorted(
        rows,
        key=lambda r: (
            rank[r["assessment"]["level"]],
            r["days_to_renewal"] is None,
            r["days_to_renewal"] or 0,
            r["account_id"],
        ),
    )


def test_the_default_order_is_priority_with_a_stable_tie_break(client):
    rows = _all_rows(client)
    assert len(rows) == 500 and len({r["account_id"] for r in rows}) == 500
    assert rows == _expected_priority(rows)
    levels = [r["assessment"]["level"] for r in rows]
    assert levels.index("watch") > levels.index("attention")
    assert levels[-1] is None  # not assessed comes last
    assert _all_rows(client) == rows


# --- the order of the calls -------------------------------------------------------------------


def _group_by_hand(row) -> int | None:
    """The four groups as the rules state them, read from the answer's own signals."""
    signals = [i["code"] for i in row["assessment"]["indicators"]]
    if row["assessment"]["level"] != "attention":
        return None
    if "renewal_due" in signals and len(signals) >= 2:
        return 1
    if "payment_past_due" in signals:
        return 2
    return 3 if signals == ["renewal_due"] else 4


def _by_hand(rows) -> list[str]:
    rank = {"attention": 0, "watch": 1, "no_signals": 2, None: 3}

    def key(row):
        group, days = _group_by_hand(row), row["days_to_renewal"]
        more_first = -len(row["assessment"]["indicators"]) if group else 0
        near = (days is None, days or 0)
        return (rank[row["assessment"]["level"]], group or 0, *near, more_first, row["account_id"])

    return [row["account_id"] for row in sorted(rows, key=key)]


def test_the_call_order_puts_the_four_groups_of_attention_first(client):
    rows = _all_rows(client, sort="call_order")
    assert [r["account_id"] for r in rows] == _by_hand(_all_rows(client))
    assert [r["call_group"] for r in rows] == [_group_by_hand(r) for r in rows]
    counted = Counter(r["call_group"] for r in rows)
    assert [counted[g] for g in (1, 2, 3, 4)] == [33, 41, 28, 82]  # counted by the owner
    assert sum(counted[g] for g in (1, 2, 3, 4)) == 184
    assert [r["account_id"] for r in rows[:5]] == [
        "DEMO-ACC-000404",
        "DEMO-ACC-000316",
        "DEMO-ACC-000306",
        "DEMO-ACC-000261",
        "DEMO-ACC-000269",
    ]
    first = client.get(ACCOUNTS, params={"sort": "call_order"}).json()["rows"]
    assert len(first) == 25 and {r["call_group"] for r in first} == {1}
    late = [r for r in first if r["status"] == "past_due"]
    assert len(late) == 6
    # Below attention the order is ``priority``'s, more signals or not.
    below = [r["account_id"] for r in rows[184:]]
    assert below == [r["account_id"] for r in _all_rows(client)[184:]]


def _entry(number: int, *codes: str, renews_in: int | None = None, watch: bool = False):
    """An account with these signals and no other; the first is attention unless ``watch``."""
    level = "watch" if watch else "attention"
    indicators = tuple(
        SimpleNamespace(code=code, severity="watch" if at else level)
        for at, code in enumerate(codes)
    )
    level = level if codes else "no_signals"
    return SimpleNamespace(
        latest=SimpleNamespace(account_external_id=f"A-{number}"),
        assessment=SimpleNamespace(level=level, indicators=indicators),
        days_to_renewal=renews_in,
    )


def test_inside_a_group_the_nearest_renewal_then_more_signals_then_the_id():
    listed = [
        _entry(9, "sessions_decline"),
        _entry(8, "sessions_decline", "inactivity"),
        _entry(7, "sessions_decline", renews_in=200),
        _entry(6, "payment_past_due", renews_in=90),
        _entry(5, "payment_past_due"),
        _entry(4, "renewal_due", renews_in=3),
        # The renewal rule at watch, 31 to 60 days away, is the renewal rule all the same.
        _entry(3, "payment_past_due", "renewal_due", renews_in=45),
        _entry(2, "renewal_due", "inactivity", renews_in=12),
        _entry(1, "renewal_due", "inactivity", "sessions_decline", renews_in=12),
        _entry(0, "renewal_due", "inactivity", renews_in=12),
        _entry(12, "renewal_due", "inactivity", renews_in=40, watch=True),
        _entry(11, "inactivity", renews_in=61, watch=True),
        _entry(10),
    ]
    ordered = workbench._ordered(listed, "call_order")
    assert [e.latest.account_external_id for e in ordered] == [
        f"A-{n}" for n in (1, 0, 2, 3, 6, 5, 4, 7, 8, 9, 12, 11, 10)
    ]
    groups = [workbench.call_group(e.assessment) for e in ordered]
    assert groups == [1, 1, 1, 1, 2, 2, 3, 4, 4, 4, None, None, None]


@pytest.mark.parametrize(
    "filters",
    [
        {},
        {"currency": "EUR"},
        {"level": "attention", "segment": "SMB"},
        {"level": "watch"},
        {"renewal_within_days": 30},
        {"status": ["trialing", "past_due"]},
        {"q": "no such account"},
    ],
    ids=lambda f: ",".join(f) or "all",
)
def test_every_heading_counts_the_whole_filtered_list(client, filters):
    rows = _all_rows(client, sort="call_order", **filters)
    held = Counter((r["assessment"]["level"], r["call_group"]) for r in rows)
    headings = [
        *[("attention", g) for g in (1, 2, 3, 4)],
        *[(level, None) for level in ("watch", "no_signals", None)],
    ]
    for page in (1, 2):
        params = {**filters, "sort": "call_order", "page": page, "page_size": 10}
        body = client.get(ACCOUNTS, params=params).json()
        assert [(g["level"], g["call_group"]) for g in body["groups"]] == headings
        assert [g["accounts"] for g in body["groups"]] == [held[h] for h in headings]
        assert sum(g["accounts"] for g in body["groups"]) == body["total"] == len(rows)


@pytest.mark.parametrize("sort", [None, "priority", "renewal_asc", "mrr_desc"])
def test_no_other_order_says_a_word_of_the_groups(client, sort):
    """Every other answer has each field it had, at every depth, and neither of the new ones."""
    params = {"currency": "EUR", **({"sort": sort} if sort else {})}
    body = client.get(ACCOUNTS, params=params).json()
    page = workbench.account_page(
        workbench.load_book(), workbench.Filters(currency="EUR"), sort or "priority", 1, 25
    ).model_dump(mode="json")
    assert page.pop("groups") is None
    assert {row.pop("call_group") for row in page["rows"]} == {None}
    assert body == page and len(body["rows"]) == 25


def test_the_call_order_leaves_out_none_of_the_other_fields(client):
    def fields(value):
        if isinstance(value, dict):
            return {name: fields(inner) for name, inner in value.items()}
        return [fields(value[0])] if isinstance(value, list) and value else None

    ordered = client.get(ACCOUNTS, params={"sort": "call_order"}).json()
    usual = client.get(ACCOUNTS).json()
    assert ordered.pop("groups")
    for shown in ordered["rows"]:
        shown.pop("call_group")
    by_id = {r["account_id"]: r for r in _all_rows(client)}
    assert ordered["rows"] == [by_id[r["account_id"]] for r in ordered["rows"]]
    assert fields({**ordered, "rows": []}) == fields({**usual, "rows": []})


def test_the_call_order_is_called_an_order_and_never_a_better_guess(app):
    app.openapi_schema = None
    schema = app.openapi()
    said = json.dumps(
        [
            schema["paths"][ACCOUNTS]["get"]["description"],
            schema["components"]["schemas"]["AccountRow"]["properties"]["call_group"],
            schema["components"]["schemas"]["AccountPage"]["properties"]["groups"],
            schema["components"]["schemas"]["ListGroup"],
        ]
    ).casefold()
    assert "order of work" in said
    for claim in ("accura", "precis", "better", "likel", "more churn", "risk of"):
        assert claim not in said


def test_renewal_ascending_puts_accounts_without_a_renewal_last(client):
    rows = _all_rows(client, sort="renewal_asc")
    days = [r["days_to_renewal"] for r in rows]
    known = [d for d in days if d is not None]
    assert days[: len(known)] == sorted(known)
    assert all(d is None for d in days[len(known) :])
    for r in rows:
        if r["assessment"]["eligibility"] == "not_assessed":
            assert r["days_to_renewal"] is None


def test_mrr_sorting_needs_one_currency(client):
    answer = client.get(ACCOUNTS, params={"sort": "mrr_desc"})
    assert answer.status_code == 422
    assert answer.json()["error"] == "invalid_input"
    assert "currency" in answer.json()["detail"]
    rows = _all_rows(client, sort="mrr_desc", currency="EUR")
    assert {r["currency"] for r in rows} == {"EUR"}
    keys = [(-Decimal(r["mrr"]), r["account_id"]) for r in rows]
    assert keys == sorted(keys)


def test_filters_agree_with_the_summary(client):
    summary = client.get(SUMMARY).json()
    for level, count in summary["levels"].items():
        body = client.get(ACCOUNTS, params={"level": level}).json()
        assert body["total"] == count
        assert {r["assessment"]["level"] for r in body["rows"]} == {level}
    body = client.get(ACCOUNTS, params={"level": "not_assessed"}).json()
    assert body["total"] == summary["excluded_accounts"]
    assert {r["assessment"]["eligibility"] for r in body["rows"]} == {"not_assessed"}
    both = client.get(ACCOUNTS, params=[("level", "watch"), ("level", "attention")]).json()
    assert both["total"] == summary["levels"]["attention"] + summary["levels"]["watch"]
    assert both["filters"]["level"] == ["attention", "watch"]
    for c in summary["currencies"]:
        assert (
            client.get(ACCOUNTS, params={"currency": c["currency"]}).json()["total"]
            == (c["accounts"])
        )
    soon = client.get(ACCOUNTS, params={"renewal_within_days": 30}).json()
    assert soon["total"] == summary["renewals"][0]["accounts"]
    sixty = _all_rows(client, renewal_within_days=60)
    assert len(sixty) == sum(w["accounts"] for w in summary["renewals"])
    assert all(0 <= r["days_to_renewal"] <= 60 for r in sixty)


def test_status_segment_and_search_filters(client):
    rows = _all_rows(client, status=["paused", "canceled"])
    assert {r["status"] for r in rows} == {"paused", "canceled"}
    assert all(r["assessment"]["eligibility"] == "not_assessed" for r in rows)
    enterprise = _all_rows(client, segment="Enterprise")
    assert enterprise and {r["segment"] for r in enterprise} == {"Enterprise"}
    # A typed name: letter case and surrounding spaces do not matter, a part of a name does.
    for typed in ("enterprise", " ENTERPRISE "):
        same = client.get(ACCOUNTS, params={"segment": typed}).json()["total"]
        assert same == len(enterprise)
    assert client.get(ACCOUNTS, params={"segment": "Enter"}).json()["total"] == 0
    padded = client.get(ACCOUNTS, params={"q": " DEMO-ACC-000042 "}).json()
    assert [r["account_id"] for r in padded["rows"]] == ["DEMO-ACC-000042"]
    blank = client.get(ACCOUNTS, params={"q": "   "}).json()
    assert blank["total"] == client.get(ACCOUNTS).json()["total"]
    one = client.get(ACCOUNTS, params={"q": "demo-acc-000042"}).json()
    assert [r["account_id"] for r in one["rows"]] == ["DEMO-ACC-000042"]
    name = synthetic.generate_account(42).latest.account_name
    by_name = client.get(ACCOUNTS, params={"q": name.upper()}).json()
    assert "DEMO-ACC-000042" in [r["account_id"] for r in by_name["rows"]]
    assert client.get(ACCOUNTS, params={"q": "no such account"}).json()["total"] == 0


def test_pagination_is_bounded_and_clamped(client):
    first = client.get(ACCOUNTS, params={"page_size": 100}).json()
    assert (first["page"], first["pages"], len(first["rows"])) == (1, 5, 100)
    past = client.get(ACCOUNTS, params={"page": 99, "page_size": 100}).json()
    assert past["page"] == 5 and past["rows"] == _all_rows(client)[400:]
    empty = client.get(ACCOUNTS, params={"q": "nothing matches"}).json()
    assert (empty["total"], empty["page"], empty["pages"], empty["rows"]) == (0, 1, 1, [])


@pytest.mark.parametrize(
    "params",
    [
        {"page_size": 101},
        {"page_size": 0},
        {"page": 0},
        {"level": "high"},
        {"status": "churned"},
        {"currency": "usd"},
        {"sort": "probability"},
        {"renewal_within_days": -1},
        {"q": "x" * 101},
        {"segment": "bad\x01value"},
    ],
)
def test_an_unsupported_value_is_refused(client, params):
    answer = client.get(ACCOUNTS, params=params)
    assert answer.status_code == 422
    assert set(answer.json()) == {"error", "detail", "problems"}


@pytest.mark.parametrize(
    ("path", "params"),
    [
        (ACCOUNTS, {"risk_level": "attention"}),
        (ACCOUNTS, [("currency", "USD"), ("currency", "EUR")]),
        (ACCOUNTS, [("sort", "priority"), ("sort", "mrr_desc")]),
        (SUMMARY, {"currency": "USD"}),
        (ACCOUNTS + "/DEMO-ACC-000001", {"seed": "1"}),
    ],
)
def test_an_unknown_or_repeated_parameter_is_refused_not_ignored(client, path, params):
    answer = client.get(path, params=params)
    assert answer.status_code == 422
    assert answer.json()["error"] == "invalid_input"


def test_a_row_carries_its_assessment_and_context(client):
    rows = client.get(ACCOUNTS, params={"page_size": 100}).json()["rows"]
    for r in rows:
        a = r["assessment"]
        assert a["method"] == "rules" and a["method_version"] == risk.METHOD_VERSION
        assert r["next_step_context"]
        if a["level"] == "attention":
            assert any(i["severity"] == "attention" for i in a["indicators"])
            assert r["next_step_context"].startswith("Attention: ")
        for key in ("owner", "task_status", "case_status", "playbook"):
            assert key not in r


# --- one account --------------------------------------------------------------------------------


def test_an_account_has_its_snapshot_assessment_and_history(client):
    account = synthetic.generate_account(3)
    body = client.get(f"{ACCOUNTS}/{account.account_id}").json()
    assert body["account_id"] == account.account_id
    assert body["latest"]["as_of_date"] == synthetic.DEFAULT_AS_OF.isoformat()
    assert body["latest"]["mrr"] == str(account.latest.mrr)
    assert [h["snapshot"]["as_of_date"] for h in body["history"]] == [
        s.as_of_date.isoformat() for s in account.snapshots
    ]
    assert body["history"][-1]["assessment"] == body["assessment"]
    assert body["history"][0]["assessment"]["trend_compared_with"] is None
    for entry in body["history"]:
        assert entry["assessment"]["as_of_date"] == entry["snapshot"]["as_of_date"]
    expected = [workbench.assessment_out(a) for a in risk.assess_history(account.snapshots)]
    assert [h["assessment"] for h in body["history"]] == [
        e.model_dump(mode="json") for e in expected
    ]
    sub = body["subscription"]
    assert sub["currency"] == account.latest.currency
    if account.latest.customer_since:
        assert sub["tenure_days"] == (AS_OF - account.latest.customer_since).days


def test_an_account_not_assessed_says_why(client):
    canceled = next(a for a in synthetic.generate() if a.latest.status == "canceled")
    body = client.get(f"{ACCOUNTS}/{canceled.account_id}").json()
    a = body["assessment"]
    assert (a["eligibility"], a["level"], a["indicators"]) == ("not_assessed", None, [])
    assert "Canceled" in a["not_assessed_reason"]
    assert body["subscription"]["days_to_renewal"] is None
    assert body["subscription"]["canceled_at"] is not None


@pytest.mark.parametrize("account_id", ["DEMO-ACC-000501", "DEMO-ACC-000000", "SYN-1", "x"])
def test_a_missing_account_is_the_structured_404(client, account_id):
    answer = client.get(f"{ACCOUNTS}/{account_id}")
    assert answer.status_code == 404
    assert answer.json() == {
        "error": "not_found",
        "detail": "No account with that ID.",
        "problems": [],
    }


def test_an_overlong_id_is_refused(client):
    assert client.get(f"{ACCOUNTS}/{'A' * 129}").status_code == 422


def _keys(value) -> set[str]:
    if isinstance(value, dict):
        return set(value) | {k for v in value.values() for k in _keys(v)}
    if isinstance(value, list):
        return {k for v in value for k in _keys(v)}
    return set()


def test_no_response_has_a_probability_score_or_outcome(client):
    bodies = [
        client.get(SUMMARY).json(),
        client.get(ACCOUNTS, params={"page_size": 100}).json(),
        client.get(f"{ACCOUNTS}/DEMO-ACC-000010").json(),
    ]
    for body in bodies:
        keys = _keys(body)
        banned = ("probab", "score", "churned", "label", "outcome", "predict")
        assert not {k for k in keys if any(w in k for w in banned)}


# --- the Data Hub and the Workbench are not connected ----------------------------------------


def test_an_upload_to_the_preview_never_reaches_the_workbench(client):
    before = (client.get(SUMMARY).json(), client.get(f"{ACCOUNTS}/DEMO-ACC-000001").json())
    upload = payload(
        [row(account_external_id="DEMO-ACC-000001", mrr="999999.99", status="past_due")]
    )
    answer = client.post(preview_api.PREVIEW_PATH, files={"file": ("a.csv", upload, "text/csv")})
    assert answer.status_code == 200 and answer.json()["committed"] is False
    after = (client.get(SUMMARY).json(), client.get(f"{ACCOUNTS}/DEMO-ACC-000001").json())
    assert before == after


# --- nothing is read from or written to disk; nothing is kept ---------------------------------

_OPENED: list[list[tuple]] = []


def _audit(event: str, args: tuple) -> None:
    if _OPENED and event in {"open", "tempfile.mkstemp", "tempfile.mkdtemp", "os.mkdir"}:
        _OPENED[-1].append((event, *args[:1]))


sys.addaudithook(_audit)


def test_the_audit_hook_sees_an_open():
    """The control: without it, an empty list below would prove nothing."""
    _OPENED.append([])
    try:
        Path(__file__).read_bytes()
    finally:
        events = _OPENED.pop()
    assert events


def test_the_reads_open_no_file_and_load_no_model_or_book(client):
    from churnsense.api import state

    client.get(SUMMARY)  # the configuration is read and cached by the service, as V1's is
    state.get_predictor.cache_clear()
    _OPENED.append([])
    try:
        assert client.get(SUMMARY).status_code == 200
        assert client.get(ACCOUNTS, params={"page_size": 100}).status_code == 200
        assert client.get(f"{ACCOUNTS}/DEMO-ACC-000250").status_code == 200
        assert client.get(f"{ACCOUNTS}/DEMO-ACC-000999").status_code == 404
    finally:
        events = _OPENED.pop()
    assert events == []
    assert state.get_predictor.cache_info().currsize == 0
    assert state._built is None


def test_no_module_keeps_anything_between_requests(client):
    from churnsense.workspace import portfolio, snapshot

    modules = (workbench_api, workbench, synthetic, risk, portfolio, snapshot, preview_api)
    before = {m.__name__: dict(vars(m)) for m in modules}
    client.get(SUMMARY)
    client.get(ACCOUNTS, params={"level": "attention"})
    client.get(f"{ACCOUNTS}/DEMO-ACC-000001")
    after = {m.__name__: dict(vars(m)) for m in modules}
    assert before.keys() == after.keys()
    for name in before:
        assert before[name].keys() == after[name].keys()
        assert all(before[name][k] is after[name][k] for k in before[name]), name
    assert risk.Rules() == risk.RULES


def test_every_cancellation_reason_has_words_on_the_account_page():
    """The page shows a reason in the reader's language, never the contract's code."""
    import re

    copy = (PROJECT_ROOT / "frontend" / "src" / "v2" / "copy.ts").read_text(encoding="utf-8")
    table = copy[copy.index("export const CANCELLATION_REASON") :]
    table = table[: table.index("};")]
    worded = set(re.findall(r"^\s+([a-z_]+):", table, re.MULTILINE))
    assert worded == set(contract.CANCELLATION_REASONS)
