"""What each of the seven files holds, and the rules its figures are made by.

One contract a file, each a tuple of the one-file check's own ``Field``. A file needs very little:
the account its rows belong to, and the date or amount without which a row says nothing. Every
other column is read when it is there; without it the checks that need it are "not checked".

The thresholds below are the written rules behind "Ready", "With care" and the rest. They are
explained in ``docs/V2_DATA_HUB_PREVIEW.md``.
"""

from __future__ import annotations

from typing import Final, Literal, get_args

from churnsense.workspace.contract import ID_MAX_LENGTH, LABEL_MAX_LENGTH, NAME_MAX_LENGTH, Field

FileName = Literal[
    "accounts",
    "subscriptions",
    "usage_weekly",
    "invoices",
    "support_tickets",
    "account_events",
    "nps_surveys",
]
FILES: Final[tuple[FileName, ...]] = get_args(FileName)
REQUIRED_FILES: Final[tuple[FileName, ...]] = ("accounts", "subscriptions")

INVOICE_STATUSES: Final = ("paid", "open", "failed", "void", "refunded")
#: The product whose end is a customer's leaving; an add-on's end is not.
CORE: Final = "core"
CANCELED: Final = "canceled"
#: The events that say an account was drawn into a pilot, and into which half.
PILOT_EVENTS: Final = ("pilot_assigned_calls", "pilot_assigned_no_calls")


def _account(name: str = "account_id") -> Field:
    return Field(name, "id", True, "The account the row belongs to.", ID_MAX_LENGTH)


def _id(name: str, what: str) -> Field:
    return Field(name, "id", False, f"The {what}'s own identifier.", ID_MAX_LENGTH)


def _label(name: str, says: str) -> Field:
    return Field(name, "text", False, says, LABEL_MAX_LENGTH)


def _count(name: str, says: str) -> Field:
    return Field(name, "count", False, says)


CONTRACTS: Final[dict[FileName, tuple[Field, ...]]] = {
    "accounts": (
        Field("account_id", "id", True, "The account's stable identifier.", ID_MAX_LENGTH),
        Field("account_name", "text", False, "The customer company's name.", NAME_MAX_LENGTH),
        Field("signup_at", "date", False, "The day the account was opened."),
        Field("customer_since", "date", False, "The day it first paid."),
        _label("segment", "The account's segment, as the business names it."),
        _label("industry", "The customer company's industry."),
        _label("country", "The customer company's country."),
        Field("currency", "currency", False, "The currency the account pays in."),
        _label("acquisition_channel", "How the account was won."),
        _label("billing_interval", "How often the account is billed."),
        _label("payment_method", "How the account pays."),
    ),
    "subscriptions": (
        _id("subscription_id", "row"),
        _account(),
        _label("product", "What is paid for; 'core' is the product whose end is a leaving."),
        _label("plan", "The plan."),
        _count("seats", "Seats paid for."),
        Field("mrr", "decimal", True, "What the row pays a month, in its currency; 0 on a trial."),
        Field("currency", "currency", True, "The currency of mrr."),
        Field("started_at", "date", True, "The first day of the row."),
        Field(
            "ended_at",
            "date",
            True,
            "The day it ended, the first day it no longer held; empty while it holds.",
            blank_ok=True,
        ),
        _label("change_type", "Why the row began."),
        _label("end_reason", "Why it ended; 'canceled' when the customer left."),
        _label("cancellation_reason", "The reason the customer gave."),
    ),
    "usage_weekly": (
        _account(),
        Field("week_start", "date", True, "The first day of the week."),
        _count("active_users", "People of the account active in the week."),
        _count("sessions", "Sessions in the week."),
        _count("key_actions", "Key actions in the week."),
        _count("api_calls", "API calls in the week."),
        _count("features_used", "Features used in the week."),
    ),
    "invoices": (
        _id("invoice_id", "invoice"),
        _account(),
        Field("issued_at", "date", True, "The day it was issued."),
        Field("due_at", "date", False, "The day it is due."),
        Field("paid_at", "date", False, "The day it was paid; empty while it is not."),
        Field("currency", "currency", False, "The currency of the amount."),
        Field("amount", "decimal", True, "The amount; a negative one waits for your choice."),
        Field("status", "status", False, "The invoice's status.", choices=INVOICE_STATUSES),
        _count("payment_attempts", "How many times payment was tried."),
    ),
    "support_tickets": (
        _id("ticket_id", "ticket"),
        _account(),
        Field("opened_at", "time", True, "When it was opened."),
        Field("first_response_at", "time", False, "When it was first answered."),
        Field("resolved_at", "time", False, "When it was resolved; empty while it is open."),
        _label("category", "What it was about."),
        _label("priority", "Its priority."),
        _count("csat_score", "The customer's score of the help."),
    ),
    "account_events": (
        _id("event_id", "event"),
        _account(),
        Field("event_date", "date", True, "The day it happened."),
        _label("event_type", "What happened."),
    ),
    "nps_surveys": (
        _id("survey_id", "survey"),
        _account(),
        Field("sent_at", "date", True, "The day it was sent."),
        Field("responded_at", "date", False, "The day it was answered; empty if it was not."),
        Field("nps_score", "score", False, "The answer, 0 to 10; empty if there was none."),
    ),
}
#: How long ago a customer of today may have begun.
YEARS_OF_CUSTOMERS: Final = 30
#: What names one row of a file. Two different rows with one name are both refused: which of them
#: is right cannot be known here.
KEYS: Final[dict[FileName, tuple[str, ...]]] = {
    "accounts": ("account_id",),
    "subscriptions": ("subscription_id",),
    "usage_weekly": ("account_id", "week_start"),
    "invoices": ("invoice_id",),
    "support_tickets": ("ticket_id",),
    "account_events": ("event_id",),
    "nps_surveys": ("survey_id",),
}
#: The dates that say something had happened by then: the latest of them, in the form
#: YYYY-MM-DD, is the data's last day. An end and a due date may lie ahead.
HAPPENED: Final[dict[FileName, tuple[str, ...]]] = {
    "accounts": (),
    "subscriptions": ("started_at",),
    "usage_weekly": ("week_start",),
    "invoices": ("issued_at", "paid_at"),
    "support_tickets": ("opened_at",),
    "account_events": ("event_date",),
    "nps_surveys": ("sent_at", "responded_at"),
}
#: Where the history begins: the first thing that happened. A subscription may have begun before
#: the history did, so of those it is the first end (``checks.Checker._ends``).
BEGINS: Final[dict[FileName, tuple[str, ...]]] = {
    "accounts": (),
    "subscriptions": (),
    "usage_weekly": ("week_start",),
    "invoices": ("issued_at",),
    "support_tickets": ("opened_at",),
    "account_events": ("event_date",),
    "nps_surveys": ("sent_at",),
}
#: Dates that move no figure of the history, and by how many years each may honestly lie before
#: it and after it: an old customer's start, the end of a long term. Further off is a wrong date.
MAY_LIE: Final[dict[tuple[FileName, str], tuple[int, int]]] = {
    ("accounts", "signup_at"): (YEARS_OF_CUSTOMERS, 1),
    ("accounts", "customer_since"): (YEARS_OF_CUSTOMERS, 1),
    ("subscriptions", "started_at"): (YEARS_OF_CUSTOMERS, 0),
    ("subscriptions", "ended_at"): (1, 10),
    ("invoices", "due_at"): (1, 10),
    ("support_tickets", "first_response_at"): (1, 1),
    ("support_tickets", "resolved_at"): (1, 1),
}

# --- the written rules ---------------------------------------------------------------------------

#: Cohorts: a year of history is four quarters to follow a group for; a quarter is the least.
COHORT_READY_WEEKS: Final = 52
COHORT_LEAST_WEEKS: Final = 13
#: And the share of subscription rows that may be unusable before it needs care, in percent.
COHORT_UNUSABLE_PERCENT: Final = 5
#: Reasons for leaving: fewer cancellations than this say nothing, nor do reasons most lack.
REASONS_LEAST: Final = 30
REASONS_MISSING_PERCENT: Final = 50
#: Effect of customer calls: accounts in each half of a pilot.
PILOT_LEAST: Final = 30
#: A file links when at least half of its rows name an account of accounts.csv.
LINKED_PERCENT: Final = 50
#: A tracking gap: a week whose coverage is below this share of the median week's, in percent.
GAP_PERCENT: Final = 80
#: Coverage is worked out for weeks with at least this many paying customers, and no further back
#: than ten years.
COVERAGE_LEAST: Final = 20
COVERAGE_WEEKS: Final = 520
