"""Everything the site shows of the generated history, worked out once into one read-only file.

    python -m churnsense.saas_site.build [FILE] [--history HISTORY] [--if-shown]

The clean tables are generated in memory (never ``truth/`` or ``raw/``), or read from a file of
``saas_history.store``; either way they are refused unless they hash to what is expected of the
site's seed and scale. Then every account's state, level, signals and place in the lists, its
four snapshots and its 52 weeks, the cohorts, the lifetime, the movement of revenue and the
forecast (``forecast``) are worked out, and the file appears only when it has been written and
read back whole.

The server only reads it (``book``). Nothing here is imported by the server.
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
import zlib
from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from pathlib import Path
from random import Random
from typing import Final
from uuid import UUID, uuid5

import numpy as np
import pandas as pd

from churnsense.config import load_config
from churnsense.saas_forecast.features import DAY, Facts, _d, _mean, facts, next_renewal, paying
from churnsense.saas_history import expected, generate, store
from churnsense.saas_site import cohorts, example, forecast, identity, rules
from churnsense.saas_site import schemas as year_out
from churnsense.workspace import action_playbooks as playbooks
from churnsense.workspace import risk, synthetic, synthetic_outcomes, workbench
from churnsense.workspace import workbench_schemas as out
from churnsense.workspace.action_schemas import Stamp
from churnsense.workspace.outcome_schemas import AccountOutcome, OutcomeProvenance
from churnsense.workspace.snapshot import Snapshot
from churnsense.workspace.workflow import PRINCIPAL

SNAPSHOTS: Final = 4
SLOW_HOURS: Final = 72
_EVENTS: Final = ("success_call", "price_increase_notice", "primary_contact_changed")
_TEXT = {"ensure_ascii": False, "separators": (",", ":")}


def account_name(number: int) -> str:
    """A made-up name by the generated accounts' own words, unique by its number."""
    rng = Random(f"churnsense.saas_site/{generate.VERSION}/{number}")
    word = rng.choice(rng.choice(synthetic._NAME_WORDS))
    return f"Synthetic {word} {rng.choice(synthetic._NAME_NOUNS)} #{number}"


def snapshot_dates(n: int = SNAPSHOTS) -> tuple[date, ...]:
    """The last ``n`` snapshot dates, oldest first, the last on the data's last day."""
    return tuple(
        cohorts.AS_OF - timedelta(days=rules.SNAPSHOT_DAYS * k) for k in range(n - 1, -1, -1)
    )


@dataclass(frozen=True, slots=True)
class Seen:
    """One account at one date: what the API shows, and the averages the engine is given."""

    snapshot: Snapshot
    week: rules.Week


def _whole(value: float) -> int | None:
    # The proof's own rounding (``saas_forecast.rules``): the two must give the same levels.
    return None if np.isnan(value) else round(value * 100)


def _on(rows: pd.DataFrame, day: np.datetime64) -> pd.DataFrame:
    ended = _d(rows.ended_at)
    return rows[(_d(rows.started_at) <= day) & (np.isnat(ended) | (ended > day))]


def _cents(values: pd.Series) -> np.ndarray:
    return values.astype(str).str.replace(".", "", regex=False).astype("int64").to_numpy()


class History:
    """The tables, asked for one date at a time."""

    def __init__(self, tables: Mapping[str, pd.DataFrame]) -> None:
        self.known: Facts = facts(tables)
        self.accounts = self.known.accounts
        self.numbers = self.accounts.account_id.str.split("-").str[1].astype(int).tolist()
        place = pd.Series(range(len(self.accounts)), index=self.accounts.account_id)
        held = tables["subscriptions"]
        held = held.assign(
            i=place.loc[held.account_id].to_numpy(),
            started_at=pd.to_datetime(held.started_at),
            ended_at=pd.to_datetime(held.ended_at),
            cents=_cents(held.mrr),
        )
        self.trials = held[held.plan == "Trial"]
        self.paid = held[held.plan != "Trial"]
        self.names = [account_name(n) for n in self.numbers]

    def past_due(self, day: date) -> set[int]:
        """Accounts with an invoice unpaid after its due date, at the end of ``day``."""
        t = np.datetime64(day, "D")
        bills = self.known.invoices
        paid = _d(bills.paid_at)
        late = (_d(bills.issued_at) <= t) & (np.isnat(paid) | (paid > t)) & (_d(bills.due_at) < t)
        return set(bills.i.to_numpy()[late].tolist())

    def at(self, day: date) -> dict[int, Seen]:
        """Every account that existed by the end of ``day``, by its position."""
        known, t = self.known, np.datetime64(day, "D")
        core = paying(known, day)
        everyone = np.arange(len(self.accounts))
        renewal = next_renewal(known, day, everyone)
        late = self.past_due(day)
        mrr = _on(self.paid, t).groupby("i").cents.sum().to_dict()
        seats = core.seats.astype(int).to_dict()
        on_trial = set(_on(self.trials, t).i.tolist())
        tried = set(self.trials[_d(self.trials.started_at) <= t].i.tolist())
        ended = known.core[_d(known.core.ended_at) <= t]
        ended = ended[ended.end_reason == "canceled"].sort_values("ended_at", kind="stable")
        left = ended.drop_duplicates("i", keep="last").set_index("i")
        left_at = {i: d.item() for i, d in zip(left.index, _d(left.ended_at), strict=True)}
        why = left.cancellation_reason.astype(object).where(left.cancellation_reason.notna(), None)
        over = int(((known.weeks + 6 * DAY) <= t).sum())
        week = known.usage[:, max(0, over - rules.USAGE_WEEKS) : over]
        means = np.column_stack([_mean(week[:, :, k]) for k in range(3)])
        active = known.usage[:, :over, 0] > 0
        last = np.where(active.any(axis=1), over - 1 - np.argmax(active[:, ::-1], axis=1), -1)
        since = _d(known.accounts.customer_since)
        found = {}
        for i, a in enumerate(self.accounts.itertuples(index=False)):
            if i in seats:
                status = "past_due" if i in late else "active"
            elif i in on_trial:
                status = "trialing"
            elif i in left_at:
                status = "canceled"
            elif i in tried:
                status = rules.TRIAL_ENDED
            else:
                continue
            pays = i in seats
            found[i] = Seen(
                Snapshot(
                    account_external_id=a.account_id,
                    as_of_date=day,
                    status=status,
                    mrr=cohorts.money(int(mrr[i])) if pays else Decimal(0),
                    currency=a.currency,
                    account_name=self.names[i],
                    customer_since=None if np.isnat(since[i]) or since[i] > t else since[i].item(),
                    renewal_date=renewal[i].item() if pays and not np.isnat(renewal[i]) else None,
                    canceled_at=left_at[i] if status == "canceled" else None,
                    cancellation_reason=why[i] if status == "canceled" else None,
                    segment=a.segment,
                    industry=a.industry,
                    seats_purchased=seats[i] if pays else 0 if status == "canceled" else None,
                    last_activity_at=(known.weeks[last[i]] + 6 * DAY).item()
                    if last[i] >= 0
                    else None,
                    usage_period_start=day - timedelta(days=7 * rules.USAGE_WEEKS - 1),
                    usage_period_end=day,
                ),
                rules.Week(*(_whole(x) for x in means[i])),
            )
        return found


def record(s: Seen) -> out.SnapshotRecord:
    shown = workbench.snapshot_record(s.snapshot)
    weekly = out.WeeklyUsage(
        active_users=rules.average(s.week.active_users),
        sessions=rules.average(s.week.sessions),
        key_actions=rules.average(s.week.key_actions),
    )
    return shown.model_copy(update={"weekly": weekly})


# --- the outcomes the data itself knows, and the scenario's choice --------------------------------

#: From the snapshot before the last to the last: the newest window that has ended.
WINDOW: Final = snapshot_dates()[-2:]
#: The scenario takes the first accounts that suit it, in the order of the IDs. These are more
#: than it needs: this many that were paying, and this many of each playbook.
CANDIDATES: Final = 100
_NAMESPACE: Final = UUID("0e0f0f43-0f0d-5a30-9c4e-6f7b1c55f0a1")


def _place(shown: list[tuple[Seen, risk.Assessment]], day: date) -> int | None:
    return next((n for n, (x, _) in enumerate(shown) if x.snapshot.as_of_date == day), None)


def _outcome(before: Snapshot, after: Snapshot) -> AccountOutcome | None:
    """What became of a customer in the window, from the account's own two snapshots. As for
    the 500 generated accounts, some records are missing and some do not know the end."""
    drawn = synthetic_outcomes.from_snapshot(
        before.account_external_id, *WINDOW, before.mrr, after.mrr, before.currency
    )
    if drawn.status == "missing":
        return None
    return AccountOutcome(
        account_id=before.account_external_id,
        window_start=WINDOW[0],
        window_end=WINDOW[1],
        observed_on=WINDOW[1],
        status=drawn.status,
        currency=before.currency,
        starting_mrr=before.mrr,
        ending_mrr=drawn.ending_mrr,
        outcome_id=uuid5(_NAMESPACE, f"{generate.VERSION}/outcome/{before.account_external_id}"),
        provenance=OutcomeProvenance(
            source_system="synthetic_demo",
            recorded=Stamp(
                by=PRINCIPAL.member_id, at=datetime.combine(WINDOW[1], time(9, 15), tzinfo=UTC)
            ),
        ),
    )


def _insert_outcome(con: sqlite3.Connection, o: AccountOutcome) -> None:
    con.execute(
        "INSERT INTO outcomes VALUES (?,?,?,?,?,?,?)",
        (
            str(o.outcome_id),
            o.account_id,
            o.window_start.isoformat(),
            o.window_end.isoformat(),
            o.provenance.source_system,
            o.provenance.recorded.at.isoformat(),
            o.model_dump_json(),
        ),
    )


# --- the file ------------------------------------------------------------------------------------

_TABLES: Final = """
CREATE TABLE meta (name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE accounts (
  number INTEGER PRIMARY KEY, search TEXT NOT NULL, status TEXT NOT NULL,
  level TEXT NOT NULL, level_rank INTEGER NOT NULL, call_group INTEGER NOT NULL,
  signals INTEGER NOT NULL, days_to_renewal INTEGER, currency TEXT NOT NULL,
  segment TEXT NOT NULL, mrr INTEGER NOT NULL);
CREATE TABLE rows (number INTEGER PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE details (number INTEGER PRIMARY KEY, body BLOB NOT NULL);
CREATE TABLE years (number INTEGER PRIMARY KEY, body BLOB NOT NULL);
CREATE TABLE outcomes (
  outcome_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, window_start TEXT NOT NULL,
  window_end TEXT NOT NULL, source_system TEXT NOT NULL, recorded_at TEXT NOT NULL,
  record TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE scenario_accounts (number INTEGER PRIMARY KEY);
CREATE TABLE answers (name TEXT PRIMARY KEY, body TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE example_answers (state TEXT PRIMARY KEY, body BLOB NOT NULL);
CREATE TABLE example_files (name TEXT PRIMARY KEY, body BLOB NOT NULL);
"""
#: One covering index for each order of the list: a page reads the index alone, then its rows.
_COLUMNS: Final = (
    "status, level, level_rank, call_group, signals, days_to_renewal, currency, segment, mrr"
)


def _packed(model: out._Model | year_out._Model, leave_out: set[str]) -> bytes:
    return zlib.compress(model.model_dump_json(exclude=leave_out).encode(), 9)


@dataclass(frozen=True, slots=True)
class _Year:
    """What the year of an account is made of, by position."""

    weeks: list[int]
    seats: list[dict[int, int]]
    #: On a trial on the week's last day; and a customer or on a trial on any day of it.
    on_trial: list[frozenset[int]]
    in_week: list[frozenset[int]]
    events: dict[int, list[year_out.YearEvent]]
    tickets: dict[int, list[year_out.SlowTicket]]
    invoices: dict[int, list[year_out.LateInvoice]]


def _by_account(pairs: Iterable[tuple[int, object]]) -> dict[int, list]:
    found: dict[int, list] = {}
    for i, value in pairs:
        found.setdefault(i, []).append(value)
    return found


def _year_facts(h: History) -> _Year:
    known, as_of = h.known, cohorts.AS_OF
    first = identity.year_starts(as_of)
    t0, t1 = np.datetime64(first, "D"), np.datetime64(as_of, "D")
    weeks = [w for w in range(len(known.weeks)) if t0 <= known.weeks[w] <= t1]
    if len(weeks) != identity.YEAR_WEEKS:
        raise ValueError(f"the last {identity.YEAR_WEEKS} weeks are {len(weeks)} in the data")
    seats = [
        paying(known, (known.weeks[w] + 6 * DAY).item()).seats.astype(int).to_dict() for w in weeks
    ]
    e = known.events
    dated = _d(e.event_date)
    e = e[e.event_type.isin(_EVENTS).to_numpy() & (dated >= t0) & (dated <= t1)]
    events = _by_account(
        (r.i, year_out.YearEvent(on=pd.Timestamp(r.event_date).date(), kind=r.event_type))
        for r in e.sort_values(["event_date", "event_id"], kind="stable").itertuples(index=False)
    )
    # Until the end of the last day, as the forecast's own "slow" tickets are counted.
    end = pd.Timestamp(as_of) + pd.Timedelta(days=1)
    asked = known.tickets
    asked = asked[(asked.opened_at >= pd.Timestamp(first)) & (asked.opened_at < end)]
    tickets = []
    for r in asked.sort_values(["opened_at", "ticket_id"], kind="stable").itertuples(index=False):
        still = pd.isna(r.resolved_at) or r.resolved_at >= end
        waited = (end if still else r.resolved_at) - r.opened_at
        if waited > pd.Timedelta(hours=SLOW_HOURS):
            tickets.append(
                (
                    r.i,
                    year_out.SlowTicket(
                        opened_on=r.opened_at.date(),
                        resolved_on=None if still else r.resolved_at.date(),
                        hours=int(waited // pd.Timedelta(hours=1)),
                        priority=r.priority,
                    ),
                )
            )
    on_trial, in_week = [], []
    for w in weeks:
        monday, sunday = known.weeks[w], known.weeks[w] + 6 * DAY
        on_trial.append(frozenset(_on(h.trials, sunday).i.tolist()))
        in_week.append(
            frozenset(
                i
                for rows in (known.core, h.trials)
                for i in rows[
                    (_d(rows.started_at) <= sunday)
                    & (np.isnat(_d(rows.ended_at)) | (_d(rows.ended_at) > monday))
                ].i.tolist()
            )
        )
    bills = known.invoices
    bills = bills[(_d(bills.due_at) >= t0) & (_d(bills.due_at) < t1)]
    invoices = []
    for r in bills.sort_values(["due_at", "invoice_id"], kind="stable").itertuples(index=False):
        due = pd.Timestamp(r.due_at).date()
        paid = None if pd.isna(r.paid_at) else pd.Timestamp(r.paid_at).date()
        if paid is not None and paid > as_of:
            paid = None
        late = ((paid or as_of) - due).days
        if late > 0:
            invoices.append(
                (
                    r.i,
                    year_out.LateInvoice(
                        issued_on=pd.Timestamp(r.issued_at).date(),
                        due_on=due,
                        paid_on=paid,
                        amount=Decimal(str(r.amount)),
                        currency=r.currency,
                        days_late=late,
                    ),
                )
            )
    return _Year(
        weeks, seats, on_trial, in_week, events, _by_account(tickets), _by_account(invoices)
    )


def _count(value: float) -> int | None:
    return None if np.isnan(value) else int(value)


def _account_year(
    h: History, facts_: _Year, i: int, dataset: out.DatasetInfo, said: list[year_out.RulesSaid]
) -> year_out.AccountYear:
    known = h.known

    def state(n: int) -> year_out.WeekState:
        if i in facts_.seats[n]:
            return "customer"
        if i in facts_.on_trial[n]:
            return "trial"
        return "ended" if i in facts_.in_week[n] else "none"

    return year_out.AccountYear(
        dataset=dataset,
        account_id=h.accounts.account_id.iat[i],
        account_name=h.names[i],
        period=year_out.Span(
            starts=identity.year_starts(cohorts.AS_OF),
            ends=cohorts.AS_OF,
        ),
        weeks=[
            year_out.YearWeek(
                starts_on=known.weeks[w].item(),
                state=state(n),
                active_users=_count(known.usage[i, w, 0]),
                sessions=_count(known.usage[i, w, 1]),
                key_actions=_count(known.usage[i, w, 2]),
                seats=facts_.seats[n].get(i),
            )
            for n, w in enumerate(facts_.weeks)
        ],
        seasons=identity.year_seasons(cohorts.AS_OF),
        events=facts_.events.get(i, []),
        slow_tickets=facts_.tickets.get(i, []),
        late_invoices=facts_.invoices.get(i, []),
        rules=said,
        definitions=identity.YEAR_DEFINITIONS,
        notes=[cohorts.NOTE_GENERATED],
    )


def _subscription(
    said: out.Subscription, billing: str, stay: cohorts.Stay | None
) -> out.Subscription:
    """With how it is billed, and only the days on which it was a customer."""
    update: dict[str, object] = {"billing_interval": billing}
    if stay is not None:
        update["tenure_days"] = stay.days
        if stay.returned_on is not None:
            update |= {"returned_on": stay.returned_on, "earlier_days_known": stay.whole}
    return said.model_copy(update=update)


def _said(a: risk.Assessment) -> year_out.RulesSaid:
    return year_out.RulesSaid(
        as_of_date=a.as_of_date,
        status=a.status,
        level=a.level,
        signals=[i.code for i in a.indicators],
    )


def _write(tables: Mapping[str, pd.DataFrame], path: Path, seed: int, scale: int) -> None:
    h = History(tables)
    dataset = identity.dataset_info(len(h.accounts), seed, scale)
    # The oldest date is only what the next one is compared with; it is not shown.
    dates = snapshot_dates(identity.YEAR_WEEKS // rules.USAGE_WEEKS + 1)
    seen = {day: h.at(day) for day in dates}
    year = _year_facts(h)
    who = cohorts.customers(tables)
    stays = {c.account: c.stay() for c in who}
    kept_out = {"dataset", "seasons", "definitions", "notes"}
    con = sqlite3.connect(path)
    try:
        con.executescript("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;" + _TABLES)
        entries = []
        paid_then, by_playbook = 0, Counter[str]()
        for i, number in enumerate(h.numbers):
            history: list[tuple[Seen, risk.Assessment]] = []
            for before, day in zip((None, *dates), dates, strict=False):
                now = seen[day].get(i)
                if now is None:
                    continue
                then = seen[before].get(i) if before else None
                earlier = [(then.snapshot, then.week)] if then else []
                history.append((now, rules.assess(now.snapshot, now.week, earlier)))
            history = [x for x in history if x[0].snapshot.as_of_date > dates[0]]
            shown = [x for x in history if x[0].snapshot.as_of_date in dates[-SNAPSHOTS:]]
            latest, current = shown[-1]
            billing = h.accounts.billing_interval.iat[i]
            entry = workbench.Entry(latest.snapshot, current)
            entries.append(entry)
            row = workbench.account_row(entry).model_copy(update={"billing_interval": billing})
            detail = workbench.account_detail_of(
                [(x.snapshot, a) for x, a in shown], dataset, notes=[]
            )
            detail = detail.model_copy(
                update={
                    "latest": record(latest),
                    "history": [
                        entry_.model_copy(update={"snapshot": record(x)})
                        for entry_, (x, _) in zip(detail.history, shown, strict=True)
                    ],
                    "subscription": _subscription(
                        detail.subscription, billing, stays.get(latest.snapshot.account_external_id)
                    ),
                }
            )
            s = latest.snapshot
            con.execute(
                "INSERT INTO accounts VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (
                    number,
                    f"{s.account_external_id}\n{s.account_name}".casefold(),
                    s.status,
                    current.level or "not_assessed",
                    workbench.LEVEL_RANK[current.level],
                    workbench.call_group(current) or 0,
                    len(current.indicators),
                    entry.days_to_renewal,
                    s.currency,
                    (s.segment or "").casefold(),
                    int(s.mrr.scaleb(2)),
                ),
            )
            con.execute(
                "INSERT INTO rows VALUES (?,?)",
                (number, row.model_dump_json(exclude={"call_group"})),
            )
            con.execute(
                "INSERT INTO details VALUES (?,?)", (number, _packed(detail, {"dataset", "notes"}))
            )
            con.execute(
                "INSERT INTO years VALUES (?,?)",
                (
                    number,
                    _packed(
                        _account_year(h, year, i, dataset, [_said(a) for _, a in history]), kept_out
                    ),
                ),
            )
            if (then := _place(shown, WINDOW[0])) is not None:
                known = shown[then][0].snapshot
                if known.mrr > 0:
                    paid_then += 1
                    if (outcome := _outcome(known, shown[-1][0].snapshot)) is not None:
                        _insert_outcome(con, outcome)
                before = playbooks.applicable(shown[then][1])
                now_ = playbooks.applicable(current)
                kind = before[0].playbook.playbook_id if before else None
                if now_ and kind == now_[0].playbook.playbook_id:
                    by_playbook[kind] += 1
                    chosen = by_playbook[kind] <= CANDIDATES
                else:
                    chosen = False
                if chosen or (known.mrr > 0 and paid_then <= CANDIDATES):
                    con.execute("INSERT INTO scenario_accounts VALUES (?)", (number,))
        summary = workbench.portfolio_summary(
            workbench.Book(dataset=dataset, entries=tuple(entries), told=identity.TOLD)
        )
        nearest = summary.renewals[0]
        since = {c.account: c.since for c in who}
        soon = [
            since[e.latest.account_external_id]
            for e in entries
            if e.days_to_renewal is not None and e.days_to_renewal <= nearest.to_days
        ]
        first = cohorts.span_of(cohorts.FIRST_WEEK)
        summary = summary.model_copy(
            update={
                "first_week_renewals": out.FirstWeekRenewals(
                    joined_from=first.starts,
                    joined_to=first.ends,
                    to_days=nearest.to_days,
                    accounts=sum(first.starts <= day <= first.ends for day in soon),
                    of=nearest.accounts,
                )
            }
        )
        answers = {
            "summary": summary,
            "retention": cohorts.retention(tables, who, dataset),
            "lifetime": cohorts.lifetime(who, dataset),
            "revenue": cohorts.revenue(who, dataset),
        }
        con.executemany(
            "INSERT INTO answers VALUES (?,?)",
            [(name, model.model_dump_json()) for name, model in answers.items()],
        )
        ready, part = example.build(tables, seed, scale)
        con.executemany(
            "INSERT INTO example_answers VALUES (?,?)",
            [(state, zlib.compress(body.encode(), 9)) for state, body in ready.items()],
        )
        con.executemany(
            "INSERT INTO example_files VALUES (?,?)",
            [(name, zlib.compress(body, 9)) for name, body in part.items()],
        )
        con.execute("CREATE INDEX of_account ON outcomes (account_id, window_start, window_end)")
        for name, order in identity.ORDERS.items():
            con.execute(f"CREATE INDEX by_{name} ON accounts ({order}, number, {_COLUMNS})")

        def levels_on(day: date) -> dict[int, str]:
            now, then = h.at(day), h.at(day - timedelta(days=rules.SNAPSHOT_DAYS))
            found = {}
            for i, s in now.items():
                earlier = [(then[i].snapshot, then[i].week)] if i in then else []
                found[i] = rules.assess(s.snapshot, s.week, earlier).level or "not_assessed"
            return found

        said = forecast.write(con, h.known, h.numbers, h.names, entries, dataset, levels_on)
        for name, order in identity.FORECAST_ORDERS.items():
            con.execute(f"CREATE INDEX forecast_{name} ON forecasts ({order}, number)")
        facts_ = {
            **identity.made_by(seed, scale),
            **said,
            "accounts": str(len(h.numbers)),
            "contents_sha256": identity.contents_sha256(con),
        }
        con.executemany("INSERT INTO meta VALUES (?,?)", facts_.items())
        con.commit()
        con.execute("VACUUM")
    finally:
        con.close()


def build(path: Path, history: Path | None = None) -> None:
    """Make the file for the site's seed and scale; it appears only when it is right."""
    seed, scale = expected.SITE
    if history is None:
        tables = generate.generate(seed, scale)
        store._refuse_other_tables(tables, seed, scale, "the generated data")
    else:
        con = store.connect(history, seed, scale)
        try:
            tables = store.read_tables(con)
        finally:
            con.close()
        store._refuse_other_tables(tables, seed, scale, history.name)
    path.parent.mkdir(parents=True, exist_ok=True)
    unfinished = path.with_name(path.name + ".unfinished")
    unfinished.unlink(missing_ok=True)
    try:
        _write(tables, unfinished, seed, scale)
        identity.check(unfinished)
        unfinished.replace(path)
    finally:
        unfinished.unlink(missing_ok=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build the site's one file of the SaaS history.")
    parser.add_argument("file", type=Path, nargs="?", default=identity.SITE_FILE)
    parser.add_argument("--history", type=Path, help="a file of churnsense.saas_history.store")
    parser.add_argument(
        "--if-shown",
        action="store_true",
        help="build it only where the configuration shows these accounts (deployment.v2_accounts)",
    )
    args = parser.parse_args(argv)
    if args.if_shown and load_config().deployment.v2_accounts != "saas_history":
        print("The configuration shows other accounts: nothing to build.")
        return 0
    try:
        build(args.file, args.history)
    except (
        store.StoreMismatch,
        identity.SiteMismatch,
        example.ExampleMismatch,
        forecast.ForecastMismatch,
    ) as error:
        print(f"refused: {error}", file=sys.stderr)
        return 1
    print(f"{args.file.name}: {args.file.stat().st_size:,} bytes, {identity.check(args.file)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
