"""The answer for the seven files, as the OpenAPI schema states it.

The one-file check's own parts are used as they are (``churnsense.workspace.schemas``). Money is
``Decimal`` and leaves as text. Every list is bounded and says how much it left out. No part of a
file is repeated but the first accepted rows and the names of its columns.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import Field

from churnsense.workspace.data_files.contracts import FileName
from churnsense.workspace.schemas import (
    ColumnRef,
    ColumnsReport,
    MappingReport,
    RowIssue,
    _Model,
)

CheckId = Literal[
    "date_format",
    "negative_amount",
    "duplicate_row",
    "orphan_account",
    "resolved_before_opened",
    "impossible_value",
    "currency_mismatch",
    "country_spelling",
    "negative_count",
    "missing_segment",
    "score_out_of_range",
    "ended_before_started",
]
Handling = Literal["choice", "removed", "set_aside", "time_ignored", "translated", "kept_unknown"]
DateOrder = Literal["day_first", "month_first"]
NegativeAmounts = Literal["refund", "set_aside"]
ChoiceName = Literal["date_order", "negative_amounts"]
#: Shares are percentages with one decimal; only a whole one is 100 and only none is 0.
Percent = Decimal

WAITS = (
    "The choices not made yet that change this figure. Until they are made, the rows that wait "
    "for them are left out of it."
)


class Tally(_Model):
    field: str | None
    code: str
    rows: int


class ContractField(_Model):
    """A field a column of this file can be read into."""

    name: str
    required: bool


class AcceptedRow(_Model):
    row: int = Field(ge=1)
    values: list[str | None] = Field(description="In the order of fields.")


class CurrencyTotal(_Model):
    currency: str
    count: int = Field(description="Of subscriptions, the paying accounts; of invoices, invoices.")
    amount: Decimal


class FileReport(_Model):
    """One file: what the one-file check says of its own, for the file's own contract."""

    file: FileName
    status: Literal["valid", "partially_valid", "invalid", "mapping_required", "unreadable"]
    unreadable: str | None = Field(
        description="Why the file, or the mapping sent for it, could not be read at all."
    )
    unreadable_details: list[str]
    contract: list[ContractField] = Field(description="Every field of this file, in order.")
    statuses: list[str] = Field(description="The values of its status field, if it has one.")
    mapping: MappingReport | None
    columns: ColumnsReport | None
    column_count: int
    rows: int = Field(description="Non-blank data rows read.")
    accepted: int
    set_aside: int
    waiting: int = Field(description="Rows that wait for a choice; neither accepted nor refused.")
    repeated: int = Field(description="Rows equal to an earlier one in every column read.")
    blank_rows: int
    fields: list[str]
    preview: list[AcceptedRow] = Field(description="The first accepted rows, in file order.")
    rejected_by_field: list[Tally]
    problems: list[RowIssue]
    problems_omitted: int
    warnings: list[RowIssue]
    warnings_omitted: int
    totals: list[CurrencyTotal] = Field(
        description="subscriptions: what paying accounts pay a month on the data's last day. "
        "invoices: the accepted amounts, refunds taken off. Currencies are never added."
    )
    totals_waits_for: list[ChoiceName] = Field(description=WAITS)
    notes: list[str]


class Link(_Model):
    """How the rows of a file find their account in accounts.csv."""

    file: FileName
    rows: int = Field(description="Rows, exact repeats left out.")
    known: int
    percent: Percent
    state: Literal["whole", "partly", "not_linked"] = Field(
        description="not_linked: fewer than half of the rows name an account of accounts.csv."
    )
    column: ColumnRef | None = Field(description="The column the account was read from.")
    better_column: ColumnRef | None = Field(
        description="Where a file does not link: the column of it that does hold the IDs of "
        "accounts.csv, if there is one."
    )
    accounts_column: ColumnRef | None = Field(
        description="Where a file does not link: the column of accounts.csv that holds the IDs "
        "this file has, if there is one."
    )


class FileCount(_Model):
    file: FileName
    found: int


class Check(_Model):
    id: CheckId
    handling: Handling
    state: Literal["checked", "not_checked"]
    found: int | None = Field(description="null where it was not checked: that is not zero.")
    by_file: list[FileCount]
    missing: list[str] = Field(
        description="Why it was not checked: the files, or the file.column, it needs."
    )
    waits_for: list[ChoiceName] = Field(description=WAITS)


class DateEvidence(_Model):
    """What the dates in another form say about their own order."""

    dates: int
    day_first_only: int
    month_first_only: int
    either: int = Field(description="Two different days, depending on the order.")
    same: int = Field(description="One day either way.")
    neither: int = Field(description="No date in either order: refused, whatever is chosen.")


class Choices(_Model):
    date_order: DateOrder | None
    negative_amounts: NegativeAmounts | None
    waiting: list[ChoiceName] = Field(description="The choices this data needs and has not.")
    date_evidence: DateEvidence | None
    negative_amount_count: int | None


class Support(_Model):
    analysis: Literal["cohorts", "reasons", "calls"]
    verdict: Literal["ready", "with_care", "pilot_only", "not_enough", "waiting"]
    needs: list[FileName]
    missing: list[FileName] = Field(description="Needed files that are not here or not read.")
    waits_for: list[ChoiceName] = Field(description=WAITS)
    weeks: int | None = None
    unusable_percent: Percent | None = None
    cancellations: int | None = None
    without_reason: int | None = None
    without_reason_percent: Percent | None = None
    pilot_calls: int | None = None
    pilot_no_calls: int | None = None


class CoverageWeek(_Model):
    week: date
    paying: int
    with_usage: int
    percent: Percent | None = Field(description="null where too few customers paid.")
    gap: bool = Field(description="Tracking gap: use in this week is unknown, not zero.")


class Coverage(_Model):
    weeks: list[CoverageWeek]
    weeks_omitted: int
    waits_for: list[ChoiceName] = Field(description=WAITS)


class Missing(_Model):
    """Gaps that no cleaning can fill. null: the file or the column is not here."""

    paying_never_used: int | None
    paying: int
    paying_waits_for: list[ChoiceName] = Field(description=WAITS)
    surveys: int | None
    surveys_unanswered: int | None
    surveys_unanswered_percent: Percent | None
    cancellations: int | None
    cancellations_without_reason: int | None
    cancellations_without_reason_percent: Percent | None


class StrayDates(_Model):
    """Dates of one column too far from the rest to be the history's."""

    file: FileName
    field: str
    before: int = Field(description="Rows whose date lies before the history.")
    after: int = Field(description="Rows whose date lies after it.")


def _none_found(value: object) -> bool:
    return value == []


class Result(_Model):
    rows: int
    linked_files: int
    first_day: date | None
    last_day: date | None
    stray_dates: list[StrayDates] = Field(
        default=[],
        exclude_if=_none_found,
        description="Dates far from all the others, by file and column. The first day, the last "
        "day, the weeks and every figure of the last day are worked out without them; the rows "
        "are used. Left out where there are none.",
    )
    weeks: int
    problems: int = Field(description="Found by all the checks together.")
    checks: list[Check]
    links: list[Link]
    supports: list[Support]
    coverage: Coverage | None
    missing: Missing


class FilesCheckResponse(_Model):
    """What the files hold together. Nothing is stored and nothing is committed."""

    committed: Literal[False] = False
    example: bool = Field(description="Whether these are the seven example files.")
    contract_version: Literal["data_files.v0"]
    files: list[FileReport]
    missing_files: list[FileName] = Field(description="Files that were not sent.")
    blocked_by: list[FileName] = Field(
        description="Required files that could not be read or mapped: there is no result."
    )
    choices: Choices
    result: Result | None
    definitions: dict[str, str]
    notes: list[str]
