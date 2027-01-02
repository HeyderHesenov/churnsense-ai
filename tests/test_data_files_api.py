"""``POST /api/v2/imports/files`` and the example's two reads: what guards them, what they keep.

The checks themselves are in ``tests/test_data_files.py``. Here: the form, the limits, the slot,
that nothing is written or logged, and that the example is served only where its history is.
"""

from __future__ import annotations

import io
import json
import logging
import zipfile
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import State

from churnsense.config import PROJECT_ROOT, load_config
from churnsense.exceptions import SchemaValidationError
from churnsense.workspace import api as preview_api
from churnsense.workspace.data_files import api as files_api
from churnsense.workspace.data_files import checks, columns, contracts
from tests.data_files_csv import Rows, body, whole
from tests.test_workspace_api import LOCAL, LOOPBACK, ON, _Opened, _writes

PATH = files_api.FILES_PATH
SECRET = "SECRET-91c2"


def sent(rows: Rows) -> dict:
    return {n: (f"{n}.csv", body(r), "text/csv") for n, r in rows.items()}


def small() -> Rows:
    rows = whole()
    return {"accounts": rows["accounts"], "subscriptions": rows["subscriptions"]}


@pytest.fixture
def app(monkeypatch) -> Iterator:
    """The service's own application with the local preview installed, for this test only."""
    from churnsense.api import main as api_main

    application = api_main.app
    routes = list(application.router.routes)
    monkeypatch.setattr(application, "state", State(dict(application.state._state)))
    application.openapi_schema = None
    assert preview_api.install(application, ON)
    yield application
    application.router.routes[:] = routes
    application.openapi_schema = None


@pytest.fixture
def client(app, monkeypatch) -> TestClient:
    from churnsense.api import middleware

    monkeypatch.setattr(middleware, "RATE_LIMITS", {})
    return TestClient(app, base_url=LOCAL, client=LOOPBACK)


@pytest.fixture
def with_history(history, request) -> TestClient:
    """The client, made once ``history`` has changed which accounts are shown."""
    return request.getfixturevalue("client")


# --- the form -----------------------------------------------------------------------------------


def test_seven_files_are_checked_together_by_the_same_code(client):
    rows = whole()
    answer = client.post(PATH, files=sent(rows))
    assert answer.status_code == 200
    read = [columns.read(n, body(r), max_columns=1000, max_rows=10**6) for n, r in rows.items()]
    assert answer.json() == json.loads(checks.Checker(read).answer().model_dump_json())
    assert answer.json()["committed"] is False and answer.json()["example"] is False


def test_choices_and_a_mapping_for_one_file_are_read_from_the_form(client):
    rows = whole()
    rows["accounts"][0]["signup_at"] = "03/04/2025"
    rows["invoices"] = [
        {("total" if k == "amount" else k): v for k, v in r.items()} for r in rows["invoices"]
    ]
    rows["invoices"][0]["total"] = "-1.00"
    for r in rows["invoices"]:
        r["status"] = "Settled"
    mapping = {"invoice_id": "invoice_id", "account_id": "account_id", "issued_at": "issued_at"}
    data = {
        "mapping.invoices": json.dumps({**mapping, "total": "amount", "status": "status"}),
        "status_mapping.invoices": json.dumps({"Settled": "paid"}),
        "date_order": "month_first",
        "negative_amounts": "refund",
    }
    answer = client.post(PATH, files=sent(rows), data=data).json()
    assert answer["choices"]["waiting"] == []
    assert answer["choices"]["date_order"] == "month_first"
    invoices = next(f for f in answer["files"] if f["file"] == "invoices")
    assert (invoices["status"], invoices["accepted"]) == ("valid", len(rows["invoices"]))


@pytest.mark.parametrize("missing", contracts.REQUIRED_FILES)
def test_accounts_and_subscriptions_are_required_and_the_missing_one_is_named(client, missing):
    files = sent(whole())
    del files[missing]
    answer = client.post(PATH, files=files)
    assert answer.status_code == 422
    assert f"{missing}.csv is missing" in answer.text


@pytest.mark.parametrize(
    "extra",
    [
        {"files": {"customers": ("customers.csv", b"a\n1\n", "text/csv")}},
        {"data": {"date_order": "year_first"}},
        {"data": {"negative_amounts": ""}},
        {"data": {"mapping.customers": "{}"}},
        {"data": {"mapping.accounts": "x" * (preview_api.FIELD_BYTES + 1)}},
        {"data": {"nps_surveys": "text where a file goes"}},
        {"files": {"mapping.accounts": ("m.json", b"{}", "application/json")}},
    ],
)
def test_a_form_that_is_not_this_one_is_refused(client, extra):
    files = {**sent(small()), **extra.get("files", {})}
    answer = client.post(PATH, files=files, data=extra.get("data", {}))
    assert answer.status_code == 422, answer.text[:200]
    assert "customers.csv" not in answer.text


def test_anything_but_a_form_is_refused(client):
    assert client.post(PATH, json={"accounts": []}).status_code == 422


def test_one_file_sent_twice_is_refused_not_chosen_from(client):
    files = [*sent(small()).items(), ("accounts", ("again.csv", b"account_id\nA-1\n", "text/csv"))]
    answer = client.post(PATH, files=files)
    assert answer.status_code == 422
    assert "sent twice" in answer.text and "again.csv" not in answer.text


# --- the limits ---------------------------------------------------------------------------------


def test_the_files_share_the_one_upload_limit(client):
    limit = load_config().api.max_upload_bytes
    half = b"account_id,event_date\n" + b"x" * (limit // 2)
    files = {
        **sent(small()),
        "account_events": ("account_events.csv", half, "text/csv"),
        "nps_surveys": ("nps_surveys.csv", half, "text/csv"),
    }
    answer = client.post(PATH, files=files)
    assert answer.status_code == 413
    assert "together" in answer.text and "5 MB" in answer.text
    envelope = b"x" * (limit + 2 * 1024 * 1024)
    assert client.post(PATH, files={"accounts": ("a.csv", envelope)}).status_code == 413


def test_the_rows_of_all_the_files_are_counted_together():
    rows = small()
    files = {n: body(r) for n, r in rows.items()}
    total = sum(map(len, rows.values()))
    assert files_api.check_files(files, {}, max_columns=100, max_rows=total).result
    with pytest.raises(SchemaValidationError, match=f"more than {total - 1} data rows together"):
        files_api.check_files(files, {}, max_columns=100, max_rows=total - 1)


def test_it_has_the_upload_limit_on_its_exact_path(app):
    from churnsense.api import middleware

    limit = middleware.BodySizeLimit(lambda *_: None)
    envelope = load_config().api.max_upload_bytes + middleware.MULTIPART_OVERHEAD_BYTES
    assert limit.limit_for(PATH, app) == envelope
    for other in (f"{PATH}/", f"{PATH}/x", "/api/v2/imports"):
        assert limit.limit_for(other, app) == middleware.SMALL_BODY_BYTES


def test_it_takes_a_batch_slot_and_gives_it_back(client):
    from churnsense.api import state

    files = sent(small())
    for _ in range(state.BATCH_SLOTS):
        assert state._batch_slots.acquire(blocking=False)
    try:
        busy = client.post(PATH, files=files)
    finally:
        for _ in range(state.BATCH_SLOTS):
            state._batch_slots.release()
    assert (busy.status_code, busy.json()["error"]) == (429, "batch_busy")
    for _ in range(state.BATCH_SLOTS + 1):
        assert client.post(PATH, files=files).status_code == 200


# --- nothing is kept ----------------------------------------------------------------------------


def test_megabytes_leave_nothing_on_the_disk(client):
    """Every file the process opens, in any thread, and the folders before and after."""
    rows = whole()
    rows["usage_weekly"] = [
        {**r, "account_id": f"{r['account_id']}-{'x' * 60}"} for r in rows["usage_weekly"]
    ] * 8
    files = sent(rows)
    assert sum(len(f[1]) for f in files.values()) > 2 * 1_048_576  # past Starlette's own spool
    bad = {**files, "accounts": ("accounts.csv", b"\xff\xfe" * 600_000, "text/csv")}
    folders = [PROJECT_ROOT / n for n in ("site_data", "artifacts", "reports")]
    before = [sorted(f.rglob("*")) for f in folders]
    with _Opened() as events:
        assert client.post(PATH, files=files).status_code == 200
        unread = client.post(PATH, files=bad)
        assert client.post(PATH, files={"accounts": files["accounts"]}).status_code == 422
    assert unread.status_code == 200 and unread.json()["blocked_by"] == ["accounts"]
    assert _writes(events) == []
    assert [sorted(f.rglob("*")) for f in folders] == before


def test_no_value_file_name_or_column_reaches_a_log(client, caplog):
    caplog.set_level(logging.DEBUG)
    rows = whole()
    for r in rows["accounts"]:
        r["contact_email"] = f"{SECRET}@synthetic.example"
    rows["invoices"][0]["status"] = SECRET
    rows["subscriptions"][0]["mrr"] = SECRET
    files = sent(rows)
    files["invoices"] = (f"{SECRET}.csv", files["invoices"][1], "text/csv")
    for data in ({}, {"mapping.invoices": json.dumps({"no such column": "amount"})}):
        answer = client.post(PATH, files=files, data=data)
        assert answer.status_code == 200
        assert SECRET not in answer.text
    assert SECRET not in caplog.text
    ours = [r.getMessage() for r in caplog.records if r.name == files_api.logger.name]
    assert len(ours) == 2 and all(m.startswith("v2 files check: files=7 rows=") for m in ours)
    assert not any(word in caplog.text for word in ("contact_email", "week_start", "no such"))


def test_no_module_keeps_a_file_after_the_request(client):
    modules = (files_api, checks, columns, contracts)
    before = [set(vars(m)) for m in modules]
    client.post(PATH, files=sent(small()))
    assert [set(vars(m)) for m in modules] == before


# --- the example --------------------------------------------------------------------------------


def test_without_the_history_there_is_no_example(client):
    for path in files_api.QUERY_PATHS:
        assert client.get(path).status_code == 404


def test_the_example_is_read_for_each_choice(with_history):
    first = with_history.get(files_api.EXAMPLE_PATH)
    assert first.status_code == 200 and first.json()["example"] is True
    assert first.json()["choices"]["waiting"] == ["date_order", "negative_amounts"]
    chosen = {"date_order": "day_first", "negative_amounts": "refund"}
    answer = with_history.get(files_api.EXAMPLE_PATH, params=chosen).json()
    assert answer["choices"]["waiting"] == []
    assert {k: answer["choices"][k] for k in chosen} == chosen
    assert with_history.get(files_api.EXAMPLE_PATH, params={"date_order": "x"}).status_code == 422


def test_the_downloaded_files_sent_back_give_all_twelve(with_history):
    answer = with_history.get(files_api.SAMPLE_PATH)
    assert answer.headers["content-type"] == "application/zip"
    assert "churnsense-example-files.zip" in answer.headers["content-disposition"]
    with zipfile.ZipFile(io.BytesIO(answer.content)) as z:
        files = {n.removesuffix(".csv"): (n, z.read(n), "text/csv") for n in z.namelist()}
    back = with_history.post(PATH, files=files)
    assert back.status_code == 200
    assert [c["id"] for c in back.json()["result"]["checks"] if not c["found"]] == []
