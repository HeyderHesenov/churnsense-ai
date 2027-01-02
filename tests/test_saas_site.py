"""The file the site reads the generated history from (``churnsense.saas_site``).

What it says is worked out here a second time from the clean tables, with none of the code that
wrote it: what is compared is the rule, and no figure of today's is written down. The rules'
levels are compared with the proof's own, account by account.
"""

from __future__ import annotations

import json
import shutil
import sqlite3
import subprocess
import sys
import zlib
from collections import Counter
from datetime import date, timedelta
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from churnsense.saas_forecast import features
from churnsense.saas_forecast import rules as proof
from churnsense.saas_site import book, identity, rules
from churnsense.workspace import action_playbooks

REPO = Path(__file__).resolve().parents[1]
LAST = pd.Timestamp("2026-10-25")
FIRST = pd.Timestamp("2024-10-28")
DATES = [date(2026, 8, 2), date(2026, 8, 30), date(2026, 9, 27), date(2026, 10, 25)]


@pytest.fixture(scope="module")
def shown(history_file) -> book.SiteBook:
    return book.SiteBook(history_file)


def _cut(part, whole) -> str:
    """The exact share in percent, cut to one decimal."""
    tenths = int(1000 * Fraction(int(part), int(whole)))
    return f"{tenths // 10}.{tenths % 10}"


def _money(cents) -> Decimal:
    return Decimal(int(cents)) / 100


class Tables:
    """The clean tables, read plainly."""

    def __init__(self, tables: dict[str, pd.DataFrame]) -> None:
        rows = tables["subscriptions"].copy()
        rows["starts"] = pd.to_datetime(rows.started_at)
        rows["ends"] = pd.to_datetime(rows.ended_at)
        rows["cents"] = rows.mrr.str.replace(".", "", regex=False).astype("int64")
        self.trials = rows[rows.plan == "Trial"]
        self.paid = rows[rows.plan != "Trial"]
        self.core = self.paid[self.paid["product"] == "core"]
        self.accounts = tables["accounts"].set_index("account_id")
        self.since = pd.to_datetime(self.accounts.customer_since).dropna()
        left = self.core[self.core.end_reason == "canceled"].groupby("account_id").ends.min()
        self.left = left.reindex(self.since.index)

    @staticmethod
    def on(rows: pd.DataFrame, day: pd.Timestamp) -> pd.DataFrame:
        return rows[(rows.starts <= day) & (rows.ends.isna() | (rows.ends > day))]


@pytest.fixture(scope="module")
def clean(history_tables) -> Tables:
    return Tables(history_tables)


def _answer(shown: book.SiteBook, name) -> dict:
    return json.loads(shown.answer(name).body)


# --- the figures, a second time ------------------------------------------------------------------


def test_every_account_has_the_state_its_own_rows_give_it(shown, clean):
    paying = set(clean.on(clean.core, LAST).account_id)
    trying = set(clean.on(clean.trials, LAST).account_id)
    late = shown.summary()
    states = Counter()
    for account in clean.accounts.index:
        if account in paying:
            states["paying"] += 1
        elif account in trying:
            states["trial"] += 1
        else:
            states["canceled" if account in clean.since.index else "trial_ended"] += 1
    said = json.loads(late.body)
    assert said["total_accounts"] == len(clean.accounts)
    assert said["eligible_accounts"] == states["paying"] == len(shown.paying())
    assert set(shown.paying()) == paying
    assert said["not_assessed"]["trialing"] == states["trial"]
    assert said["not_assessed"]["canceled"] == states["canceled"]
    assert said["not_assessed"]["trial_ended"] == states["trial_ended"] > 0


def test_retention_by_quarter_is_what_each_customers_own_dates_say(shown, clean):
    said = {q["quarter"]: q for q in _answer(shown, "retention")["quarters"]}
    joined = clean.since.dt.to_period("Q")
    expected = {}
    for quarter in pd.period_range("2025Q1", "2026Q3", freq="Q"):
        who = clean.since[joined == quarter]
        left = clean.left[who.index]
        cells = {}
        for months in range(3, 25, 3):
            later = pd.DateOffset(months=months)
            if quarter.end_time.normalize() + later > LAST:
                break
            stayed = int((left.isna() | (left > who + later)).sum())
            cells[months] = (stayed, _cut(stayed, len(who)))
        expected[f"{quarter.year}-Q{quarter.quarter}"] = (len(who), cells)
    assert {
        name: (q["customers"], {c["months"]: (c["stayed"], c["percent"]) for c in q["cells"]})
        for name, q in said.items()
    } == expected


def test_trials_and_returns_are_counted_from_the_rows(shown, clean):
    said = _answer(shown, "retention")
    trials = clean.trials
    assert said["trials"] == {
        "started": len(trials),
        "converted": int(trials.account_id.isin(clean.since.index).sum()),
        "ended_unpaid": int(
            (~trials.account_id.isin(clean.since.index) & trials.ends.notna()).sum()
        ),
        "running": int(trials.ends.isna().sum()),
    }
    back = clean.core[clean.core.change_type == "reactivated"]
    assert said["returned"] == {"returns": len(back), "customers": back.account_id.nunique()}


def test_lifetime_is_the_kaplan_meier_curve_of_customers_followed_from_when_they_are_seen(
    shown, clean
):
    said = _answer(shown, "lifetime")
    since, left = clean.since, clean.left
    # Whoever joined and left before the data starts is not in it: a customer who joined before
    # it is followed only if they were one on the day before, and from the age they had then.
    there = set(clean.on(clean.core, FIRST - timedelta(days=1)).account_id)
    here = (since >= FIRST) | since.index.isin(there)
    assert said["customers"] == int(here.sum())
    enters = (FIRST - since).dt.days.clip(lower=0)
    stops = (left.fillna(LAST) - since).dt.days
    gone = left.notna()
    starts = pd.date_range("2020-01-01", "2024-12-31")
    for split in said["splits"]:
        kinds = clean.accounts.loc[since.index, split["by"]]
        for group in split["groups"]:
            who = here & (kinds == group["group"])
            assert (group["customers"], group["left"]) == (int(who.sum()), int((who & gone).sum()))
            enter, stop, event = (x[who].to_numpy() for x in (enters, stops, gone))
            share, steps = Fraction(1), {0: Fraction(1)}
            for age in np.unique(stop[event]):
                followed = int(((enter <= age) & (stop >= age)).sum())
                share *= Fraction(followed - int(((stop == age) & event).sum()), followed)
                steps[int(age)] = share
            for reading in group["readings"]:
                # Read when that many months are over for everyone, whichever months they were.
                over = int((starts + pd.DateOffset(months=reading["months"]) - starts).days.max())
                kept = steps[max(age for age in steps if age <= over)]
                assert reading["percent"] == _cut(kept.numerator, kept.denominator)
                assert float(reading["low"]) < float(reading["percent"]) < float(reading["high"])


def test_the_week_most_joined_in_before_the_data_is_named_with_its_place_in_the_history(
    shown, clean
):
    said = _answer(shown, "lifetime")["before_data"]
    there = set(clean.on(clean.core, FIRST - timedelta(days=1)).account_id)
    since = clean.since[(clean.since < FIRST) & clean.since.index.isin(there)]
    weeks = since.dt.to_period("W-SUN").value_counts()
    week = pd.Period(said["largest_week"]["starts"], "W-SUN")
    assert (said["customers"], said["largest_week_customers"]) == (len(since), weeks.max())
    assert weeks[week] == weeks.max()
    assert said["largest_week_is_first"] is (week == clean.since.min().to_period("W-SUN"))


def test_the_renewals_of_the_historys_first_week_are_counted_apart(shown, clean):
    said = json.loads(shown.summary().body)
    first, window = said["first_week_renewals"], said["renewals"][0]
    week = clean.since.min().to_period("W-SUN")
    assert first["joined_from"] == week.start_time.date().isoformat()
    assert first["joined_to"] == week.end_time.date().isoformat()
    assert (first["to_days"], first["of"]) == (window["to_days"], window["accounts"])
    joined = clean.since[clean.since.dt.to_period("W-SUN") == week].index
    renewing = 0
    for account in shown.all():
        days = (account.snapshots[-1].renewal_date or date.max) - LAST.date()
        soon = timedelta(0) <= days <= timedelta(days=window["to_days"])
        renewing += soon and account.account_id in joined and bool(account.assessments[-1].level)
    assert first["accounts"] == renewing > 0


def test_revenue_moves_as_the_rows_do_to_the_cent(shown, clean):
    for currency in _answer(shown, "revenue")["currencies"]:
        rows = clean.paid[clean.paid.currency == currency["currency"]]
        end = None
        for month in currency["months"]:
            first = pd.Timestamp(month["month"] + "-01")
            last = first + pd.offsets.MonthEnd(0)
            start = _money(clean.on(rows, first - pd.Timedelta(days=1)).cents.sum())
            assert Decimal(month["start_mrr"]) == start
            assert Decimal(month["end_mrr"]) == _money(clean.on(rows, last).cents.sum())
            assert end in (None, start)
            end = Decimal(month["end_mrr"])
            parts = {name: Decimal(value) for name, value in month["parts"].items()}
            assert start + sum(parts.values()) == end
            came = rows[(rows.starts >= first) & (rows.starts <= last)]
            gone = rows[(rows.ends >= first) & (rows.ends <= last)]
            by = came.groupby("change_type").cents.sum()
            assert parts["new"] == _money(by.get("new", 0))
            assert parts["returned"] == _money(by.get("reactivated", 0))
            left = gone[gone.end_reason == "canceled"]
            assert parts["departures"] == -_money(left.cents.sum())
            assert month["more_left_than_came"] is (start > end)
            joined = clean.since[left.account_id]
            weeks = left.cents.groupby(joined.dt.to_period("W-SUN").to_numpy()).sum()
            most = month["largest_departure_week"]
            assert Decimal(most["mrr"]) == -_money(weeks.max())
            assert most["percent"] == _cut(weeks.max(), left.cents.sum())
            week = pd.Period(most["joined"]["starts"], "W-SUN")
            assert week in weeks[weeks == weeks.max()].index
            from_it = left[joined.dt.to_period("W-SUN").to_numpy() == week]
            assert most["accounts"] == from_it.account_id.nunique()
            assert most["is_first"] is (week == clean.since.min().to_period("W-SUN"))


def test_a_years_retention_follows_the_accounts_that_were_there_when_it_began(shown, clean):
    for currency in _answer(shown, "revenue")["currencies"]:
        said = currency["year"]
        rows = clean.paid[clean.paid.currency == currency["currency"]]
        before = clean.on(rows, pd.Timestamp(said["starts"])).groupby("account_id").cents.sum()
        now = clean.on(rows, pd.Timestamp(said["ends"])).groupby("account_id").cents.sum()
        now = now.reindex(before.index).fillna(0)
        assert said["accounts"] == len(before)
        assert said["nrr"]["percent"] == _cut(int(now.sum()), before.sum())
        assert said["grr"]["percent"] == _cut(int(np.minimum(now, before).sum()), before.sum())
        assert said["customers_kept"]["percent"] == _cut(int((now > 0).sum()), len(before))


def test_an_accounts_year_is_its_own_weeks(shown, history_tables, clean):
    usage = history_tables["usage_weekly"]
    for number in list(shown.paying())[:: len(shown.paying()) // 7]:
        weeks = json.loads(shown.year(number).body)["weeks"]
        assert len(weeks) == 52
        mine = usage[usage.account_id == number].set_index("week_start")
        for week in weeks:
            starts = week["starts_on"]
            held = clean.on(
                clean.core[clean.core.account_id == number],
                pd.Timestamp(starts) + pd.Timedelta(days=6),
            )
            assert week["seats"] == (int(held.seats.iloc[0]) if len(held) else None)
            if starts in mine.index:
                assert week["sessions"] == int(mine.sessions[starts])
                assert week["key_actions"] == int(mine.key_actions[starts])
            else:
                assert week["sessions"] is None


def test_each_week_of_a_year_says_what_the_account_was(shown, clean):
    """A customer, on a trial, neither any more, or neither at all: from the dates alone."""
    rows = {True: clean.core, False: clean.trials}
    by_account = {paid: dict(list(r.groupby("account_id"))) for paid, r in rows.items()}
    spans = {
        number: [
            (paid, r.starts, r.ends)
            for paid in (True, False)
            if number in by_account[paid]
            for r in by_account[paid][number].itertuples()
        ]
        for number in clean.accounts.index
    }
    found: Counter[str] = Counter()
    # Every 40th account, and the one whose weeks are of the most kinds.
    for number in clean.accounts.index[::40]:
        answer = shown.year(number)
        if answer is None:
            continue
        year = json.loads(answer.body)
        for week in year["weeks"]:
            monday = pd.Timestamp(week["starts_on"])
            sunday = monday + pd.Timedelta(days=6)
            there = {p for p, a, b in spans[number] if a <= sunday and (pd.isna(b) or b > sunday)}
            partly = any(a <= sunday and (pd.isna(b) or b > monday) for _, a, b in spans[number])
            said = (
                "customer" if True in there else "trial" if there else "ended" if partly else "none"
            )
            assert week["state"] == said, (number, week)
            assert (week["seats"] is not None) is (said == "customer")
            found[said] += 1
    assert set(found) == {"customer", "trial", "ended", "none"}


def test_the_quiet_weeks_are_quiet_in_most_accounts(shown, history_tables):
    """The dates the answer names, against the use itself: the weeks beside them are busier."""
    usage = history_tables["usage_weekly"]
    table = usage.pivot(index="account_id", columns="week_start", values="active_users")
    table.columns = pd.to_datetime(table.columns)
    seasons = json.loads(shown.year(shown.paying()[0]).body)["seasons"]
    assert [s["kind"] for s in seasons] == ["holidays", "august"]
    for season in seasons:
        starts, ends = pd.Timestamp(season["starts"]), pd.Timestamp(season["ends"])
        assert starts.dayofweek == 0 and ends.dayofweek == 6
        weeks = len(pd.date_range(starts, ends, freq="W-MON"))
        before = table[pd.date_range(end=starts - timedelta(days=7), periods=weeks, freq="W-MON")]
        during = table[pd.date_range(starts, ends, freq="W-MON")]
        whole = table.index[(before.notna().all(axis=1)) & (during.notna().all(axis=1))]
        then, now = before.loc[whole].sum(axis=1), during.loc[whole].sum(axis=1)
        large = then >= 10 * weeks
        assert (now[large] < then[large]).mean() > 0.6, season
        assert now.sum() < then.sum()


def test_only_the_days_of_a_customer_are_counted(shown, clean):
    """Day by day for who came back, from the rows' own dates; not while it was away, and not
    the time before a return with which the data begins."""
    rows = {name: r.sort_values("starts") for name, r in clean.core.groupby("account_id")}
    found = Counter()
    for account in shown.all():
        said = json.loads(shown.detail(account.account_id).body)["subscription"]
        now = account.snapshots[-1]
        if now.customer_since is None:
            assert said["tenure_days"] is None
            assert "returned_on" not in said
            continue
        own = rows[account.account_id]
        back = own[own.change_type == "reactivated"]
        since = pd.Timestamp(now.customer_since)
        if back.empty:
            ended = pd.Timestamp(now.canceled_at) if now.canceled_at else LAST
            assert said["tenure_days"] == (ended - since).days
            assert not {"returned_on", "earlier_days_known"} & set(said)
            found["left" if now.canceled_at else "stays"] += 1
            continue
        known = own.change_type.iloc[0] != "reactivated"
        spans = [(r.starts, LAST if pd.isna(r.ends) else r.ends) for r in own.itertuples()]
        if known:
            spans.append((since, own.starts.iloc[0]))
        days = {a + timedelta(days=n) for a, b in spans for n in range((b - a).days)}
        assert said["tenure_days"] == len(days)
        assert said["returned_on"] == str(back.starts.max().date())
        assert said["earlier_days_known"] is known
        found["whole" if known else "cut"] += 1
        found["left again"] += now.canceled_at is not None
    assert min(found[x] for x in ("left", "stays", "whole", "cut", "left again")) > 0


# --- the rules' levels ----------------------------------------------------------------------------


def test_the_sites_attention_is_the_proofs_account_by_account(shown, history_tables):
    """At every one of the four dates the site shows, for every account that paid then."""
    known = features.facts(history_tables)
    names = known.accounts.account_id.to_numpy()
    said: dict[date, dict[str, str]] = {day: {} for day in DATES}
    for account in shown.all():
        for snapshot, assessment in zip(account.snapshots, account.assessments, strict=True):
            said[snapshot.as_of_date][account.account_id] = assessment.level
    for day in DATES:
        who = np.sort(features.paying(known, day).index.to_numpy())
        attention = proof.attention(known, day, who)
        assert 0 < attention.sum() < len(who)
        mine = np.array([said[day][name] == "attention" for name in names[who]])
        assert int((mine != attention).sum()) == 0, day


def test_the_weekly_rules_are_the_engine_with_28_days_and_say_so(shown):
    assert rules.METHOD_VERSION == action_playbooks.WEEKLY_RULES_VERSION
    told = [shown.summary().body.decode(), shown.detail(shown.paying()[0]).body.decode()]
    for text in told:
        assert rules.METHOD_VERSION in text
        for wrong in ("over 30 days", "30-day", "last 30 days"):
            assert wrong not in text


def test_use_is_the_real_average_of_the_four_weeks(shown, history_tables):
    usage = history_tables["usage_weekly"]
    begins = pd.to_datetime(usage.week_start)
    last = usage[(begins > LAST - timedelta(days=28)) & (begins <= LAST)]
    means = last.groupby("account_id").sessions.mean()
    checked = 0
    for account in list(shown.paying())[:: len(shown.paying()) // 200]:
        weekly = json.loads(shown.detail(account).body)["latest"]["weekly"]
        if account in means.index:
            assert Decimal(weekly["sessions"]) == pytest.approx(
                Decimal(str(means[account])), abs=Decimal("0.0051")
            )
            checked += 1
        else:
            assert weekly["sessions"] is None
    assert checked > 100


def test_who_pays_monthly_has_no_renewal_date_and_is_told_so(shown, clean):
    kinds = clean.accounts.billing_interval
    for account in list(shown.paying())[:: len(shown.paying()) // 200]:
        subscription = json.loads(shown.detail(account).body)["subscription"]
        assert subscription["billing_interval"] == kinds[account]
        assert (subscription["renewal_date"] is None) is (kinds[account] == "monthly")


# --- which file it is -----------------------------------------------------------------------------


@pytest.fixture
def copy(history_file, tmp_path) -> Path:
    return Path(shutil.copy(history_file, tmp_path / "accounts.sqlite3"))


@pytest.mark.parametrize(
    "fact", ["format", "version", "generator_sha256", "builder_sha256", "seed"]
)
def test_a_file_made_another_way_is_refused(copy, fact):
    with sqlite3.connect(copy) as con:
        con.execute("UPDATE meta SET value = 'x' WHERE name = ?", (fact,))
    with pytest.raises(identity.SiteMismatch, match=fact):
        book.SiteBook(copy)


def test_one_changed_value_is_found(copy):
    with sqlite3.connect(copy) as con:
        number, body = con.execute("SELECT number, body FROM details LIMIT 1").fetchone()
        changed = zlib.decompress(body).replace(b"Synthetic", b"synthetic", 1)
        con.execute(
            "UPDATE details SET body = ? WHERE number = ?", (zlib.compress(changed), number)
        )
    with pytest.raises(identity.SiteMismatch, match="does not hold what was written"):
        book.SiteBook(copy)


def test_no_file_and_no_sqlite_file_are_refused(tmp_path):
    with pytest.raises(identity.SiteMismatch, match="make saas-site"):
        book.SiteBook(tmp_path / "accounts.sqlite3")
    (tmp_path / "accounts.sqlite3").write_text("not a database")
    with pytest.raises(identity.SiteMismatch):
        book.SiteBook(tmp_path / "accounts.sqlite3")


def test_the_file_holds_nothing_the_generator_hides(history_file):
    con = identity.connect(history_file)
    tables = {name for (name,) in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    columns = {
        column[1] for table in tables for column in con.execute(f"PRAGMA table_info({table})")
    }
    text = zlib.decompress(con.execute("SELECT body FROM details LIMIT 1").fetchone()[0]).decode()
    con.close()
    for hidden in ("truth", "hidden", "fit", "health", "champion", "hazard", "true_reason"):
        assert not any(hidden in name for name in tables | columns)
        assert f'"{hidden}' not in text


def test_the_server_can_only_read_it(shown):
    with pytest.raises(sqlite3.OperationalError, match="readonly"):
        shown._rows("DELETE FROM accounts")


def test_nothing_is_built_where_other_accounts_are_shown(tmp_path):
    target = tmp_path / "site_data" / "accounts.sqlite3"
    done = subprocess.run(
        [sys.executable, "-m", "churnsense.saas_site.build", "--if-shown", str(target)],
        cwd=REPO,
        env={"PYTHONPATH": str(REPO / "src"), "CHURNSENSE_CONFIG": "configs/deploy.yaml"},
        capture_output=True,
        text=True,
        check=True,
    )
    assert "nothing to build" in done.stdout
    assert not target.parent.exists()
