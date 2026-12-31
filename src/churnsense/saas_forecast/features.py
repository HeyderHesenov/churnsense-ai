"""What was known about each account at the end of one day, and nothing later.

``Facts`` holds the clean tables as arrays. ``at(facts, day)`` gives one row for every account
the protocol makes a forecast for: paying on that day, and a customer for more than 60 days.
Each figure uses only what had happened by the end of ``day``:

* a row counts from its own date (a subscription from ``started_at``, an invoice from
  ``issued_at``, a ticket from ``opened_at``, a survey from ``sent_at``, a week of usage once
  it is over);
* a column that is filled in later counts from the date it was filled in: ``ended_at``,
  ``paid_at``, ``resolved_at`` and ``responded_at`` after ``day`` read as "not yet";
* ``end_reason``, ``cancellation_reason``, ``csat_score`` and ``invoices.status`` are the last
  state of a row and are not read at all. ``payment_attempts`` is read only for an invoice paid
  by ``day``, when it no longer changes.

The events of the randomised calls pilot (``pilot_assigned_*``) are never a feature: who was
assigned to what is the experiment's, not something the account did.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date
from typing import Final

import numpy as np
import pandas as pd

DAY: Final = np.timedelta64(1, "D")
#: A forecast is made for customers of more than this many days.
MIN_CUSTOMER_DAYS: Final = 60
USAGE: Final = ("active_users", "sessions", "key_actions", "api_calls", "features_used")
SEGMENTS: Final = ("SMB", "Mid-Market", "Enterprise")
INDUSTRIES: Final = (
    "Education",
    "Financial services",
    "Healthcare",
    "Logistics",
    "Manufacturing",
    "Media",
    "Retail",
    "Software",
)
CHANNELS: Final = ("inbound", "outbound", "paid_ads", "partner")

#: Every feature, by what it tells about the account. A reason (``reasons``) names a group.
GROUPS: Final[dict[str, tuple[str, ...]]] = {
    "usage_falling": (
        "active_users_4v12",
        "active_users_13v26",
        "sessions_4v12",
        "sessions_13v26",
        "key_actions_4v12",
        "key_actions_13v26",
        "features_used_4v12",
        "features_used_13v26",
        "vs_best",
        "vs_own_start",
    ),
    "usage_low": ("cover", "sessions_per_user", "actions_per_user", "features", "api"),
    "usage_missing": ("gaps",),
    "renewal": ("to_renewal", "annual"),
    "support": ("open_tickets", "tickets30", "tickets60", "tickets180", "slow60", "slow180"),
    "payment": ("overdue", "recovered_fail", "card"),
    "survey": ("nps_last", "nps_change", "nps_silent"),
    "price": ("price_increase_notice",),
    "contact_changed": ("primary_contact_changed",),
    "calls": ("success_call",),
    "contract": ("mrr", "seats", "contracted"),
    "customer_age": ("tenure",),
    "profile": (
        *(f"segment={x}" for x in SEGMENTS),
        *(f"industry={x}" for x in INDUSTRIES),
        *(f"channel={x}" for x in CHANNELS),
    ),
}
FEATURES: Final[tuple[str, ...]] = tuple(name for group in GROUPS.values() for name in group)


def _days(values: pd.Series) -> np.ndarray:
    return pd.to_datetime(values).to_numpy().astype("datetime64[D]")


@dataclass(frozen=True)
class Facts:
    """The clean tables, their accounts as positions in ``accounts``."""

    accounts: pd.DataFrame
    core: pd.DataFrame
    invoices: pd.DataFrame
    tickets: pd.DataFrame
    surveys: pd.DataFrame
    events: pd.DataFrame
    #: Usage by account, week and measure; not a number where no row says anything.
    usage: np.ndarray
    #: The Monday each week of ``usage`` begins on.
    weeks: np.ndarray


def facts(tables: Mapping[str, pd.DataFrame]) -> Facts:
    """The tables as the generator gives them, or as read back from their file."""
    accounts = tables["accounts"].reset_index(drop=True)
    accounts = accounts.assign(customer_since=_days(accounts.customer_since))
    place = pd.Series(np.arange(len(accounts)), index=accounts.account_id)

    def of(name: str, dates: tuple[str, ...]) -> pd.DataFrame:
        table = tables[name]
        changed: dict[str, object] = {c: _days(table[c]) for c in dates}
        return table.assign(i=place.loc[table.account_id].to_numpy(), **changed)

    subscriptions = of("subscriptions", ("started_at", "ended_at"))
    # A trial is not a paid subscription, and an add-on's end is not the customer's.
    core = subscriptions[
        (subscriptions["product"] == "core") & (subscriptions.plan != "Trial")
    ].sort_values(["i", "started_at"], kind="stable")
    core = core.assign(
        mrr=pd.to_numeric(core.mrr).astype(float), seats=core.seats.astype(float)
    ).reset_index(drop=True)
    tickets = tables["support_tickets"]
    tickets = tickets.assign(
        i=place.loc[tickets.account_id].to_numpy(),
        opened_at=pd.to_datetime(tickets.opened_at),
        resolved_at=pd.to_datetime(tickets.resolved_at),
    )
    used = of("usage_weekly", ("week_start",))
    first = used.week_start.to_numpy().astype("datetime64[D]").min()
    week = ((used.week_start.to_numpy().astype("datetime64[D]") - first) // (7 * DAY)).astype(int)
    usage = np.full((len(accounts), week.max() + 1, len(USAGE)), np.nan)
    usage[used.i.to_numpy(), week] = used[list(USAGE)].to_numpy(float)
    return Facts(
        accounts=accounts,
        core=core,
        invoices=of("invoices", ("issued_at", "due_at", "paid_at")),
        tickets=tickets,
        surveys=of("nps_surveys", ("sent_at", "responded_at")),
        events=of("account_events", ("event_date",)),
        usage=usage,
        weeks=first + np.arange(week.max() + 1) * 7 * DAY,
    )


def _d(column: pd.Series) -> np.ndarray:
    return column.to_numpy().astype("datetime64[D]")


def _mean(values: np.ndarray) -> np.ndarray:
    """The mean of what is known in each row; not a number where nothing is."""
    known = ~np.isnan(values)
    many = known.sum(axis=1)
    total = np.where(known, values, 0.0).sum(axis=1)
    return np.divide(total, many, out=np.full(len(values), np.nan), where=many > 0)


def paying(known: Facts, day: date) -> pd.DataFrame:
    """The core subscription each paying account has at the end of ``day``, by its position."""
    t = np.datetime64(day, "D")
    core = known.core
    ended = _d(core.ended_at)
    on = core[(_d(core.started_at) <= t) & (np.isnat(ended) | (ended > t))]
    return on.drop_duplicates("i", keep="last").set_index("i")


def next_renewal(known: Facts, day: date, who: np.ndarray) -> np.ndarray:
    """The next yearly date of each account's present spell, after ``day``; none if monthly."""
    t = np.datetime64(day, "D")
    core = known.core
    begun = core[
        core.change_type.isin(["new", "reactivated"]).to_numpy() & (_d(core.started_at) <= t)
    ].drop_duplicates("i", keep="last")
    since = _d(known.accounts.customer_since).copy()
    since[begun.i.to_numpy()] = _d(begun.started_at)
    since = since[who]
    month = since.astype("datetime64[M]")
    # The 29th to the 31st become the 28th: every month has it.
    in_month = np.minimum((since - month).astype(int), 27)
    of_year = month.astype(int) % 12
    year = t.astype("datetime64[Y]").astype(int)

    def yearly(which: np.ndarray | int) -> np.ndarray:
        months = ((year + which) * 12 + of_year).astype("datetime64[M]")
        return months.astype("datetime64[D]") + in_month

    this = yearly(0)
    found = np.where(this > t, this, yearly(1))
    annual = (known.accounts.billing_interval == "annual").to_numpy()[who]
    return np.where(annual, found, np.datetime64("NaT", "D"))


def at(known: Facts, day: date) -> pd.DataFrame:
    """One row of ``FEATURES`` for each account a forecast is made for, by its position."""
    t = np.datetime64(day, "D")
    n = len(known.accounts)
    now = paying(known, day)
    since = _d(known.accounts.customer_since)
    # The day itself is over: what happened on it is known.
    who = now.index.to_numpy()
    who = np.sort(who[since[who] < t - MIN_CUSTOMER_DAYS * DAY])
    now, account = now.loc[who], known.accounts.iloc[who]
    since = since[who]
    out: dict[str, np.ndarray] = {}

    def counted(rows: pd.DataFrame, values: np.ndarray | None = None) -> np.ndarray:
        """How many of ``rows`` (or the sum of ``values``) each account has."""
        return np.bincount(rows.i.to_numpy(), weights=values, minlength=n)[who].astype(float)

    # The contract.
    seats = now.seats.to_numpy()
    out["mrr"], out["seats"] = np.log1p(now.mrr.to_numpy()), np.log1p(seats)
    out["tenure"] = (t - since) / DAY
    annual = (account.billing_interval == "annual").to_numpy()
    out["annual"] = annual.astype(float)
    out["card"] = (account.payment_method == "card").to_numpy().astype(float)
    # A monthly account can leave at its next bill.
    out["to_renewal"] = np.where(annual, (next_renewal(known, day, who) - t) / DAY, 30.0)
    started = _d(known.core.started_at)
    lately = known.core[(started <= t) & (started > t - 365 * DAY)]
    out["contracted"] = counted(lately[lately.change_type == "contraction"])
    for prefix, column, values in (
        ("segment", "segment", SEGMENTS),
        ("industry", "industry", INDUSTRIES),
        ("channel", "acquisition_channel", CHANNELS),
    ):
        for value in values:
            out[f"{prefix}={value}"] = (account[column] == value).to_numpy().astype(float)

    # Usage, in weeks that are over; ``back(m, i, j)``: the mean of the weeks i to j ago.
    over = int(((known.weeks + 6 * DAY) <= t).sum())
    usage = known.usage[who, :over]

    def back(measure: str, i: int, j: int) -> np.ndarray:
        return _mean(usage[:, max(0, over - j) : max(0, over - i), USAGE.index(measure)])

    users = back("active_users", 0, 4)
    some = np.maximum(users, 0.5)
    out["cover"] = users / seats
    out["sessions_per_user"] = back("sessions", 0, 4) / some
    out["actions_per_user"] = back("key_actions", 0, 4) / some
    out["features"] = back("features_used", 0, 4)
    out["api"] = np.log1p(back("api_calls", 0, 4))
    for measure in ("active_users", "sessions", "key_actions", "features_used"):
        out[f"{measure}_4v12"] = back(measure, 0, 4) / (back(measure, 4, 13) + 0.5)
        out[f"{measure}_13v26"] = back(measure, 0, 13) / (back(measure, 13, 26) + 0.5)
    year = usage[:, max(0, over - 52) :, 0]
    seen = ~np.isnan(year).all(axis=1)
    best = np.full(len(who), np.nan)
    best[seen] = np.nanquantile(year[seen], 0.9, axis=1)
    out["vs_best"] = users / (best + 0.5)
    # The account's own first seven months; the first half year on record if they are older.
    young = known.weeks[:over][None, :] < (since + 210 * DAY)[:, None]
    begin = _mean(np.where(young, usage[:, :, 0], np.nan))
    begin = np.where(np.isnan(begin), _mean(usage[:, :26, 0]), begin)
    out["vs_own_start"] = users / (begin + 0.5)
    out["gaps"] = np.isnan(usage[:, max(0, over - 13) :, 0]).sum(axis=1).astype(float)

    # Payments.
    bills = known.invoices[_d(known.invoices.issued_at) <= t]
    paid = _d(bills.paid_at)
    unpaid = np.isnat(paid) | (paid > t)
    out["overdue"] = np.minimum(counted(bills[unpaid & (_d(bills.due_at) < t)]), 1)
    tried = (~unpaid) & (bills.payment_attempts.to_numpy() > 1)
    out["recovered_fail"] = counted(bills[tried & (_d(bills.issued_at) > t - 365 * DAY)])

    # Support: a ticket still open at the end of the day has waited until then.
    end = (t + DAY).astype("datetime64[ns]")
    asked = known.tickets[known.tickets.opened_at.to_numpy() < end]
    opened, closed = asked.opened_at.to_numpy(), asked.resolved_at.to_numpy()
    waiting = np.isnat(closed) | (closed >= end)
    waited = (np.where(waiting, end, closed) - opened) / np.timedelta64(1, "h")
    out["open_tickets"] = counted(asked[waiting])
    for days in (30, 60, 180):
        recent = opened >= end - days * DAY
        out[f"tickets{days}"] = counted(asked[recent])
        if days > 30:
            out[f"slow{days}"] = counted(asked[recent], (waited[recent] > 72).astype(float))

    # Surveys: the last answer, how it moved, and how often none came.
    sent = known.surveys[_d(known.surveys.sent_at) <= t].sort_values(
        ["i", "sent_at"], kind="stable"
    )
    replied = _d(sent.responded_at)
    answers = sent[~np.isnat(replied) & (replied <= t)]
    score = answers.nps_score.astype(float).groupby(answers.i)
    last = score.last().reindex(who).to_numpy(dtype=float)
    out["nps_last"] = last
    out["nps_change"] = last - score.first().reindex(who).to_numpy(dtype=float)
    asked_for = counted(sent)
    out["nps_silent"] = np.divide(
        asked_for - counted(answers), asked_for, out=np.full(len(who), np.nan), where=asked_for > 0
    )

    # Events.
    dated = _d(known.events.event_date)
    for kind, days in (
        ("primary_contact_changed", 180),
        ("success_call", 90),
        ("price_increase_notice", 120),
    ):
        mine = (known.events.event_type == kind).to_numpy()
        rows = known.events[mine & (dated <= t) & (dated > t - days * DAY)]
        out[kind] = np.minimum(counted(rows), 3)
    return pd.DataFrame({name: out[name] for name in FEATURES}, index=pd.Index(who, name="i"))


def leaves_within(known: Facts, day: date, who: np.ndarray, horizon: int) -> np.ndarray:
    """The target: whether the core subscription ends as canceled in the ``horizon`` days after."""
    t = np.datetime64(day, "D")
    ended = _d(known.core.ended_at)
    left = known.core[
        (known.core.end_reason == "canceled").to_numpy()
        & (ended > t)
        & (ended <= t + horizon * DAY)
    ]
    return np.isin(who, left.i.to_numpy())
