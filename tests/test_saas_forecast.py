"""The forecast's proof: its protocol and its model are the ones that were fixed, it sees nothing
of what came later, and what the report says is what the stored results say."""

from __future__ import annotations

import ast
import json
import re
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from churnsense.config import PROJECT_ROOT
from churnsense.saas_forecast import (
    choose,
    features,
    measure,
    model,
    proof,
    protocol,
    reasons,
    rules,
)
from churnsense.saas_history import expected, generate

SOURCE = PROJECT_ROOT / "src/churnsense"
DAY = protocol.TEST_DAYS[1]


@pytest.fixture(scope="module")
def tables() -> dict[str, pd.DataFrame]:
    """The small history: about half a minute."""
    return generate.generate(*expected.SMALL)


@pytest.fixture(scope="module")
def facts(tables) -> features.Facts:
    return features.facts(tables)


@pytest.fixture(scope="module")
def learned(facts) -> tuple[measure.Panel, model.Forecast]:
    """Four of the training dates are enough for what is asked of a fitted model here."""
    panel = measure.panel(facts, protocol.TRAINING_DAYS[::3], with_rules=False)
    return panel, model.fit(panel.known, measure.left(panel.rows))


# --- fixed before the test ----------------------------------------------------------------------


def test_the_protocol_is_the_one_that_was_hashed():
    assert protocol.digest() == protocol.PROTOCOL_SHA256


def test_the_model_is_the_one_that_was_frozen():
    assert proof.sources_sha256() == proof.FROZEN_SHA256


def test_every_module_a_result_depends_on_is_frozen():
    """Whatever the frozen modules import from this package is frozen too, or decides nothing."""
    named = {f"churnsense.{Path(name).with_suffix('')}".replace("/", ".") for name in proof.SOURCES}
    beside = {"churnsense.config", "churnsense.workspace.snapshot", "churnsense.workspace.contract"}
    for name in proof.SOURCES:
        for node in ast.walk(ast.parse((SOURCE / name).read_text(encoding="utf-8"))):
            if not isinstance(node, ast.ImportFrom) or not (node.module or "").startswith(
                "churnsense"
            ):
                continue
            whole = {f"{node.module}.{alias.name}" for alias in node.names}
            assert node.module in named | beside or whole <= named | beside, (name, node.module)


def test_the_dates_are_the_protocols():
    assert protocol.TRAINING_DAYS[0] == date(2025, 4, 20)
    assert protocol.TRAINING_DAYS[-1] == date(2025, 12, 28)
    assert [d.isoformat() for d in protocol.TEST_DAYS] == [
        "2026-04-19",
        "2026-05-17",
        "2026-06-14",
        "2026-07-12",
    ]
    known = protocol.TRAINING_DAYS[-1] + timedelta(days=max(protocol.HORIZONS))
    assert known == date(2026, 3, 28) < protocol.TEST_DAYS[0]
    last = protocol.TEST_DAYS[-1] + timedelta(days=max(protocol.HORIZONS))
    assert np.datetime64(last) <= generate.AS_OF


# --- nothing of the future ----------------------------------------------------------------------


def as_known(tables: dict[str, pd.DataFrame], day: date) -> dict[str, pd.DataFrame]:
    """The tables without a trace of what came after ``day``: its rows are gone, and every column
    that is filled in later says something else than it will."""
    t = pd.Timestamp(day)
    end = t + pd.Timedelta(days=1)
    out = {name: table.copy() for name, table in tables.items()}

    def when(table: pd.DataFrame, column: str) -> pd.Series:
        return pd.to_datetime(table[column])

    accounts = out["accounts"]
    accounts.loc[when(accounts, "customer_since") > t, "customer_since"] = pd.NaT

    subscriptions = out["subscriptions"]
    subscriptions = subscriptions[when(subscriptions, "started_at") <= t].copy()
    later = when(subscriptions, "ended_at") > t
    subscriptions.loc[later, "ended_at"] = pd.NaT
    subscriptions.loc[later, ["end_reason", "cancellation_reason"]] = "not known yet"
    out["subscriptions"] = subscriptions

    invoices = out["invoices"]
    invoices = invoices[when(invoices, "issued_at") <= t].copy()
    unpaid = ~(when(invoices, "paid_at") <= t)
    invoices.loc[unpaid, "paid_at"] = pd.NaT
    invoices.loc[unpaid, "status"] = "not known yet"
    invoices.loc[unpaid, "payment_attempts"] = 9
    out["invoices"] = invoices

    usage = out["usage_weekly"]
    out["usage_weekly"] = usage[when(usage, "week_start") + pd.Timedelta(days=6) <= t].copy()

    tickets = out["support_tickets"]
    tickets = tickets[when(tickets, "opened_at") < end].copy()
    waiting = ~(when(tickets, "resolved_at") < end)
    tickets.loc[~(when(tickets, "first_response_at") < end), "first_response_at"] = pd.NaT
    tickets.loc[waiting, "resolved_at"] = pd.NaT
    tickets.loc[waiting, "csat_score"] = 1
    out["support_tickets"] = tickets

    surveys = out["nps_surveys"]
    surveys = surveys[when(surveys, "sent_at") <= t].copy()
    silent = ~(when(surveys, "responded_at") <= t)
    surveys.loc[silent, "responded_at"] = pd.NaT
    surveys.loc[silent, "nps_score"] = 0
    out["nps_surveys"] = surveys

    events = out["account_events"]
    out["account_events"] = events[when(events, "event_date") <= t].copy()
    return {name: table.reset_index(drop=True) for name, table in out.items()}


#: The protocol's dates are Sundays, when a week is over; on a Wednesday one is not.
WEDNESDAY = DAY + timedelta(days=3)


@pytest.mark.parametrize("day", [protocol.TRAINING_DAYS[0], DAY, WEDNESDAY, protocol.TEST_DAYS[-1]])
def test_nothing_after_the_day_changes_a_feature_or_the_rules(tables, facts, day):
    cut = as_known(tables, day)
    changed = [name for name in tables if len(cut[name]) < len(tables[name])]
    assert set(changed) == set(tables) - {"accounts"}, "the cut took nothing away"
    before = features.facts(cut)
    then, now = features.at(before, day), features.at(facts, day)
    assert len(now) > 1000
    assert list(now.columns) == list(features.FEATURES)
    assert then.index.equals(now.index)
    assert then.to_numpy().tobytes() == now.to_numpy().tobytes()
    who = now.index.to_numpy()
    assert (rules.attention(before, day, who) == rules.attention(facts, day, who)).all()
    renewal = features.next_renewal(facts, day, who)
    assert (features.next_renewal(before, day, who).view("i8") == renewal.view("i8")).all()
    terms = ["mrr", "seats", "plan", "currency"]
    assert features.paying(before, day)[terms].equals(features.paying(facts, day)[terms])


def test_the_cut_would_show_a_feature_that_looks_ahead(tables, facts):
    """The test above can fail: the target itself is lost with the rows after the day."""
    who = features.at(facts, DAY).index.to_numpy()
    assert features.leaves_within(facts, DAY, who, 90).any()
    assert not features.leaves_within(features.facts(as_known(tables, DAY)), DAY, who, 90).any()


def test_the_pilots_groups_are_no_feature(tables, facts):
    events = tables["account_events"]
    pilot = events.event_type.str.startswith("pilot_assigned")
    assert pilot.any()
    without = features.facts(tables | {"account_events": events[~pilot].reset_index(drop=True)})
    day = protocol.TEST_DAYS[-1]
    assert features.at(without, day).equals(features.at(facts, day))


def test_a_forecast_is_for_paying_customers_of_more_than_60_days(facts):
    known = features.at(facts, DAY)
    assert known.tenure.min() == features.MIN_CUSTOMER_DAYS + 1
    now = features.paying(facts, DAY)
    assert set(known.index) <= set(now.index)
    since = facts.accounts.customer_since.to_numpy().astype("datetime64[D]")[now.index]
    young = (np.datetime64(DAY) - since).astype(int) <= features.MIN_CUSTOMER_DAYS
    assert young.any()
    assert set(now.index[~young]) == set(known.index)
    assert not (now["product"] != "core").any()
    assert not (now.plan == "Trial").any()


def test_leaving_is_the_core_subscription_canceled_on_day_1_to_the_last(facts):
    ended = facts.core[facts.core.end_reason == "canceled"].iloc[0]
    day = ended.ended_at.date()
    who = np.array([ended.i])
    for before, left in ((0, False), (1, True), (30, True), (31, False)):
        got = features.leaves_within(facts, day - timedelta(days=before), who, 30)
        assert got.tolist() == [left], before
    others = facts.core[facts.core.end_reason.notna() & (facts.core.end_reason != "canceled")]
    assert len(others) > 0


# --- the model ----------------------------------------------------------------------------------


def test_a_longer_time_never_has_a_smaller_chance(facts, learned):
    chances = learned[1].chances(features.at(facts, DAY))
    assert list(chances) == [30, 60, 90]
    assert (chances[30] > 0).all()
    assert (chances[30] <= chances[60]).all()
    assert (chances[60] <= chances[90]).all()
    assert (chances[90] < 1).all()


def test_the_same_rows_give_the_same_model(facts, learned):
    panel, forecast = learned
    again = model.fit(panel.known, measure.left(panel.rows))
    known = features.at(facts, DAY)
    assert (again.chances(known)[90] == forecast.chances(known)[90]).all()


def test_the_reasons_are_the_groups_that_raise_the_forecast_most(facts, learned):
    known = features.at(facts, DAY)
    added = reasons.contributions(learned[1], known)
    assert set(added.columns) == set(features.GROUPS)
    # What the groups add, on top of one number for all, is the whole of the forecast.
    margin = learned[1].models[0].decision_function(known.to_numpy(float))
    rest = margin - added.sum(axis=1).to_numpy()
    assert np.ptp(rest) < 1e-6
    told = reasons.reasons(added)
    assert {len(one) for one in told} == {0, 1, 2, 3}
    for k in range(0, len(told), 97):
        row = added.iloc[k].drop(list(reasons.NOT_REASONS))
        best = row[row >= reasons.LEAST].sort_values(ascending=False, kind="stable")
        assert list(told[k]) == list(best.index[:3])


def test_every_feature_belongs_to_one_group():
    assert len(set(features.FEATURES)) == len(features.FEATURES)
    assert not [name for name in features.FEATURES if "pilot" in name]


# --- the choice ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("accounts", "given"),
    [
        ({"USD": 60, "EUR": 25, "GBP": 15}, {"USD": 15, "EUR": 6, "GBP": 4}),
        # Equal remainders: to more accounts, then by the code.
        ({"USD": 50, "EUR": 50}, {"USD": 12, "EUR": 13}),
        ({"USD": 30, "EUR": 10, "GBP": 10}, {"USD": 15, "EUR": 5, "GBP": 5}),
        ({"USD": 70, "EUR": 30}, {"USD": 18, "EUR": 7}),
        ({"USD": 0, "EUR": 0}, {"USD": 0, "EUR": 0}),
    ],
)
def test_the_calls_are_divided_by_the_accounts_of_each_currency(accounts, given):
    assert choose.divide(25, accounts) == given


def test_the_three_orders():
    rows = pd.DataFrame(
        {
            "account_id": ["a", "b", "c", "d", "e"],
            "currency": "USD",
            "p90": [0.1, 0.5, 0.2, 0.1, 0.9],
            "mrr": [100.0, 10.0, 50.0, 100.0, 1.0],
            "renews_90": [False, True, True, False, False],
            "attention": [False, False, False, True, False],
        }
    )

    def ids(way: str) -> str:
        return "".join(rows.account_id.iloc[choose.order(rows, way)])

    assert ids("forecast") == "acdbe"  # a, c and d are worth 10 each: by their id
    assert ids("simple") == "cbade"
    assert ids("rules") == "dacbe"


def test_all_three_ways_call_as_many_in_each_currency(facts):
    [test] = [measure.panel(facts, (DAY,), with_rules=True)]
    rows = test.rows.assign(p90=np.linspace(0, 1, len(test.rows)))
    called = {
        way: rows[choose.called(rows, way, 25)].currency.value_counts() for way in choose.WAYS
    }
    assert {int(many.sum()) for many in called.values()} == {25}
    assert called["forecast"].to_dict() == called["simple"].to_dict() == called["rules"].to_dict()


# --- the verdict --------------------------------------------------------------------------------


def _result(seed: int, forecast: int, simple: int, rule: int, ratio: float = 1.0) -> dict:
    ways = {"forecast": forecast, "simple": simple, "rules": rule}
    return {
        "seed": seed,
        "found": {"25": {way: {"leavers": n} for way, n in ways.items()}},
        "ratio": {"30": ratio, "60": ratio, "90": ratio},
    }


def _verdict(site=(38, 21, 9), tested=((20, 10, 5), (26, 12, 8)) * 5, ratio=1.0):
    return proof.verdict(
        _result(777, *site), [_result(2001 + k, *one, ratio) for k, one in enumerate(tested)]
    )


def test_all_four_conditions_together():
    assert _verdict()["passed"] == {"a": True, "b": True, "c": True, "d": True}
    assert _verdict()["percentage"]


@pytest.mark.parametrize(
    ("changed", "failed", "order"),
    [
        # Better in every seed, and by less than five.
        ({"tested": ((14, 10, 5), (15, 11, 5)) * 5}, "a", False),
        # Better by eight on average, and not surely.
        ({"tested": ((60, 10, 5), (4, 10, 2), (8, 12, 2), (9, 9, 1), (9, 9, 1)) * 2}, "a", False),
        ({"tested": ((20, 10, 40), (26, 12, 8)) * 5}, "b", False),
        ({"site": (20, 21, 9)}, "c", False),
        ({"site": (20, 9, 21)}, "c", False),
        ({"ratio": 1.26}, "d", True),
        ({"ratio": 0.79}, "d", True),
    ],
)
def test_one_condition_alone_fails_the_proof(changed, failed, order):
    found = _verdict(**changed)
    assert [name for name, passed in found["passed"].items() if not passed] == [failed]
    assert found["order"] is order
    assert not found["percentage"]


def test_the_interval_is_students_with_nine_degrees_of_freedom():
    mean, low, high = proof.interval([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    # 2.262157 * 3.027650 / sqrt(10)
    assert (mean, round(low, 4), round(high, 4)) == (5.5, 3.3341, 7.6659)


# --- one time, in this order --------------------------------------------------------------------


@pytest.fixture
def _allowed(monkeypatch):
    monkeypatch.setattr(proof, "RESULTS", PROJECT_ROOT / "reports" / "nothing-is-here")
    monkeypatch.setattr(proof, "_git", lambda *_: "")


@pytest.mark.usefixtures("_allowed")
def test_a_test_seed_is_opened_only_as_the_protocol_allows(monkeypatch):
    proof.allow_test(2001)
    for seed in (777, 1, 2000, 2021):
        with pytest.raises(proof.Refused, match="not a test seed"):
            proof.allow_test(seed)
    with monkeypatch.context() as patch:
        patch.setattr(proof, "_git", lambda *_: " M src/churnsense/saas_forecast/model.py")
        with pytest.raises(proof.Refused, match="commit everything first"):
            proof.allow_test(2001)
    with monkeypatch.context() as patch:
        patch.setattr(proof, "FROZEN_SHA256", "another")
        with pytest.raises(proof.Refused, match="not the one that was frozen"):
            proof.allow_test(2001)
    with monkeypatch.context() as patch:
        patch.setattr(protocol, "PROTOCOL_SHA256", "another")
        with pytest.raises(proof.Refused, match="not the one that was hashed"):
            proof.allow_test(2001)


@pytest.mark.usefixtures("_allowed")
def test_a_seed_is_not_opened_twice(monkeypatch, tmp_path):
    monkeypatch.setattr(proof, "result_path", lambda seed: tmp_path / f"{seed}.json")
    (tmp_path / "2001.json").write_text("{}")
    with pytest.raises(proof.Refused, match="opened before"):
        proof.allow_test(2001)


# --- the stored results and the report ----------------------------------------------------------


@pytest.mark.parametrize("seed", [*protocol.BUILD_SEEDS, *protocol.TEST_SEEDS])
def test_a_stored_result_is_of_the_fixed_protocol_and_model(seed):
    stored = json.loads(proof.result_path(seed).read_text(encoding="utf-8"))
    assert stored["seed"] == seed
    assert stored["made_by"]["protocol_sha256"] == protocol.PROTOCOL_SHA256
    assert stored["made_by"]["sources_sha256"] == proof.FROZEN_SHA256
    for calls, ways in stored["found"].items():
        assert {way["calls"] for way in ways.values()} == {4 * int(calls)}


def test_the_report_is_what_the_stored_results_say():
    assert proof.REPORT.read_text(encoding="utf-8") == proof.written_report()


def test_the_report_adds_up_no_two_currencies():
    money = proof.written_report().split("## MRR of the leavers found")[1]
    rows = [line.split(" | ") for line in money.splitlines() if line.startswith("| ")][2:]
    assert len(rows) == 3 * (len(protocol.TEST_SEEDS) + 1)
    assert {row[1] for row in rows} == {"EUR", "GBP", "USD"}


# --- not in the service -------------------------------------------------------------------------


def test_the_service_loads_nothing_of_the_forecast():
    code = (
        "import sys, churnsense.api.main; "
        "sys.exit(any(m.startswith(('churnsense.saas_forecast', 'churnsense.saas_history')) "
        "for m in sys.modules))"
    )
    ran = subprocess.run([sys.executable, "-c", code], check=False, capture_output=True, text=True)
    assert ran.returncode == 0, ran.stderr


def test_only_the_builder_of_the_sites_file_uses_the_model():
    """What learns and forecasts is used where the image is built, and nowhere a request goes."""
    outside = {
        str(path.relative_to(SOURCE)): re.findall(
            r"^[ \t]*(?:from|import) churnsense\.saas_forecast.*", path.read_text("utf-8"), re.M
        )
        for path in SOURCE.rglob("*.py")
        if path.parent.name != "saas_forecast"
    }
    taken = {name: [line.split(" import ")[0] for line in lines] for name, lines in outside.items()}
    assert {name: lines for name, lines in taken.items() if lines} == {
        # It counts an account's weeks as the proof does, so it takes that one module.
        "saas_site/build.py": ["from churnsense.saas_forecast.features"],
        "saas_site/forecast.py": ["from churnsense.saas_forecast"],
    }
    kept = {path.suffix for path in (SOURCE / "saas_forecast").iterdir() if path.is_file()}
    assert kept == {".py"}
    assert {path.suffix for path in proof.RESULTS.iterdir()} == {".json", ".md"}
