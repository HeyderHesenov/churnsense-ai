"""The forecast the site shows (``churnsense.saas_site.forecast``): which model it is of, and that
every figure of its answers is what the file's own rows say.

The figures are worked out here a second time with none of the application's code: from the rows
of the site's file (made once, ``history_file``), from the clean tables, and from the stored
results of the proof. Nothing is trained here. The task's own check list (C6) is written down
below as what is expected of today's data.
"""

from __future__ import annotations

import asyncio
import copy
import dataclasses
import json
import sqlite3
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from statistics import fmean

import pandas as pd
import pytest

from churnsense.config import Deployment, load_config
from churnsense.saas_site import book, forecast, identity
from churnsense.workspace import accounts, forecast_api
from tests.public_v2 import build_app, client, factory_for, open_gate, running, tmpfs_root

REPO = Path(__file__).resolve().parents[1]
RESULTS = REPO / "reports" / "saas_forecast"
LAST = date(2026, 10, 25)
TEST_DAYS = [date(2026, 4, 19), date(2026, 5, 17), date(2026, 6, 14), date(2026, 7, 12)]
#: The share that left on the four test days.
AVERAGE = Decimal(1510) / 35224
FORECAST = "/api/v2/forecast"
ACCOUNTS = f"{FORECAST}/accounts"
EVIDENCE = f"{FORECAST}/evidence"


def _round(value, places: int) -> str:
    exact = value if isinstance(value, Decimal) else Decimal(repr(value))
    return str(exact.quantize(Decimal(1).scaleb(-places), ROUND_HALF_UP))


@pytest.fixture(scope="module")
def con(history_file):
    opened = sqlite3.connect(f"{history_file.as_uri()}?mode=ro", uri=True)
    opened.row_factory = sqlite3.Row
    yield opened
    opened.close()


@pytest.fixture(scope="module")
def rows(con) -> list[dict]:
    """Every account: the list's own columns beside what the file says of its forecast."""
    found = []
    for r in con.execute(
        "SELECT a.number, a.status, a.level, a.currency, a.days_to_renewal, f.chance, f.body "
        "FROM accounts AS a LEFT JOIN forecasts AS f USING (number) ORDER BY a.number"
    ):
        said = json.loads(r["body"])
        found.append(
            {**dict(r), "said": said, "p": Decimal(r["chance"] or 0) / 10**9}
            | ({"mrr": Decimal(said["expected_loss"]["mrr"])} if said["expected_loss"] else {})
        )
    return found


@pytest.fixture(scope="module")
def forecasted(rows) -> list[dict]:
    return [r for r in rows if r["said"]["standing"] == "forecast"]


@pytest.fixture(scope="module")
def overview(con) -> dict:
    return json.loads(con.execute("SELECT body FROM answers WHERE name = 'forecast'").fetchone()[0])


@pytest.fixture(scope="module")
def evidence(con) -> dict:
    return json.loads(con.execute("SELECT body FROM answers WHERE name = 'evidence'").fetchone()[0])


@pytest.fixture(scope="module")
def stored() -> dict[int, dict]:
    return {
        seed: json.loads((RESULTS / f"seed-{seed}.json").read_text())
        for seed in (777, *range(2001, 2011))
    }


def _tier(p: Decimal) -> str:
    times = p / AVERAGE
    if times < 1:
        return "below_average"
    return "one_to_two" if times < 2 else "two_to_four" if times < 4 else "four_or_more"


# --- the task's check list ------------------------------------------------------------------------


def test_who_pays_and_who_has_a_forecast(rows, forecasted, overview):
    standing = Counter(r["said"]["standing"] for r in rows)
    assert (standing["forecast"], standing["too_new"]) == (9550, 547)
    assert sum(r["status"] in ("active", "past_due") for r in rows) == 10097
    assert Counter(r["currency"] for r in forecasted) == {"USD": 5734, "EUR": 2483, "GBP": 1333}
    assert overview["accounts"] == {
        "paying": 10097,
        "with_forecast": 9550,
        "too_new": 547,
        "not_paying": standing["not_paying"],
    }


def test_the_mean_chances_and_the_expected_leavers(forecasted, overview):
    for n, (days, mean) in enumerate({30: "2.08", 60: "4.06", 90: "5.51"}.items()):
        chances = [Decimal(r["said"]["chances"][n]["percent"]) for r in forecasted]
        assert _round(sum(chances) / len(chances), 2) == mean
        horizon = overview["horizons"][n]
        assert (horizon["days"], horizon["mean_percent"]) == (days, mean)
    leavers = defaultdict(Decimal)
    for r in forecasted:
        leavers[r["currency"]] += r["p"]
    expected = {"USD": "314.2", "EUR": "136.5", "GBP": "75.8"}
    assert {c: _round(n, 1) for c, n in leavers.items()} == expected
    assert _round(sum(leavers.values()), 1) == "526.5"
    said = overview["horizons"][2]
    assert said["expected_leavers"] == "526.5"
    assert {c["currency"]: c["expected_leavers"] for c in said["currencies"]} == expected


def test_the_expected_loss_is_the_chance_times_the_core_mrr_in_each_currency(
    forecasted, overview, history_tables
):
    held = history_tables["subscriptions"]
    core = held[(held["product"] == "core") & (held.plan != "Trial")]
    core = core[
        (core.started_at <= str(LAST)) & (core.ended_at.isna() | (core.ended_at > str(LAST)))
    ]
    core = core.set_index("account_id").mrr
    loss = defaultdict(Decimal)
    for r in forecasted:
        said = r["said"]["expected_loss"]
        assert r["mrr"] == Decimal(core[r["said"]["account_id"]])
        assert said["mrr_is"] == "core_subscription"
        assert said["currency"] == r["currency"]
        assert said["amount"] == _round(r["p"] * r["mrr"], 2)
        loss[r["currency"]] += r["p"] * r["mrr"]
    expected = {"USD": "2689756.18", "EUR": "1145104.40", "GBP": "774543.49"}
    assert {c: _round(n, 2) for c, n in loss.items()} == expected
    assert {
        c["currency"]: c["expected_loss"] for c in overview["horizons"][2]["currencies"]
    } == expected


def test_the_add_ons_are_in_the_shown_mrr_and_not_in_the_expected_loss(con):
    number = 23854
    row = json.loads(con.execute("SELECT body FROM rows WHERE number = ?", (number,)).fetchone()[0])
    said = json.loads(
        con.execute("SELECT body FROM forecasts WHERE number = ?", (number,)).fetchone()[0]
    )
    assert (row["mrr"], said["expected_loss"]["mrr"]) == ("222776.84", "211656.80")


def test_the_tiers(forecasted, overview):
    accounts_, leavers = Counter(), defaultdict(Decimal)
    for r in forecasted:
        tier = _tier(r["p"])
        assert r["said"]["tier"] == tier
        # Cut, not rounded: 1.96 times is never said to be 2.0.
        assert Decimal(r["said"]["times_average"]) <= r["p"] / AVERAGE
        accounts_[tier] += 1
        leavers[tier] += r["p"]
    expected = {
        "below_average": (5433, "45.5"),
        "one_to_two": (2082, "128.3"),
        "two_to_four": (1365, "160.6"),
        "four_or_more": (670, "192.1"),
    }
    assert {t: (accounts_[t], _round(leavers[t], 1)) for t in expected} == expected
    assert {
        t["tier"]: (t["accounts"], t["expected_leavers"]) for t in overview["tiers"]
    } == expected
    assert overview["average"] == {"percent": "4.2868", "left": 1510, "accounts": 35224}
    assert sum(t["tested"] for t in overview["tiers"]) == 35224
    assert sum(t["tested_left"] for t in overview["tiers"]) == 1510


def test_the_rules_beside_the_forecast(forecasted, overview):
    pairs = Counter((r["level"], r["said"]["tier"]) for r in forecasted)
    tiers = ["below_average", "one_to_two", "two_to_four", "four_or_more"]
    expected = {
        "attention": [627, 653, 760, 468],
        "watch": [885, 378, 260, 116],
        "no_signals": [3921, 1051, 345, 86],
    }
    assert {level: [pairs[level, t] for t in tiers] for level in expected} == expected
    assert {(x["level"], x["tier"]): x["accounts"] for x in overview["levels_by_tier"]} == pairs
    views = {v["view"]: v["accounts"] for v in overview["views"]}
    assert (views["only_rules"], views["only_forecast"], views["too_new"]) == (627, 431, 547)


def _divided(calls: int, held: Counter) -> dict[str, int]:
    """Whole calls by the share of the accounts, the rest to the largest remainders."""
    total = sum(held.values())
    given = {c: calls * n // total for c, n in held.items()}
    rest = sorted(held, key=lambda c: (-(calls * held[c] % total), -held[c], c))
    for currency in rest[: calls - sum(given.values())]:
        given[currency] += 1
    return given


def _called(forecasted, key) -> list[str]:
    given = _divided(25, Counter(r["currency"] for r in forecasted))
    return [
        r["said"]["account_id"]
        for currency, many in given.items()
        for r in sorted((r for r in forecasted if r["currency"] == currency), key=key)[:many]
    ]


def test_the_first_25_calls(forecasted, overview):
    def by_id(r):
        return r["said"]["account_id"]

    def renews(r):
        return r["days_to_renewal"] is not None and r["days_to_renewal"] <= 90

    listed = overview["call_list"]
    given = {c["currency"]: c["calls"] for c in listed["currencies"]}
    assert given == {"USD": 15, "EUR": 7, "GBP": 3}
    mine = _called(forecasted, lambda r: (-r["p"] * r["mrr"], by_id(r)))
    assert {r["account_id"] for r in listed["rows"]} == set(mine)
    for currency in given:
        of = [r for r in listed["rows"] if r["forecast"]["expected_loss"]["currency"] == currency]
        assert [r["place"] for r in of] == list(range(1, given[currency] + 1))
        assert [r["account_id"] for r in of] == [
            a for a in mine if a in {r["account_id"] for r in of}
        ]
    simple = _called(forecasted, lambda r: (not renews(r), -r["mrr"], by_id(r)))
    rules = _called(forecasted, lambda r: (r["level"] != "attention", -r["mrr"], by_id(r)))
    assert (len(set(mine) & set(simple)), len(set(mine) & set(rules))) == (15, 13)
    assert (listed["also_simple_way"], listed["also_rules"]) == (15, 13)
    first = {
        "SYN-23854": ("68.0", "143931.30", "USD", 1),
        "SYN-14532": ("55.9", "113891.32", "USD", 2),
        "SYN-17575": ("37.6", "84021.49", "USD", 3),
        "SYN-20712": ("33.4", "54261.35", "EUR", 1),
        "SYN-28677": ("47.4", "90563.23", "GBP", 1),
    }
    found = {
        r["account_id"]: (
            _round(Decimal(r["forecast"]["chances"][2]["percent"]), 1),
            r["forecast"]["expected_loss"]["amount"],
            r["forecast"]["expected_loss"]["currency"],
            r["place"],
        )
        for r in listed["rows"]
        if r["account_id"] in first
    }
    assert found == first


def test_all_four_earlier_days_and_what_then_happened(overview, history_tables):
    """Who paid and had been a customer for more than 60 days, and who left: from the tables."""
    held, who = history_tables["subscriptions"], history_tables["accounts"]
    core = held[(held["product"] == "core") & (held.plan != "Trial")].merge(
        who[["account_id", "customer_since"]], on="account_id"
    )
    starts, ends, since = (
        pd.to_datetime(core[c]) for c in ("started_at", "ended_at", "customer_since")
    )
    counted = []
    for day in map(pd.Timestamp, TEST_DAYS):
        on = (starts <= day) & (ends.isna() | (ends > day)) & (since < day - timedelta(days=60))
        gone = (core.end_reason == "canceled") & (ends > day) & (ends <= day + timedelta(days=90))
        known = set(core.account_id[on])
        counted.append((len(known), len(known & set(core.account_id[gone]))))
    assert counted == [(8549, 345), (8720, 372), (8905, 403), (9050, 390)]
    said = overview["past_days"]
    assert [date.fromisoformat(d["day"]) for d in said] == TEST_DAYS
    assert [(d["accounts"], d["left"]) for d in said] == counted
    assert [_round(Decimal(d["expected"]), 0) for d in said] == ["325", "344", "372", "397"]


def test_how_much_of_todays_mean_is_the_first_week_of_the_demo_data(
    forecasted, overview, history_tables
):
    who = history_tables["accounts"].set_index("account_id").customer_since
    first, others = [], []
    for r in forecasted:
        joined = str(who[r["said"]["account_id"]])[:10]
        (first if "2022-10-31" <= joined <= "2022-11-06" else others).append(r["p"] * 100)
    assert len(first) == 1361
    means = [_round(sum(x) / len(x), 1) for x in (first, others)]
    assert means == ["10.8", "4.6"]
    said = overview["first_week"]
    assert [said["accounts"], said["mean_percent"], said["others_mean_percent"]] == [1361, *means]


# --- one account ----------------------------------------------------------------------------------


def test_every_account_has_a_forecast_or_the_reason_why_not(rows, history_tables):
    since = history_tables["accounts"].set_index("account_id").customer_since
    for r in rows:
        said = r["said"]
        has = said["standing"] == "forecast"
        for field in ("chances", "tier", "times_average", "expected_loss", "reasons"):
            assert (said[field] is not None) is has, (said["account_id"], field)
        pays = r["status"] in ("active", "past_due")
        assert pays is (said["standing"] != "not_paying")
        assert (said["customer_days"] is not None) is (said["standing"] == "too_new")
        if pays:
            days = (LAST - date.fromisoformat(str(since[said["account_id"]])[:10])).days
            assert (days > 60) is has
            assert has or said["customer_days"] == days


def test_a_longer_time_never_has_a_smaller_chance(forecasted):
    for r in forecasted:
        chances = r["said"]["chances"]
        assert [c["days"] for c in chances] == [30, 60, 90]
        shares = [Decimal(c["percent"]) for c in chances]
        assert 0 <= shares[0] <= shares[1] <= shares[2] <= 100
        assert chances[2]["percent"] == _round(r["p"] * 100, 2)


def test_a_chance_too_small_to_write_can_be_said_to_be_less_than_it(forecasted, overview):
    assert overview["smallest_percent"] == "0.1"
    assert sum(_round(r["p"] * 100, 1) == "0.0" for r in forecasted) == 3603
    assert "not zero" in overview["definitions"]["chance"]


def test_the_reasons_are_at_most_three_and_none_is_an_answer_too(forecasted, overview):
    about = Counter()
    for r in forecasted:
        reasons = r["said"]["reasons"]
        assert len({x["code"] for x in reasons}) == len(reasons) <= 3
        # Only what it is: no share and no points, which the model does not give.
        assert all(set(x) == {"code", "about"} for x in reasons)
        about.update(x["about"] for x in reasons)
    assert sum(not r["said"]["reasons"] for r in forecasted) == 2629
    assert about["calls"] < 50 < about["renewal"]
    assert "not missing data" in overview["definitions"]["no_reasons"]
    assert "not why" in overview["definitions"]["reasons"]
    assert "does not show that a call makes" in overview["definitions"]["calls"]


def test_the_rules_and_the_forecast_are_never_one_score(rows):
    fields = set(rows[0]["said"])
    assert not {f for f in fields if "score" in f or "level" in f or "risk" in f}


# --- which model it is ----------------------------------------------------------------------------


def test_every_forecast_and_the_evidence_name_the_model_the_proof_is_of(
    con, rows, overview, evidence, stored
):
    """Red as soon as the site shows one model and the proof speaks of another."""
    meta = {r["name"]: r["value"] for r in con.execute("SELECT name, value FROM meta")}
    proven = forecast.proven_version(stored[777])
    assert {r["said"]["model_version"] for r in rows} == {proven}
    assert overview["model_version"] == evidence["model_version"] == proven
    assert meta["forecast_version"] == proven
    assert {r[0] for r in con.execute("SELECT DISTINCT model_version FROM past_calls")} == {proven}
    # Every seed of the evidence was measured with the same sources and libraries.
    assert {forecast.proven_version(r) for r in stored.values()} == {proven}


def test_the_evidence_in_the_file_is_of_the_stored_results_as_they_are_now(con):
    [(kept,)] = con.execute("SELECT value FROM meta WHERE name = 'forecast_proof_sha256'")
    assert kept == forecast.proof_sha256(), "run make saas-site: the stored results changed"


@pytest.mark.parametrize("changed", ["sources_sha256", "numpy", "pandas", "scikit-learn"])
def test_a_proof_of_another_model_stops_the_build(stored, changed):
    other = copy.deepcopy(stored[777])
    other["made_by"][changed] = "0" * 64
    here = forecast.proven_version(stored[777])
    assert forecast.proven_version(other) != here
    with pytest.raises(forecast.ForecastMismatch, match="the proof is of the model"):
        forecast.compare(other, pd.DataFrame(), here)


def test_another_data_set_is_another_model(stored, monkeypatch):
    here = forecast.proven_version(stored[777])
    monkeypatch.setattr(forecast, "data_sha256", lambda: "0" * 64)
    assert forecast.proven_version(stored[777]) != here


def test_changed_sources_stop_the_build(stored, monkeypatch):
    monkeypatch.setattr(forecast.proof, "sources_sha256", lambda: "0" * 64)
    with pytest.raises(forecast.ForecastMismatch, match="not the frozen ones"):
        forecast.compare(stored[777], pd.DataFrame(), forecast.proven_version(stored[777]))


def test_a_model_that_finds_something_else_stops_the_build(stored, monkeypatch):
    """One leaver fewer in 100 calls is enough; a mean may differ only past its fifth decimal."""
    result = stored[777]
    here = forecast.proven_version(result)
    parts = ("accounts", "leavers", "found", "ratio", "tiers", "groups")
    again = {name: copy.deepcopy(result[name]) for name in parts} | {"rows": 35224}
    assert [again["found"]["25"][w]["leavers"] for w in ("forecast", "simple", "rules")] == [
        30,
        21,
        8,
    ]
    monkeypatch.setattr(forecast, "measured_again", lambda _: again)
    forecast.compare(result, pd.DataFrame(), here)
    again["ratio"]["90"] += 5e-6
    forecast.compare(result, pd.DataFrame(), here)
    again["ratio"]["90"] += 1e-3
    with pytest.raises(forecast.ForecastMismatch, match="ratio/90"):
        forecast.compare(result, pd.DataFrame(), here)
    again["ratio"] = result["ratio"]
    again["found"]["25"]["forecast"]["leavers"] = 29
    with pytest.raises(forecast.ForecastMismatch, match="found/25/forecast/leavers"):
        forecast.compare(result, pd.DataFrame(), here)


# --- the evidence ---------------------------------------------------------------------------------


def _mean(tested, of) -> float:
    return fmean(of(r) for r in tested)


def test_the_headline_is_the_mean_of_the_ten_new_seeds(evidence, stored):
    tested = [stored[seed] for seed in range(2001, 2011)]
    for said, calls in zip(evidence["tested"]["calls"], ("10", "25", "50", "100"), strict=True):
        assert said["calls_a_day"] == int(calls) and said["calls"] == 4 * int(calls)
        for way in ("forecast", "simple", "rules"):
            for what in ("leavers", "accounts"):
                mean = _mean(tested, lambda r, w=way, x=what, c=calls: r["found"][c][w][x])
                assert said[way][what] == _round(mean, 1)
        ahead = [r["found"][calls]["forecast"]["leavers"] for r in tested]
        behind = [r["found"][calls]["simple"]["leavers"] for r in tested]
        assert said["seeds_ahead"] == sum(a > b for a, b in zip(ahead, behind, strict=True))
    headline = evidence["headline"]
    assert headline == evidence["tested"]["calls"][1]
    assert [headline[w]["leavers"] for w in ("forecast", "simple", "rules")] == [
        "21.5",
        "12.6",
        "5.0",
    ]
    assert evidence["stayed_percent"] == "78.5"
    # The site's own seed is apart, and is not in the mean.
    assert evidence["tested"]["seeds"] == list(range(2001, 2011))
    assert evidence["site"]["seeds"] == [777]
    assert evidence["site"]["calls"][1]["forecast"]["leavers"] == "30.0"


def test_the_fit_and_the_weak_groups_are_the_stored_ones(evidence, stored):
    tested = [stored[seed] for seed in range(2001, 2011)]
    for part, results in (("tested", tested), ("site", [stored[777]])):
        for said in evidence[part]["fit"]:
            h = str(said["days"])
            assert said["ratio"] == _round(_mean(results, lambda r, h=h: r["ratio"][h]), 3)
            assert said["pr_auc"] == _round(_mean(results, lambda r, h=h: r["pr_auc"][h]), 3)
        for said in evidence[part]["tenths"]:
            tiers = [r["tiers"][str(said["days"])] for r in results]
            for k, tenth in enumerate(said["tenths"]):
                for mine, theirs in (("forecast_percent", "forecast"), ("left_percent", "left")):
                    share = fmean(t[k][theirs] for t in tiers)
                    assert abs(Decimal(tenth[mine]) - Decimal(100 * share)) <= Decimal("0.0500001")
    groups = {(g["about"], g["group"]): g["times_share"] for g in evidence["tested"]["groups"]}
    assert groups["billing", "monthly"] == "2.7"
    assert groups["billing", "annual"] == "11.2"
    assert len(groups) == len(tested[0]["groups"])


def test_where_the_simple_way_finds_more_is_said(evidence, stored):
    more = [
        (seed, currency)
        for seed, r in stored.items()
        for currency, amount in r["found"]["25"]["simple"]["mrr"].items()
        if amount > r["found"]["25"]["forecast"]["mrr"][currency]
    ]
    said = evidence["simple_finds_more"]
    assert (said["pairs"], said["of"]) == (8, 33) == (len(more), len(evidence["mrr"]))
    assert {(m["seed"], m["currency"]) for m in said["which"]} == set(more)


def test_the_evidence_says_what_it_is_worth(evidence, overview):
    said = " ".join(evidence["notes"])
    for words in (
        "All of the data is synthetic",
        "used while the model was built",
        "would not have left",
        "the simple way finds leavers who pay more",
        "weakest for accounts billed monthly",
    ):
        assert words in said
    for text in (json.dumps(evidence), json.dumps(overview)):
        assert "always ahead" not in text
        # The design's own figures are of another model, and some of parts nobody measured.
        for unmeasured in ("Online Retail", "upper limit", "control data", "ROC"):
            assert unmeasured not in text


# --- the lists of the past days, for the step after the next --------------------------------------


def test_the_past_lists_are_what_the_proof_counted(con, stored):
    for calls in (10, 25, 50, 100):
        for way in ("forecast", "simple"):
            [(many, left, who)] = con.execute(
                "SELECT COUNT(*), SUM(left90), COUNT(DISTINCT CASE WHEN left90 THEN account_id END)"
                " FROM past_calls WHERE way = ? AND calls_a_day <= ?",
                (way, calls),
            )
            found = stored[777]["found"][str(calls)][way]
            assert (many, left, who) == (found["calls"], found["leavers"], found["accounts"])
            mrr = con.execute(
                "SELECT currency, SUM(mrr) FROM past_calls "
                "WHERE way = ? AND calls_a_day <= ? AND left90 GROUP BY 1",
                (way, calls),
            )
            kept = {c: round(100 * amount) for c, amount in found["mrr"].items() if amount}
            assert dict(mrr.fetchall()) == kept
    for r in con.execute("SELECT * FROM past_calls"):
        assert r["left30"] <= r["left60"] <= r["left90"]
        assert r["level"] in ("attention", "watch", "no_signals")


# --- over HTTP ------------------------------------------------------------------------------------


@pytest.fixture
def both(history, monkeypatch):
    """This process shows the history and its forecast."""
    cfg = accounts.load_config()
    shown = dataclasses.replace(
        cfg, deployment=dataclasses.replace(cfg.deployment, v2_forecast="shown")
    )
    monkeypatch.setattr(accounts, "load_config", lambda: shown)
    return accounts.chosen()


def _get(monkeypatch, tmp_path, *paths: str, name: str = "root") -> list:
    """What the public demo answers."""
    factory, _ = factory_for(tmpfs_root(tmp_path, name))
    app = build_app(open_gate(monkeypatch), factory)

    async def asked():
        async with running(app), client(app) as c:
            return [await c.get(path) for path in paths]

    return asyncio.run(asyncio.wait_for(asked(), 120))


def test_the_forecast_has_no_address_until_it_is_shown(history, monkeypatch, tmp_path):
    paths = (FORECAST, EVIDENCE, ACCOUNTS, f"{ACCOUNTS}/SYN-23854", "/api/v2/nothing")
    answers = _get(monkeypatch, tmp_path, *paths)
    assert {(a.status_code, a.content) for a in answers} == {(404, answers[-1].content)}


def test_no_other_answer_changes_when_it_is_shown(history, monkeypatch, tmp_path):
    """Nothing else of V2 knows of it: the same bytes, whether it is shown or not."""
    paths = (
        "/api/v2/portfolio/summary",
        "/api/v2/accounts?page_size=5",
        "/api/v2/accounts?sort=call_order",
        "/api/v2/accounts?sort=forecast",
        "/api/v2/accounts/SYN-23854",
        "/api/v2/accounts/SYN-23854/year",
        "/api/v2/cohorts/retention",
    )
    closed = _get(monkeypatch, tmp_path, *paths, name="closed")
    cfg = accounts.load_config()
    deployment = dataclasses.replace(cfg.deployment, v2_forecast="shown")
    shown = dataclasses.replace(cfg, deployment=deployment)
    monkeypatch.setattr(accounts, "load_config", lambda: shown)
    opened = _get(monkeypatch, tmp_path, *paths, FORECAST, name="opened")
    assert opened[-1].status_code == 200
    assert [a.content for a in closed] == [a.content for a in opened[:-1]]
    assert [a.status_code for a in closed] == [200, 200, 200, 422, 200, 200, 200]


def test_an_account_says_its_forecast_or_why_it_has_none(both, rows, monkeypatch, tmp_path):
    ids = {r["said"]["standing"]: r["said"]["account_id"] for r in rows}
    answers = _get(
        monkeypatch,
        tmp_path,
        *(f"{ACCOUNTS}/{account}" for account in ids.values()),
        f"{ACCOUNTS}/SYN-99999",
        f"{ACCOUNTS}/syn-23854",
        f"{ACCOUNTS}/SYN-23854?horizon=30",
    )
    for standing, answer in zip(ids, answers, strict=False):
        body = answer.json()
        assert answer.status_code == 200 and body["forecast"]["standing"] == standing
        assert body["average"]["percent"] == "4.2868"
        assert "too_new" in body["definitions"]
    assert [a.status_code for a in answers[3:]] == [404, 404, 422]


def test_the_list_by_forecast_and_by_expected_loss(both, rows, monkeypatch, tmp_path):
    ask = f"{ACCOUNTS}?page_size=100"
    first, loss, refused, last = _get(
        monkeypatch,
        tmp_path,
        ask,
        f"{ask}&order=expected_loss&currency=EUR",
        f"{ask}&order=expected_loss",
        f"{ask}&page=10000",
    )
    place = {"forecast": 0, "too_new": 1, "not_paying": 2}

    def ids(found):
        return [r["said"]["account_id"] for r in found]

    ordered = sorted(rows, key=lambda r: (place[r["said"]["standing"]], -r["p"], r["number"]))
    body = first.json()
    assert [r["account"]["account_id"] for r in body["rows"]] == ids(ordered[:100])
    assert body["headings"] == [
        {"standing": "forecast", "accounts": 9550},
        {"standing": "too_new", "accounts": 547},
        {"standing": "not_paying", "accounts": len(rows) - 10097},
    ]
    assert sum(h["accounts"] for h in body["headings"]) == body["total"] == len(rows)
    euro = [r for r in rows if r["currency"] == "EUR" and r["said"]["expected_loss"]]
    euro.sort(key=lambda r: (-Decimal(r["said"]["expected_loss"]["amount"]), r["number"]))
    assert [r["account"]["account_id"] for r in loss.json()["rows"]] == ids(euro[:100])
    assert refused.status_code == 422
    assert "currency" in refused.text
    assert last.json()["page"] == last.json()["pages"]
    assert ids(ordered[-1:]) == [last.json()["rows"][-1]["account"]["account_id"]]


def test_the_four_views_and_their_counts(both, con, rows, monkeypatch, tmp_path):
    signals = {}
    for r in con.execute("SELECT number, body FROM rows"):
        codes = [i["code"] for i in json.loads(r["body"])["assessment"]["indicators"]]
        signals[r["number"]] = set(codes)
    high = ("two_to_four", "four_or_more")
    inside = {
        "only_rules": lambda r: r["level"] == "attention" and r["said"]["tier"] == "below_average",
        "only_forecast": lambda r: r["level"] == "no_signals" and r["said"]["tier"] in high,
        "early_warning": lambda r: bool(signals[r["number"]] - {"renewal_due"}),
        "too_new": lambda r: r["said"]["standing"] == "too_new",
    }
    under = "currency=GBP&page_size=100"
    answers = _get(
        monkeypatch,
        tmp_path,
        *(f"{ACCOUNTS}?view={view}&{under}" for view in inside),
        f"{ACCOUNTS}?{under}&tier=four_or_more&level=no_signals",
        f"{ACCOUNTS}?view=everything",
    )
    pounds = [r for r in rows if r["currency"] == "GBP"]
    counts = {view: sum(map(is_in, pounds)) for view, is_in in inside.items()}
    assert all(counts.values())
    for (view, is_in), answer in zip(inside.items(), answers, strict=False):
        body = answer.json()
        assert body["total"] == counts[view]
        # The counts of all four are the same whichever is open.
        assert {v["view"]: v["accounts"] for v in body["views"]} == counts
        mine = {r["said"]["account_id"] for r in pounds if is_in(r)}
        assert {r["account"]["account_id"] for r in body["rows"]} <= mine
        for row in body["rows"]:
            assert row["early_warning"] is inside["early_warning"](
                {"number": int(row["account"]["account_id"][4:])}
            )
    cell = [r for r in pounds if r["said"]["tier"] == "four_or_more" and r["level"] == "no_signals"]
    assert answers[4].json()["total"] == len(cell) > 0
    assert answers[5].status_code == 422


def test_the_capacity_measurement_asks_for_addresses_that_answer(both, monkeypatch, tmp_path):
    from scripts import measure_capacity as measure

    accounts_path = {"account": ["/api/v2/accounts/SYN-23854"]}
    monkeypatch.setattr(measure, "reader_paths", lambda _: accounts_path)
    asked = measure.forecast_paths("")
    assert len(asked) == 5  # a round's budget
    firsts = [paths[0] for paths in asked.values()]
    assert {a.status_code for a in _get(monkeypatch, tmp_path, *firsts)} == {200}


def test_no_address_gives_what_came_after_a_past_day(both, monkeypatch, tmp_path):
    answers = _get(monkeypatch, tmp_path, FORECAST, EVIDENCE, ACCOUNTS, f"{ACCOUNTS}/SYN-23854")
    for answer in answers:
        for word in ('"left30"', '"left90"', "canceled_at", "past_calls", "truth"):
            assert word not in answer.text


# --- nothing that could run ----------------------------------------------------------------------


def test_the_server_reads_the_forecast_and_loads_none_of_its_code():
    """What reads the file has neither the model nor what makes it: nothing there could train."""
    code = (
        "import sys\n"
        "import churnsense.api.main\n"
        "from churnsense.workspace import forecast_api\n"
        "from churnsense.saas_site.book import SiteBook\n"
        "assert SiteBook().account_forecast('SYN-23854').forecast.tier\n"
        "made_by = ('churnsense.saas_forecast', 'churnsense.saas_site.forecast', "
        "'churnsense.saas_site.build')\n"
        "here = {m for m in sys.modules if m.startswith(made_by)}\n"
        "sys.exit(', '.join(here - {'churnsense.saas_site.forecast_schemas'}) or 0)"
    )
    ran = subprocess.run([sys.executable, "-c", code], check=False, capture_output=True, text=True)
    assert ran.returncode == 0, ran.stderr


def test_the_file_holds_no_model_and_no_training_row(con):
    kinds = {
        (table, column["name"]): column["type"]
        for (table,) in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
        for column in con.execute(f"PRAGMA table_info({table})")
        if table in ("forecasts", "past_calls")
    }
    assert "BLOB" not in kinds.values()
    days = {r[0] for r in con.execute("SELECT DISTINCT day FROM past_calls")}
    assert days == {str(day) for day in TEST_DAYS}


def test_every_query_of_the_forecast_spends_the_budget_and_needs_the_history():
    assert {FORECAST, EVIDENCE, ACCOUNTS} == {f"/api/v2{p}" for p in forecast_api.QUERY_PATHS}
    assert load_config().deployment.v2_forecast == "off" == Deployment().v2_forecast
    assert identity.FORECAST_ORDERS.keys() == {"forecast", "expected_loss"}
    assert {"saas_site/forecast.py", "saas_forecast/model.py"} <= set(identity.BUILDERS)
    assert isinstance(book.SiteBook.name, str)
