"""The seven example files: that the checks find every fault the generator put in, and only those.

The generator writes down what it broke (``raw_defects.csv``), beside its hidden truth. That list
is made here, in a folder of the test, to compare with and for nothing else: no code of the
service can read it, and ``test_what_was_broken_is_written_nowhere`` looks for it in the site's
file. No figure is written in this file: each is worked out from the files themselves.
"""

from __future__ import annotations

import csv
import io
import json
import sqlite3
import zipfile
import zlib
from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import get_args

import numpy as np
import pandas as pd
import pytest

from churnsense.saas_history import expected, generate
from churnsense.saas_site import book, example
from churnsense.workspace.data_files import checks, columns, contracts
from churnsense.workspace.data_files import schemas as out

STATES = [
    (order, negative)
    for order in (None, *get_args(out.DateOrder))
    for negative in (None, *get_args(out.NegativeAmounts))
]


@pytest.fixture(scope="module")
def made(history_tables, tmp_path_factory) -> tuple[dict[str, bytes], pd.DataFrame]:
    """The raw files as the generator itself writes them, and its list of what it broke."""
    seed, scale = expected.SITE
    folder = tmp_path_factory.mktemp("example")
    (folder / "raw").mkdir()
    (folder / "hidden").mkdir()
    r = np.random.default_rng([seed, 7])
    some = np.zeros(example.ACCOUNTS_BY_SCALE * scale)
    generate.account_ids({"seg": some, "end": some}, r)
    generate.write_raw(dict(history_tables), r, folder / "raw", folder / "hidden")
    files = {n: (folder / "raw" / f"{n}.csv").read_bytes() for n in contracts.FILES}
    broken = pd.read_csv(folder / "hidden" / "raw_defects.csv", dtype=str, keep_default_na=False)
    return files, broken


@pytest.fixture(scope="module")
def checker(made) -> checks.Checker:
    return checks.Checker(example._read(made[0]), example=True)


@pytest.fixture(scope="module")
def frames(made) -> dict[str, pd.DataFrame]:
    return {
        n: pd.read_csv(io.BytesIO(b), dtype=str, keep_default_na=False) for n, b in made[0].items()
    }


@pytest.fixture(scope="module")
def shown(history_file) -> book.SiteBook:
    return book.SiteBook(history_file)


def _stored(shown, order=None, negative=None) -> dict:
    return json.loads(shown.files_example(order, negative).body)


# --- the faults ---------------------------------------------------------------------------------


def test_every_fault_put_in_is_found_and_nothing_else_is(made, checker):
    """Row by row: what each check found is what the generator's own list says, file by file."""
    _, broken = made
    for name in contracts.FILES:
        judged = checker.judged(name)
        f = judged.file
        keys = [f.column(k) for k in contracts.KEYS[name]]
        listed = broken[broken["table"] == name]
        groups: dict[str, list[int]] = defaultdict(list)
        for g in (*judged.problems, *judged.warnings):
            code = "date_format" if g.code == "date_order_needed" else g.code
            groups[code] += g.rows
        assert {d: int(n) for d, n in listed["defect"].value_counts().items()} == {
            code: len(rows) for code, rows in groups.items()
        }, name
        if len(keys) == 1:
            for code, rows in groups.items():
                mine = sorted(str(keys[0][i]) for i in rows)
                assert mine == sorted(listed[listed["defect"] == code]["row_key"]), (name, code)


def test_the_answer_counts_them_for_each_choice(made, shown):
    _, broken = made
    counts = broken["defect"].value_counts()
    for order, negative in STATES:
        answer = _stored(shown, order, negative)
        found = {c["id"]: c["found"] for c in answer["result"]["checks"]}
        assert set(found) == set(counts.index)
        # Which ends come before their start depends on how the starts are read, and the generator
        # wrote them with the day first: see the next test for the other two states.
        moved = set() if order == "day_first" else {"ended_before_started"}
        assert {f for f, n in counts.items() if found[f] != n} <= moved, (order, negative)
        assert answer["result"]["problems"] == sum(found.values())


def test_the_ready_answers_are_those_of_the_check(checker, shown):
    for order, negative in STATES:
        now = checker.answer(order, negative)
        assert _stored(shown, order, negative) == json.loads(now.model_dump_json())


# --- the figures, worked out from the files another way --------------------------------------------


def _day(text: str, order: str) -> date | None:
    """A date as the file writes it, read by one order; None where it cannot be."""
    if not text:
        return None
    found = pd.to_datetime(
        text, format="%Y-%m-%d" if text[4] == "-" else _format(text, order), errors="coerce"
    )
    return None if pd.isna(found) else found.date()


def _format(text: str, order: str) -> str:
    mark = next(ch for ch in text if not ch.isdigit())
    return mark.join(("%d", "%m", "%Y") if order == "day_first" else ("%m", "%d", "%Y"))


@pytest.mark.parametrize("order", get_args(out.DateOrder))
def test_customers_and_their_mrr_are_those_of_the_file(frames, shown, order):
    answer = _stored(shown, order)
    last = date.fromisoformat(answer["result"]["last_day"])
    s = frames["subscriptions"].drop_duplicates()
    known = set(frames["accounts"]["account_id"])
    sums: dict[str, Decimal] = defaultdict(Decimal)
    who: dict[str, set[str]] = defaultdict(set)
    backwards = 0
    for r in s.itertuples():
        a, b = _day(r.started_at, order), _day(r.ended_at, order)
        backwards += a is not None and b is not None and b < a
        if r.account_id not in known or a is None or (b is not None and b < a):
            continue
        if Decimal(r.mrr) > 0 and a <= last and (b is None or b > last):
            sums[r.currency] += Decimal(r.mrr)
            who[r.currency].add(r.account_id)
    checks_ = {c["id"]: c["found"] for c in answer["result"]["checks"]}
    assert checks_["ended_before_started"] == backwards
    f = next(f for f in answer["files"] if f["file"] == "subscriptions")
    assert [(t["currency"], t["count"], Decimal(t["amount"])) for t in f["totals"]] == [
        (k, len(who[k]), sums[k]) for k in sorted(sums)
    ]
    paying = set().union(*who.values())
    missing = answer["result"]["missing"]
    assert missing["paying"] == len(paying)
    assert missing["paying_never_used"] == len(paying - set(frames["usage_weekly"]["account_id"]))


def test_the_gaps_no_cleaning_fills_are_those_of_the_files(frames, shown):
    missing = _stored(shown)["result"]["missing"]
    surveys = frames["nps_surveys"].drop_duplicates()
    assert missing["surveys"] == len(surveys)
    assert missing["surveys_unanswered"] == (surveys["responded_at"] == "").sum()
    s = frames["subscriptions"].drop_duplicates()
    left = s[(s["product"] == "core") & (s["end_reason"] == "canceled")]
    assert missing["cancellations"] == len(left)
    assert missing["cancellations_without_reason"] == (left["cancellation_reason"] == "").sum()


def test_links_rows_and_pilots_are_those_of_the_files(frames, shown):
    answer = _stored(shown)
    known = set(frames["accounts"]["account_id"])
    for link in answer["result"]["links"]:
        rows = frames[link["file"]].drop_duplicates()
        assert (link["rows"], link["known"]) == (len(rows), rows["account_id"].isin(known).sum())
    for f in answer["files"]:
        raw = frames[f["file"]]
        assert (f["rows"], f["column_count"]) == raw.shape
        assert f["repeated"] == raw.duplicated().sum()
    events = frames["account_events"].groupby("event_type")["account_id"].nunique()
    calls = next(s for s in answer["result"]["supports"] if s["analysis"] == "calls")
    assert (calls["pilot_calls"], calls["pilot_no_calls"]) == tuple(
        events[name] for name in contracts.PILOT_EVENTS
    )


def test_the_weeks_use_was_lost_are_the_only_gaps(history_tables, shown):
    """The generator loses part of every account's use in a few weeks: coverage shows them."""
    weeks = _stored(shown, "day_first")["result"]["coverage"]["weeks"]
    use = history_tables["usage_weekly"].groupby("week_start")["account_id"].nunique()
    usual = use.rolling(9, center=True, min_periods=5).median()
    lost = {str(pd.Timestamp(w).date()) for w in use.index[use < 0.8 * usual]}
    assert lost and {w["week"] for w in weeks if w["gap"]} == lost


# --- the small part, and what is kept -------------------------------------------------------------


def _unzipped(shown) -> dict[str, bytes]:
    answer = shown.files_to_try()
    assert answer.media_type == "application/zip"
    with zipfile.ZipFile(io.BytesIO(answer.body)) as z:
        assert z.testzip() is None
        return {n: z.read(n) for n in z.namelist()}


def test_the_part_to_download_is_rows_of_the_files_with_every_fault_in_it(frames, shown):
    part = _unzipped(shown)
    assert sorted(part) == sorted(f"{n}.csv" for n in contracts.FILES)
    assert sum(map(len, part.values())) < 5 * 1024 * 1024
    for name in contracts.FILES:
        rows = pd.read_csv(io.BytesIO(part[f"{name}.csv"]), dtype=str, keep_default_na=False)
        every = frames[name]
        assert list(rows.columns) == list(every.columns)
        assert set(map(tuple, rows.to_numpy())) <= set(map(tuple, every.to_numpy()))
    read = [
        columns.read(n, part[f"{n}.csv"], max_columns=1000, max_rows=150_000)
        for n in contracts.FILES
    ]
    answer = checks.Checker(read).answer()
    assert all(check.found for check in answer.result.checks)
    assert all(link.state != "not_linked" for link in answer.result.links)
    evidence = answer.choices.date_evidence
    assert evidence.day_first_only and evidence.either
    assert answer.choices.waiting == ["date_order", "negative_amounts"]


def test_other_files_than_the_expected_stop_the_build(history_tables, monkeypatch):
    seed, scale = expected.SITE
    wrong = {**example.RAW_SHA256[(seed, scale)], "accounts": "0" * 64}
    monkeypatch.setitem(example.RAW_SHA256, (seed, scale), wrong)
    with pytest.raises(example.ExampleMismatch, match="accounts"):
        example.raw_files(history_tables, seed, scale)


def test_the_list_of_faults_is_not_kept(monkeypatch, tmp_path):
    """The generator writes the list beside the files; the folder of both is gone afterwards."""

    def write_raw(_tables, _r, raw, hidden):
        for name in contracts.FILES:
            (raw / f"{name}.csv").write_text(name)
        (hidden / "raw_defects.csv").write_text("the list")

    monkeypatch.setattr(example.tempfile, "tempdir", str(tmp_path))
    monkeypatch.setattr(generate, "write_raw", write_raw)
    assert example.raw_files({}, 1, 1) == {n: n.encode() for n in contracts.FILES}
    assert list(tmp_path.iterdir()) == []


def test_what_was_broken_is_written_nowhere(made, history_file, shown):
    """Neither the list nor an original value it holds: looked for in every text of the site's
    file that the example put there, and in the files to download."""
    _, broken = made
    con = sqlite3.connect(f"file:{history_file}?mode=ro", uri=True)
    try:
        texts = [
            zlib.decompress(body).decode()
            for table in ("example_answers", "example_files")
            for (body,) in con.execute(f"SELECT body FROM {table}")
        ]
        names = {n for (n,) in con.execute("SELECT name FROM sqlite_master")}
    finally:
        con.close()
    assert len(texts) == len(STATES) + len(contracts.FILES)
    assert not [n for n in names if "defect" in n or "truth" in n]
    for text in texts:
        assert "raw_defects" not in text and "original" not in text and "row_key" not in text
    # An orphan's row keeps the unknown ID as it was written: its right one is not beside it.
    orphans = broken[broken["defect"] == "orphan_account"]
    right = {(r.table, r.row_key): r.original for r in orphans.itertuples()}
    for name, body in _unzipped(shown).items():
        key = contracts.KEYS[name.removesuffix(".csv")]
        for row in csv.DictReader(io.StringIO(body.decode())):
            original = right.get((name.removesuffix(".csv"), row[key[0]]))
            assert original is None or len(key) > 1 or original not in row.values()
