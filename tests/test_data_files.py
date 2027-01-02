"""The seven files judged together (``churnsense.workspace.data_files``).

One whole set of files (``tests/data_files_csv.py``) is broken one thing at a time, and the
figures of the business are worked out again here by the plainest code there is. The example's
own figures are in ``tests/test_data_files_example.py``.
"""

from __future__ import annotations

import json
import random
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from statistics import median
from typing import get_args

import pytest

from churnsense.exceptions import SchemaValidationError
from churnsense.workspace.data_files import checks, columns, contracts
from churnsense.workspace.data_files import schemas as out
from churnsense.workspace.preview import MAX_ISSUES, PREVIEW_ROWS
from tests.data_files_csv import (
    ACCOUNTS,
    FIRST_WEEK,
    LAST_DAY,
    WEEKS,
    Rows,
    body,
    name,
    renamed,
    whole,
    without,
)

SECRET = "SECRET-91c2"


def read(rows: Rows, mappings: dict[str, dict] | None = None, statuses: dict | None = None):
    return [
        columns.read(
            file,
            body(rows[file]),
            max_columns=1000,
            max_rows=10**6,
            mapping_text=json.dumps(mappings[file]) if mappings and file in mappings else None,
            status_mapping_text=json.dumps(statuses) if statuses and file == "invoices" else None,
        )
        for file in contracts.FILES
        if file in rows
    ]


def check(rows: Rows, order=None, negative=None, **sent) -> out.FilesCheckResponse:
    return checks.Checker(read(rows, **sent)).answer(order, negative)


def found(answer: out.FilesCheckResponse) -> dict[str, int | None]:
    return {c.id: c.found for c in answer.result.checks}


def report(answer: out.FilesCheckResponse, file: str) -> out.FileReport:
    return next(f for f in answer.files if f.file == file)


def support(answer: out.FilesCheckResponse, analysis: str) -> out.Support:
    return next(s for s in answer.result.supports if s.analysis == analysis)


# --- a whole set --------------------------------------------------------------------------------


def test_a_whole_set_has_nothing_wrong_and_every_figure_is_there():
    rows = whole()
    answer = check(rows)
    assert found(answer) == dict.fromkeys(get_args(out.CheckId), 0)
    assert all(c.state == "checked" and not c.waits_for for c in answer.result.checks)
    assert [f.status for f in answer.files] == ["valid"] * 7
    assert [(f.rows, f.accepted) for f in answer.files] == [(len(r),) * 2 for r in rows.values()]
    assert answer.missing_files == [] and answer.blocked_by == []
    for f in answer.files:
        fields = contracts.CONTRACTS[f.file]
        assert [(x.name, x.required) for x in f.contract] == [(x.name, x.required) for x in fields]
        assert f.statuses == (list(contracts.INVOICE_STATUSES) if f.file == "invoices" else [])
    assert answer.choices.waiting == [] and answer.choices.date_evidence is None
    result = answer.result
    assert (result.rows, result.linked_files) == (sum(map(len, rows.values())), 7)
    assert (result.first_day, result.last_day, result.weeks) == (FIRST_WEEK, LAST_DAY, WEEKS)
    assert [(x.file, x.state, x.percent) for x in result.links] == [
        (file, "whole", Decimal(100)) for file in contracts.FILES[1:]
    ]
    assert [(s.analysis, s.verdict) for s in result.supports] == [
        ("cohorts", "ready"),
        ("reasons", "not_enough"),
        ("calls", "pilot_only"),
    ]
    assert len(result.coverage.weeks) == WEEKS
    assert {(w.paying, w.with_usage, w.percent, w.gap) for w in result.coverage.weeks} == {
        (ACCOUNTS, ACCOUNTS, Decimal(100), False)
    }
    assert result.missing.paying == ACCOUNTS and result.missing.paying_never_used == 0


def test_money_is_added_exactly_and_currencies_never_together():
    rows = whole()
    answer = check(rows)
    for file, column in (("subscriptions", "mrr"), ("invoices", "amount")):
        sums: dict[str, list[Decimal]] = defaultdict(list)
        for r in rows[file]:
            sums[r["currency"]].append(Decimal(r[column]))
        assert [(t.currency, t.count, t.amount) for t in report(answer, file).totals] == [
            (k, len(v), sum(v)) for k, v in sorted(sums.items())
        ]


# --- each fault, by itself ----------------------------------------------------------------------


def _set(file: str, at: int, **cells):
    return lambda rows: rows[file][at].update(cells)


FAULTS = {
    "date_format": (_set("accounts", 3, signup_at="25/12/2024"), "accounts", "choice"),
    "negative_amount": (_set("invoices", 3, amount="-5.00"), "invoices", "choice"),
    "duplicate_row": (
        lambda rows: rows["account_events"].append(dict(rows["account_events"][0])),
        "account_events",
        "removed",
    ),
    "orphan_account": (
        _set("support_tickets", 3, account_id="A-999"),
        "support_tickets",
        "set_aside",
    ),
    "resolved_before_opened": (
        _set("support_tickets", 3, resolved_at=f"{FIRST_WEEK} 08:59"),
        "support_tickets",
        "time_ignored",
    ),
    "impossible_value": (_set("usage_weekly", 3, active_users=21), "usage_weekly", "set_aside"),
    "currency_mismatch": (_set("invoices", 3, currency="GBP"), "invoices", "set_aside"),
    "country_spelling": (_set("accounts", 4, country="DE"), "accounts", "translated"),
    "negative_count": (_set("usage_weekly", 3, sessions=-1), "usage_weekly", "set_aside"),
    "missing_segment": (_set("accounts", 3, segment=""), "accounts", "kept_unknown"),
    "score_out_of_range": (_set("nps_surveys", 3, nps_score=11), "nps_surveys", "set_aside"),
    "ended_before_started": (
        _set("subscriptions", 3, started_at="2025-03-02", ended_at="2025-03-01"),
        "subscriptions",
        "set_aside",
    ),
}


@pytest.mark.parametrize("fault", get_args(out.CheckId))
def test_each_fault_is_found_where_it_is_and_nowhere_else(fault):
    put, file, handling = FAULTS[fault]
    rows = whole()
    put(rows)
    answer = check(rows)
    assert found(answer) == {**dict.fromkeys(get_args(out.CheckId), 0), fault: 1}
    one = next(c for c in answer.result.checks if c.id == fault)
    assert one.handling == handling
    assert [(c.file, c.found) for c in one.by_file] == [(file, 1)]
    assert answer.result.problems == 1
    # What is done with the row is what the check says is done with it.
    f = report(answer, file)
    kept = {"time_ignored", "translated", "kept_unknown"}
    counts = (f.set_aside, f.waiting, f.repeated)
    assert counts == {
        "set_aside": (1, 0, 0),
        "choice": (0, 1, 0),
        "removed": (0, 0, 1),
    }.get(handling, (0, 0, 0))
    assert f.accepted == f.rows - sum(counts)
    assert len(f.problems) == (handling in ("set_aside", "choice"))
    assert len(f.warnings) == (handling in {"removed", *kept})


def test_repeats_are_removed_first_and_no_other_check_counts_them():
    rows = whole()
    rows["support_tickets"][3]["account_id"] = "A-999"
    rows["support_tickets"] += [dict(rows["support_tickets"][3])] * 2
    answer = check(rows)
    counts = found(answer)
    assert (counts["duplicate_row"], counts["orphan_account"]) == (2, 1)
    link = next(x for x in answer.result.links if x.file == "support_tickets")
    assert (link.rows, link.known, link.state) == (ACCOUNTS, ACCOUNTS - 1, "partly")
    assert link.percent == Decimal("98.3")


def test_different_rows_of_one_key_are_both_refused():
    rows = whole()
    rows["usage_weekly"].append({**rows["usage_weekly"][0], "sessions": 99})
    f = report(check(rows), "usage_weekly")
    assert (f.set_aside, f.repeated) == (2, 0)
    assert [(t.code, t.rows) for t in f.rejected_by_field] == [("conflicting_rows", 2)]


def test_a_country_is_read_as_it_is_mostly_written():
    rows = whole()
    for at, text in ((0, "DE"), (2, "germany"), (4, "Deutschland")):
        rows["accounts"][at]["country"] = text
    answer = check(rows)
    assert found(answer)["country_spelling"] == 3
    f = report(answer, "accounts")
    place = f.fields.index("country")
    assert [r.values[place] for r in f.preview[:5:2]] == ["Germany"] * 3


# --- the two choices ----------------------------------------------------------------------------


def dated() -> Rows:
    """Four starts in another form: one only the day can lead, one only the month can, one that
    is two different days, and one that is the same day either way."""
    rows = whole()
    for at, text in enumerate(("25/12/2024", "12/25/2024", "03/04/2025", "05/05/2025")):
        rows["subscriptions"][at]["started_at"] = text
    return rows


def test_dates_in_another_form_wait_for_a_choice_with_their_evidence():
    answer = check(dated())
    evidence = answer.choices.date_evidence
    assert evidence.model_dump() == {
        "dates": 4,
        "day_first_only": 1,
        "month_first_only": 1,
        "either": 1,
        "same": 1,
        "neither": 0,
    }
    assert answer.choices.waiting == ["date_order"]
    f = report(answer, "subscriptions")
    assert (f.waiting, f.set_aside, f.totals_waits_for) == (4, 0, ["date_order"])
    missing = answer.result.missing
    assert (missing.paying, missing.paying_waits_for) == (ACCOUNTS - 4, ["date_order"])
    assert support(answer, "cohorts").waits_for == ["date_order"]
    assert answer.result.coverage.waits_for == ["date_order"]
    waits = {c.id: c.waits_for for c in answer.result.checks if c.waits_for}
    assert waits == {"ended_before_started": ["date_order"]}


@pytest.mark.parametrize(
    ("order", "days", "refused"),
    [
        ("day_first", ["2024-12-25", "2025-04-03", "2025-05-05"], 1),
        ("month_first", ["2024-12-25", "2025-03-04", "2025-05-05"], 1),
    ],
)
def test_a_chosen_order_reads_every_date_it_can_and_refuses_the_rest(order, days, refused):
    answer = check(dated(), order)
    f = report(answer, "subscriptions")
    place = f.fields.index("started_at")
    shown = [r.values[place] for r in f.preview if r.row <= 5]
    assert shown == days
    assert (f.waiting, f.set_aside, f.totals_waits_for) == (0, refused, [])
    assert [(t.code, t.rows) for t in f.rejected_by_field] == [("invalid_date_in_order", 1)]
    assert answer.choices.waiting == [] and answer.choices.date_order == order
    assert found(answer)["date_format"] == 4, "the choice does not change how many there are"
    assert not [c for c in answer.result.checks if c.waits_for]


def test_a_date_that_is_none_in_either_order_waits_for_nothing():
    rows = whole()
    rows["subscriptions"][0]["started_at"] = "45/45/2025"
    answer = check(rows)
    assert answer.choices.date_evidence.neither == 1
    assert answer.choices.waiting == []
    assert report(answer, "subscriptions").set_aside == 1


def test_an_end_before_its_start_can_hide_in_the_order():
    rows = whole()
    rows["subscriptions"][0].update(started_at="03/04/2025", ended_at="2025-03-20")
    assert found(check(rows))["ended_before_started"] == 0
    assert found(check(rows, "day_first"))["ended_before_started"] == 1  # 3 April
    assert found(check(rows, "month_first"))["ended_before_started"] == 0  # 4 March


def test_a_negative_invoice_is_a_refund_or_set_aside_as_chosen():
    rows = whole()
    rows["invoices"][0]["amount"] = "-40.25"
    others = sum(Decimal(r["amount"]) for r in rows["invoices"][2::2])
    for negative, amount, count, aside, waits in (
        (None, others, 29, 0, ["negative_amounts"]),
        ("refund", others - Decimal("40.25"), 30, 0, []),
        ("set_aside", others, 29, 1, []),
    ):
        answer = check(rows, None, negative)
        f = report(answer, "invoices")
        euros = f.totals[0]
        assert (euros.currency, euros.amount, euros.count) == ("EUR", amount, count)
        assert (f.set_aside, f.totals_waits_for) == (aside, waits)
        assert answer.choices.negative_amount_count == 1
        assert answer.choices.waiting == waits
        assert found(answer)["negative_amount"] == 1


# --- what is not here ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("file", "unchecked"),
    [
        ("usage_weekly", {"impossible_value", "negative_count"}),
        ("invoices", {"negative_amount", "currency_mismatch"}),
        ("support_tickets", {"resolved_before_opened"}),
        ("account_events", set()),
        ("nps_surveys", {"score_out_of_range"}),
    ],
)
def test_without_a_file_its_checks_are_not_checked_which_is_not_zero(file, unchecked):
    rows = whole()
    del rows[file]
    answer = check(rows)
    assert answer.missing_files == [file]
    by_id = {c.id: c for c in answer.result.checks}
    assert {i for i, c in by_id.items() if c.state == "not_checked"} == unchecked
    for i in unchecked:
        assert (by_id[i].found, by_id[i].missing, by_id[i].by_file) == (None, [file], [])
    assert (answer.result.coverage is None) == (file == "usage_weekly")
    missing = answer.result.missing
    assert (missing.paying_never_used is None) == (file == "usage_weekly")
    assert (missing.surveys is None) == (file == "nps_surveys")
    assert (support(answer, "calls").verdict == "waiting") == (file == "account_events")


@pytest.mark.parametrize(
    ("file", "column", "unchecked"),
    [
        ("accounts", "segment", {"missing_segment"}),
        ("accounts", "country", {"country_spelling"}),
        ("accounts", "currency", {"currency_mismatch"}),
        ("subscriptions", "seats", {"impossible_value"}),
        ("usage_weekly", "sessions", {"negative_count"}),
        ("support_tickets", "resolved_at", {"resolved_before_opened"}),
        ("nps_surveys", "nps_score", {"score_out_of_range"}),
    ],
)
def test_without_a_column_the_check_names_it(file, column, unchecked):
    answer = check(without(whole(), file, column))
    missing = {c.id: c.missing for c in answer.result.checks if c.state == "not_checked"}
    assert missing == {i: [f"{file}.{column}"] for i in unchecked}


@pytest.mark.parametrize("file", contracts.REQUIRED_FILES)
def test_two_files_are_required(file):
    rows = whole()
    del rows[file]
    with pytest.raises(SchemaValidationError) as error:
        check(rows)
    assert error.value.problems == [f"{file}.csv is missing"]


def test_one_unreadable_file_does_not_spoil_the_others():
    files = read(whole())
    files[2] = columns.read("usage_weekly", b"\xff\xfe\x00", max_columns=1000, max_rows=10**6)
    answer = checks.Checker(files).answer()
    f = report(answer, "usage_weekly")
    assert f.status == "unreadable" and "UTF-8" in f.unreadable
    assert report(answer, "invoices").status == "valid"
    by_id = {c.id: c for c in answer.result.checks}
    assert by_id["negative_count"].found is None
    assert by_id["currency_mismatch"].found == 0


@pytest.mark.parametrize("file", contracts.REQUIRED_FILES)
def test_without_a_required_file_read_there_is_no_result_but_the_files_are_told(file):
    rows = renamed(whole(), file, {"account_id": "x1"})
    answer = check(rows)
    assert answer.blocked_by == [file] and answer.result is None
    assert report(answer, file).status == "mapping_required"
    assert report(answer, file).mapping.missing_required == ["account_id"]
    assert report(answer, "invoices").rows == ACCOUNTS


# --- mapping ------------------------------------------------------------------------------------


def test_each_file_has_its_own_mapping():
    rows = renamed(whole(), "invoices", {"amount": "total", "status": "state"})
    for r in rows["invoices"]:
        r["state"] = "Settled"
    before = check(rows)
    assert report(before, "invoices").status == "mapping_required"
    mapping = {
        "invoice_id": "invoice_id",
        "account_id": "account_id",
        "issued_at": "issued_at",
        "total": "amount",
        "state": "status",
        "currency": "currency",
    }
    after = check(rows, mappings={"invoices": mapping}, statuses={"Settled": "paid"})
    f = report(after, "invoices")
    assert (f.status, f.mapping.source) == ("valid", "explicit")
    assert report(after, "accounts").mapping.source == "suggested"
    assert "60 status value(s) were translated" in " ".join(f.notes)


def test_a_mapping_that_cannot_be_read_is_that_files_own_fault():
    answer = check(whole(), mappings={"nps_surveys": {"nothing_here": "nps_score"}})
    f = report(answer, "nps_surveys")
    assert f.status == "unreadable" and f.unreadable
    assert report(answer, "invoices").status == "valid"


@pytest.mark.parametrize("file", contracts.FILES)
def test_a_personal_column_is_read_in_none_of_the_files(file):
    rows = whole()
    for r in rows[file]:
        r["contact_email"] = f"{SECRET}@synthetic.example"
    files = read(rows)
    data = next(f for f in files if f.name == file)
    assert SECRET not in repr(data.texts)
    answer = checks.Checker(files).answer()
    assert SECRET not in answer.model_dump_json()
    dropped = report(answer, file).columns.dropped_personal
    assert [c.name for c in dropped] == ["contact_email"]
    # Nor by asking for it: a mapping cannot bring it back.
    key = contracts.KEYS[file][0]
    asked = check(rows, mappings={file: {"contact_email": key}})
    assert SECRET not in asked.model_dump_json()
    assert report(asked, file).status == "unreadable"


def test_no_refused_value_is_in_the_answer():
    rows = whole()
    for file, column in (
        ("accounts", "currency"),
        ("subscriptions", "mrr"),
        ("usage_weekly", "sessions"),
        ("invoices", "status"),
        ("support_tickets", "opened_at"),
        ("account_events", "event_date"),
        ("nps_surveys", "nps_score"),
    ):
        rows[file][0][column] = SECRET
    answer = check(rows)
    assert SECRET not in answer.model_dump_json()
    assert [f.set_aside for f in answer.files] == [1] * 7


# --- files that do not link ---------------------------------------------------------------------


def test_a_file_that_does_not_link_names_the_column_that_would():
    rows = whole()
    for i, r in enumerate(rows["support_tickets"]):
        r["customer"] = r["account_id"]
        r["account_id"] = f"CRM-{i}"
    answer = check(rows)
    link = next(x for x in answer.result.links if x.file == "support_tickets")
    assert (link.state, link.known, link.column.name) == ("not_linked", 0, "account_id")
    assert link.better_column.name == "customer"
    assert answer.result.linked_files == 6
    mapping = {"ticket_id": "ticket_id", "customer": "account_id", "opened_at": "opened_at"}
    again = check(rows, mappings={"support_tickets": mapping})
    assert next(x for x in again.result.links if x.file == "support_tickets").state == "whole"


def test_or_the_column_of_accounts_that_holds_its_ids():
    rows = whole()
    for i, r in enumerate(rows["accounts"]):
        r["crm_number"] = f"CRM-{i}"
    for i, r in enumerate(rows["usage_weekly"]):
        r["account_id"] = f"CRM-{i % ACCOUNTS}"
    answer = check(rows)
    link = next(x for x in answer.result.links if x.file == "usage_weekly")
    assert (link.state, link.better_column) == ("not_linked", None)
    assert link.accounts_column.name == "crm_number"
    # Use that links to nobody says nothing of anybody: no coverage, not zero coverage.
    assert answer.result.coverage is None
    assert answer.result.missing.paying_never_used is None


# --- what the data can carry --------------------------------------------------------------------


def _weeks(count: int) -> Rows:
    rows = whole()
    last = FIRST_WEEK + timedelta(days=7 * count)
    rows["usage_weekly"] = [r for r in rows["usage_weekly"] if r["week_start"] < last]
    rows["account_events"] = [{**r, "event_date": FIRST_WEEK} for r in rows["account_events"]]
    return rows


@pytest.mark.parametrize(
    ("weeks", "verdict"),
    [(12, "not_enough"), (13, "with_care"), (51, "with_care"), (52, "ready")],
)
def test_cohorts_need_a_year_and_at_least_a_quarter(weeks, verdict):
    cohorts = support(check(_weeks(weeks)), "cohorts")
    assert (cohorts.weeks, cohorts.verdict) == (weeks, verdict)


@pytest.mark.parametrize(("bad", "verdict"), [(3, "ready"), (4, "with_care")])
def test_cohorts_need_most_rows_of_subscriptions(bad, verdict):
    rows = whole()
    for r in rows["subscriptions"][:bad]:
        r["mrr"] = "none"
    cohorts = support(check(rows), "cohorts")
    assert cohorts.verdict == verdict  # 3 of 60 are 5%
    assert cohorts.unusable_percent == checks.percent(bad, ACCOUNTS)


@pytest.mark.parametrize(
    ("left", "silent", "verdict"),
    [(29, 0, "not_enough"), (30, 15, "with_care"), (30, 16, "not_enough")],
)
def test_reasons_need_enough_cancellations_that_give_one(left, silent, verdict):
    rows = whole()
    for i, r in enumerate(rows["subscriptions"][:left]):
        r.update(ended_at="2025-06-01", end_reason="canceled")
        r["cancellation_reason"] = "" if i < silent else "price"
    answer = check(rows)
    reasons = support(answer, "reasons")
    assert (reasons.cancellations, reasons.without_reason) == (left, silent)
    assert reasons.verdict == verdict
    missing = answer.result.missing
    assert (missing.cancellations, missing.cancellations_without_reason) == (left, silent)
    assert missing.paying == ACCOUNTS - left


def test_the_end_of_an_add_on_is_no_leaving():
    rows = whole()
    rows["subscriptions"][0].update(product="extra", end_reason="canceled", ended_at="2025-06-01")
    answer = check(rows)
    assert answer.result.missing.cancellations == 0
    assert checks.NOTE_NO_CORE not in answer.notes
    for r in rows["subscriptions"]:
        r["product"] = "one"
    answer = check(rows)
    assert answer.result.missing.cancellations == 1
    assert checks.NOTE_NO_CORE in answer.notes


def test_an_add_on_is_paid_for_too():
    rows = whole()
    rows["subscriptions"][0]["product"] = "extra"
    assert check(rows).result.missing.paying == ACCOUNTS


@pytest.mark.parametrize(("calls", "verdict"), [(29, "not_enough"), (30, "pilot_only")])
def test_calls_need_a_pilot_with_both_halves(calls, verdict):
    rows = whole()
    if calls == 29:
        rows["account_events"][0]["event_type"] = "call"
    effect = support(check(rows), "calls")
    assert (effect.pilot_calls, effect.pilot_no_calls, effect.verdict) == (calls, 30, verdict)


def test_coverage_and_customers_are_those_of_the_plainest_count():
    """Random lives of accounts, counted a day at a time."""
    r = random.Random(12)
    rows = whole()
    rows["subscriptions"] = [
        {
            **rows["subscriptions"][0],
            "subscription_id": f"S-{i}-{k}",
            "account_id": name(i),
            "mrr": r.choice(["0", "10.00", "10.00"]),
            "started_at": (a := FIRST_WEEK + timedelta(days=r.randrange(0, 400))),
            "ended_at": r.choice(["", a + timedelta(days=r.randrange(0, 300))]),
        }
        for i in range(ACCOUNTS)
        for k in range(2)
    ]
    rows["usage_weekly"] = [
        row
        for row in rows["usage_weekly"]
        if r.random() < (0.3 if row["week_start"] == date(2025, 9, 1) else 0.9)
    ]
    used = {(row["account_id"], row["week_start"]) for row in rows["usage_weekly"]}

    def paying(day: date) -> set[str]:
        return {
            s["account_id"]
            for s in rows["subscriptions"]
            if s["mrr"] != "0"
            and s["started_at"] <= day
            and (s["ended_at"] == "" or s["ended_at"] > day)
        }

    weeks = [FIRST_WEEK + timedelta(days=7 * w) for w in range(WEEKS)]
    expected = []
    for week in weeks:
        who = paying(week + timedelta(days=6))
        expected.append((week, len(who), sum((a, week) in used for a in who)))
    shares = [b / a for _, a, b in expected if a >= contracts.COVERAGE_LEAST]
    usual = median(shares)
    result = check(rows).result
    assert [(w.week, w.paying, w.with_usage) for w in result.coverage.weeks] == expected
    gaps = [
        week
        for week, a, b in expected
        if a >= contracts.COVERAGE_LEAST and b / a < contracts.GAP_PERCENT / 100 * usual
    ]
    assert [w.week for w in result.coverage.weeks if w.gap] == gaps
    assert date(2025, 9, 1) in gaps, "the week most of whose use was lost is a gap"
    assert all(
        (w.percent is None) == (w.paying < contracts.COVERAGE_LEAST) for w in result.coverage.weeks
    )
    last = paying(LAST_DAY)
    assert result.missing.paying == len(last)
    assert result.missing.paying_never_used == len(last - {a for a, _ in used})


def test_ends_that_make_no_sense_do_not_stretch_the_history():
    rows = whole()
    rows["subscriptions"][0].update(started_at="2025-02-01", ended_at="2019-01-01")
    rows["subscriptions"][1].update(ended_at="2030-01-01")  # a term still to end
    result = check(rows).result
    assert (result.first_day, result.last_day) == (FIRST_WEEK, LAST_DAY)


# --- dates far from all the others ----------------------------------------------------------------

#: 1970 and 2062 (a year's digits lost or turned), some years off, and a year or so off.
FAR = ("1970-01-01", "2062-03-01", "2019-05-04", "2031-02-03", "2023-12-01", "2026-04-01")
#: Every date of the seven contracts. Of some a date years away is no mistake.
DATED = [
    (file, spec.name) for file, of in contracts.CONTRACTS.items() for spec in of
    if spec.kind in ("date", "time")
]  # fmt: skip


def _figures(result: out.Result) -> dict:
    """All that depends on which days the history has."""
    return {
        "days": (result.first_day, result.last_day, result.weeks),
        "verdicts": [(s.analysis, s.verdict, s.weeks) for s in result.supports],
        "paying": (result.missing.paying, result.missing.paying_never_used),
        "coverage": [(w.week, w.paying, w.with_usage, w.gap) for w in result.coverage.weeks],
        "omitted": result.coverage.weeks_omitted,
    }


def _with(rows: Rows, file: str, column: str, day: str) -> Rows:
    """One more row of ``file``: as its first, with this date."""
    row = {**rows[file][0], column: f"{day} 10:00" if file == "support_tickets" else day}
    if file == "accounts":
        row["account_id"] = "A-999"
    elif file != "usage_weekly":
        row[next(iter(row))] = "one-more"
    return {**rows, file: [*rows[file], row]}


@pytest.mark.parametrize("day", FAR)
@pytest.mark.parametrize(("file", "column"), DATED)
def test_one_wrong_date_moves_no_figure(file, column, day):
    """Eight weeks of data stay eight weeks, whatever one cell says."""
    rows = _weeks(8)
    result = (answer := check(_with(rows, file, column, day))).result
    # Against the same row with the date it should have had; a subscription's end leaves none.
    usual = "" if column == "ended_at" else str(rows[file][0][column])[:10]
    assert _figures(result) == _figures(check(_with(rows, file, column, usual)).result)
    assert result.weeks == 8
    assert support(answer, "cohorts").verdict == "not_enough"
    told = [(s.file, s.field, s.before, s.after) for s in result.stray_dates]
    # Of these a distant date may be right.
    may = {
        "signup_at": ("2019", "2023"),
        "customer_since": ("2019", "2023"),
        "started_at": ("2019", "2023"),
        "ended_at": ("2031", "2026"),
        "due_at": ("2031", "2026"),
    }.get(column, ())
    if column == "ended_at" and day < str(rows[file][0]["started_at"]):
        # An end before its start is refused as such, and not told a second time.
        assert told == []
        assert "ended_before_started" in {p.code for p in report(answer, file).problems}
    elif may and day.startswith(may):
        assert told == []
    else:
        late = day > "2025-02"
        assert told == [(file, column, int(not late), int(late))]
        said = [w for w in report(answer, file).warnings if w.code == "stray_date"]
        assert [(w.field, w.row) for w in said] == [(column, len(rows[file]) + 2)]


@pytest.mark.parametrize("day", FAR)
def test_what_is_paid_on_the_last_day_is_not_moved_either(day):
    rows = _weeks(8)
    for i in range(20):
        rows["subscriptions"][i].update(ended_at="2025-02-10", end_reason="canceled")
    before = check(rows)
    after = check(_with(rows, "invoices", "issued_at", day))
    assert after.result.missing.paying == before.result.missing.paying == ACCOUNTS - 20
    of = [report(x, "subscriptions").totals for x in (before, after)]
    assert of[0] == of[1]
    whole_ = check(whole())
    assert whole_.result.stray_dates == []
    assert "stray_dates" not in whole_.model_dump(mode="json")["result"]


def test_several_wrong_dates_in_several_files_are_each_counted():
    rows = _weeks(8)
    for k, day in enumerate(("1970-01-01", "2062-01-01", "2016-03-03")):
        rows = _with(rows, "invoices", "issued_at", day)
        rows["invoices"][-1]["invoice_id"] = f"more-{k}"
    rows = _with(rows, "account_events", "event_date", "2062-01-01")
    result = check(rows).result
    assert result.weeks == 8
    assert [(s.file, s.before, s.after) for s in result.stray_dates] == [
        ("invoices", 2, 1),
        ("account_events", 0, 1),
    ]


def test_an_empty_date_exported_as_1970_in_many_rows_is_no_history():
    rows = _weeks(8)
    for r in rows["invoices"][:40]:
        r["issued_at"] = "1970-01-01"
    result = check(rows).result
    assert (result.first_day, result.weeks) == (FIRST_WEEK, 8)
    assert [(s.file, s.before) for s in result.stray_dates] == [("invoices", 40)]


def test_what_is_not_a_few_rows_stays_in_the_history():
    """A file that begins months before the others, and one sent for a later day."""
    rows = _weeks(8)
    for i, r in enumerate(rows["support_tickets"]):
        r["opened_at"] = f"{FIRST_WEEK - timedelta(days=200 - i)} 09:00"
        r["resolved_at"] = ""
    later = FIRST_WEEK + timedelta(days=120)
    for r in rows["invoices"]:
        r.update(issued_at=later, due_at=later, paid_at="")
    result = check(rows).result
    assert result.stray_dates == []
    assert (result.first_day, result.last_day) == (FIRST_WEEK - timedelta(days=200), later)


def test_earlier_cancellations_lengthen_the_history_until_a_year_without_one():
    rows = _weeks(8)
    ends = ["2024-10-01", "2024-02-01", "2023-06-01", "2021-01-01"]
    for r, end in zip(rows["subscriptions"], ends, strict=False):
        r.update(started_at="2020-01-01", ended_at=end, end_reason="canceled")
    result = check(rows).result
    assert result.first_day == date(2023, 6, 1)
    assert [(s.field, s.before, s.after) for s in result.stray_dates] == [("ended_at", 1, 0)]


def test_two_files_alone_are_measured_too():
    rows = {file: _weeks(8)[file] for file in ("accounts", "subscriptions")}
    begun = [date(2024, 1, 1) + timedelta(days=11 * i) for i in range(ACCOUNTS)]
    for r, day in zip(rows["subscriptions"], begun, strict=True):
        r["started_at"] = day
    rows["subscriptions"][5]["ended_at"] = "2024-06-01"
    wrong = _with(rows, "subscriptions", "started_at", "2062-01-01")
    for answer in (check(rows), check(wrong)):
        assert (answer.result.first_day, answer.result.last_day) == (date(2024, 6, 1), begun[-1])
        assert answer.result.missing.paying == ACCOUNTS - 1


# --- sizes and shares ---------------------------------------------------------------------------


def test_every_list_is_bounded_and_says_what_it_left_out():
    rows = whole()
    for r in rows["usage_weekly"]:
        r["sessions"] = -1
    f = report(check(rows), "usage_weekly")
    assert (len(f.problems), f.problems_omitted) == (MAX_ISSUES, f.rows - MAX_ISSUES)
    assert f.status == "invalid" and f.preview == []
    assert len(report(check(whole()), "usage_weekly").preview) == PREVIEW_ROWS


def test_ten_years_of_weeks_are_shown_and_the_rest_counted():
    rows = whole()
    first = LAST_DAY - timedelta(days=7 * 600 - 1)
    rows["usage_weekly"] = [
        {**rows["usage_weekly"][0], "week_start": first + timedelta(days=7 * w)} for w in range(600)
    ]
    coverage = check(rows).result.coverage
    assert (len(coverage.weeks), coverage.weeks_omitted) == (contracts.COVERAGE_WEEKS, 80)


@pytest.mark.parametrize(
    ("part", "of", "said"),
    [(0, 0, None), (0, 5, "0.0"), (5, 5, "100.0"), (9999, 10000, "99.9"), (1, 10000, "0.1")],
)
def test_only_all_is_100_percent_and_only_none_is_0(part, of, said):
    shown = checks.percent(part, of)
    assert (None if shown is None else str(shown)) == said
