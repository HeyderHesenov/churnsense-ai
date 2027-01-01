"""What the generated history answers beyond the accounts: cohorts, revenue, an account's year.

Money is ``Decimal`` and leaves as a JSON string, one currency at a time. Every share gives the
counts or amounts it is made of; the percentage is the exact ratio cut, never rounded, to one
decimal place. Each answer carries its own definitions.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from churnsense.workspace.risk import IndicatorCode
from churnsense.workspace.workbench_schemas import AccountState, DatasetInfo, Level


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


_FIRST_WEEK = (
    "Whether it is the first week of the generated history. The generator starts many accounts "
    "at once there, so a crowd from that week is how the demo data begins, not what customers did."
)


class Span(_Model):
    """Days from ``starts`` to ``ends``, both included."""

    starts: date
    ends: date


# --- retention by the quarter joined -------------------------------------------------------------


class RetentionCell(_Model):
    months: int = Field(description="Whole months since each customer's own first day.")
    stayed: int = Field(description="Customers who had not left by then, not even once.")
    percent: Decimal


class QuarterJoined(_Model):
    quarter: str = Field(description="For example 2025-Q1.")
    joined: Span
    customers: int
    cells: list[RetentionCell] = Field(
        description="One for every three months that have passed for the whole quarter. A time "
        "that has not come yet has no cell: it is not zero."
    )


class Trials(_Model):
    """Every trial of the data, also one that was already running when it starts."""

    started: int
    converted: int
    ended_unpaid: int
    running: int


class Returns(_Model):
    returns: int = Field(description="Times a customer who had left began to pay again.")
    customers: int = Field(description="Customers who did so at least once.")


class RetentionByQuarter(_Model):
    dataset: DatasetInfo
    data_starts: date
    quarters: list[QuarterJoined]
    trials: Trials
    returned: Returns
    definitions: dict[str, str]
    notes: list[str]


# --- customer lifetime ---------------------------------------------------------------------------


class LifetimePoint(_Model):
    week: int = Field(description="Whole weeks since the customer's first day.")
    observed: int = Field(description="Customers followed at that age, inside the data.")
    percent: Decimal = Field(description="Share still customers.")
    low: Decimal = Field(description="Lower end of the 95% range.")
    high: Decimal = Field(description="Upper end of the 95% range.")


class LifetimeReading(_Model):
    months: int
    observed: int
    percent: Decimal
    low: Decimal
    high: Decimal


class LifetimeGroup(_Model):
    group: str
    customers: int
    left: int
    readings: list[LifetimeReading] = Field(description="Shortly after each annual renewal.")
    weeks: list[LifetimePoint]


class LifetimeSplit(_Model):
    by: Literal["billing_interval", "segment"]
    groups: list[LifetimeGroup]


class BeforeData(_Model):
    """Customers who had joined before the data starts: followed only from the age they had."""

    customers: int
    largest_week: Span = Field(description="The week in which most of them joined.")
    largest_week_customers: int
    largest_week_is_first: bool = Field(description=_FIRST_WEEK)


class CustomerLifetime(_Model):
    dataset: DatasetInfo
    data_starts: date
    customers: int
    before_data: BeforeData
    splits: list[LifetimeSplit]
    definitions: dict[str, str]
    notes: list[str]


# --- the movement of recurring revenue -----------------------------------------------------------


class Parts(_Model):
    """What came in is above zero, what left below it; start + the six parts = end, to the cent."""

    new: Decimal
    returned: Decimal
    expansion: Decimal
    price_rise: Decimal
    contraction: Decimal
    departures: Decimal


class JoinedWeek(_Model):
    """The week whose joiners make up most of a month's departures."""

    joined: Span
    accounts: int = Field(description="How many of those who joined then left in the month.")
    mrr: Decimal = Field(description="What they paid, below zero like the departures.")
    percent: Decimal = Field(description="Their share of the month's departures.")
    is_first: bool = Field(description=_FIRST_WEEK)


class RevenueMonth(_Model):
    month: str = Field(description="For example 2025-11.")
    start_mrr: Decimal
    parts: Parts
    came_in: Decimal = Field(description="new + returned + expansion + price_rise.")
    left: Decimal = Field(description="contraction + departures, below zero.")
    end_mrr: Decimal
    more_left_than_came: bool
    largest_departure_week: JoinedWeek | None = Field(description="null if nobody left.")


class RevenueTotal(_Model):
    start_mrr: Decimal
    parts: Parts
    came_in: Decimal
    left: Decimal
    end_mrr: Decimal
    months: int
    months_more_left: list[str] = Field(description="Months in which more left than came in.")


class Share(_Model):
    percent: Decimal
    numerator: Decimal
    denominator: Decimal


class YearRetention(_Model):
    """The accounts that were customers a year before ``ends``, and what became of them."""

    starts: date
    ends: date
    accounts: int
    kept: int
    start_mrr: Decimal
    end_mrr: Decimal
    nrr: Share
    grr: Share
    customers_kept: Share


class CurrencyMovement(_Model):
    currency: str
    months: list[RevenueMonth]
    total: RevenueTotal
    year: YearRetention


class RevenueMovement(_Model):
    dataset: DatasetInfo
    currencies: list[CurrencyMovement] = Field(description="Never added to one another.")
    definitions: dict[str, str]
    notes: list[str]


# --- one account's 52 weeks ----------------------------------------------------------------------


#: What an account was in a week. Without it a week with no use could not be told from a week in
#: which there was no customer.
WeekState = Literal["customer", "trial", "ended", "none"]


class YearWeek(_Model):
    starts_on: date
    state: WeekState = Field(
        description="customer or trial: what the account was on the week's last day. ended: a "
        "customer or on a trial for a part of the week, and neither on its last day. none: "
        "neither on any day of it."
    )
    active_users: int | None = Field(
        description="null when no usage is known for the week. In a week of a customer or a trial "
        "that means the data did not arrive, not that nobody used the product."
    )
    sessions: int | None
    key_actions: int | None
    seats: int | None = Field(description="Seats paid for on the week's last day.")


class YearEvent(_Model):
    on: date
    kind: Literal["success_call", "price_increase_notice", "primary_contact_changed"]


class SlowTicket(_Model):
    opened_on: date
    resolved_on: date | None = Field(description="null while it is open.")
    hours: int = Field(description="Whole hours it took, or has waited until the data's day ends.")
    priority: str


class LateInvoice(_Model):
    issued_on: date
    due_on: date
    paid_on: date | None = Field(description="null while it is unpaid.")
    amount: Decimal
    currency: str
    days_late: int


class Season(_Model):
    """Whole weeks in which most accounts are used less than in the others."""

    kind: Literal["holidays", "august"]
    starts: date
    ends: date


class RulesSaid(_Model):
    as_of_date: date
    status: AccountState
    level: Level | None
    signals: list[IndicatorCode]


class AccountYear(_Model):
    dataset: DatasetInfo
    account_id: str
    account_name: str
    period: Span
    weeks: list[YearWeek] = Field(description="Every week of the period, the oldest first.")
    seasons: list[Season] = Field(
        description="A signal right after such weeks may come from the season."
    )
    events: list[YearEvent]
    slow_tickets: list[SlowTicket]
    late_invoices: list[LateInvoice]
    rules: list[RulesSaid] = Field(description="What the rules said every four weeks.")
    definitions: dict[str, str]
    notes: list[str]
