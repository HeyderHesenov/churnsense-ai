"""The seven files judged together: the 12 checks, the links, and what the data can carry.

The example's ready answers and a visitor's request both come from ``Checker``, so they cannot
grow apart. A ``Checker`` holds files that were read (``columns``) and answers for any choices;
what a choice does not touch is worked out once.

**Two choices are a person's.** A date written 03/04/2026 is two days, and a negative invoice is a
refund or a mistake. Until they are made the rows that wait for them are in no figure, and every
figure they would change says so (``waits_for``).

**What is counted over what.** Exact repeats are removed first, and no other check counts them.
Figures of the business (customers, MRR, coverage) are over accepted rows. Gaps (no reason given,
no answer to a survey) are over every row, since an unreadable date does not change them.

Problems are found in the files alone. No value of a file is in a message.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from decimal import Decimal
from functools import cached_property
from statistics import median
from typing import Any, Final

from churnsense.exceptions import SchemaValidationError
from churnsense.workspace import schemas as one_file
from churnsense.workspace.data_files import contracts as c
from churnsense.workspace.data_files import period
from churnsense.workspace.data_files import schemas as out
from churnsense.workspace.data_files.columns import DataFile, OtherDate, Unread
from churnsense.workspace.data_files.contracts import FileName
from churnsense.workspace.data_files.countries import country
from churnsense.workspace.mapping import Column
from churnsense.workspace.preview import (
    MAX_ISSUES,
    MAX_TOTALS,
    NOTE_CURRENCY,
    NOTE_SUGGESTED,
    NOTE_TRIM,
    PREVIEW_ROWS,
    column_ref,
    mapping_report,
)
from churnsense.workspace.validate import DATE_RULE, MONEY

VERSION: Final = "data_files.v0"
DAY: Final = timedelta(days=1)
WEEK: Final = timedelta(days=7)
#: Near enough to say that a date is years away.
YEAR: Final = timedelta(days=365)

NOTE_KEPT_NOWHERE: Final = (
    "Checked, never saved: the files are read in memory and discarded once this response is sent. "
    "The other pages keep showing the demo data."
)
NOTE_EXAMPLE: Final = (
    "The seven example files are the demo data itself, with faults put in on purpose. This result "
    "was worked out once, when the site was built, by the same checks."
)
NOTE_REPEATS: Final = (
    "Exact repeats of a row are removed first; no other check counts them. Columns that hold "
    "personal identifiers are never read, so they are not compared."
)
NOTE_NO_CORE: Final = (
    "No product is called 'core', so the end of any subscription row with the end reason "
    "'canceled' counts as a customer leaving."
)
DEFINITIONS: Final[dict[str, str]] = {
    "last_day": "The latest date, among those written YYYY-MM-DD, on which something had "
    "happened: a start, a week of use (its seventh day), an invoice or its payment, a ticket, an "
    "event, a survey or its answer. A few dates far from all the others do not count.",
    "weeks": "From the first thing that happened to the last day. Of subscriptions, which may "
    "have begun before the history did, the first end counts. A few dates far from all the "
    "others do not count.",
    "paying": "Accounts with an accepted subscription row above 0 that holds on that day; an "
    "add-on counts too.",
    "coverage": "Of the accounts paying on the week's last day, the share with a usage row in "
    f"that week. A tracking gap is a week below {c.GAP_PERCENT}% of the median week's share.",
    "impossible_value": "More active users than the largest number of seats the account has in "
    "any row of subscriptions.csv.",
    "cohorts": f"Ready from {c.COHORT_READY_WEEKS} weeks of history with at most "
    f"{c.COHORT_UNUSABLE_PERCENT}% of subscription rows unusable; with care from "
    f"{c.COHORT_LEAST_WEEKS} weeks.",
    "reasons": f"With care from {c.REASONS_LEAST} cancellations of which at most "
    f"{c.REASONS_MISSING_PERCENT}% have no reason. Never more than that: a stated reason can be "
    "wrong.",
    "calls": "Calls go to accounts that staff choose, so only a pilot that drew accounts at "
    f"random can compare them: {c.PILOT_LEAST} accounts in each half, by the events "
    f"{' and '.join(c.PILOT_EVENTS)}.",
}

_NEEDS: Final[dict[str, tuple[FileName, ...]]] = {
    "cohorts": c.REQUIRED_FILES,
    "reasons": c.REQUIRED_FILES,
    "calls": (*c.REQUIRED_FILES, "account_events"),
}
_HANDLING: Final[dict[out.CheckId, out.Handling]] = {
    "date_format": "choice",
    "negative_amount": "choice",
    "duplicate_row": "removed",
    "orphan_account": "set_aside",
    "resolved_before_opened": "time_ignored",
    "impossible_value": "set_aside",
    "currency_mismatch": "set_aside",
    "country_spelling": "translated",
    "negative_count": "set_aside",
    "missing_segment": "kept_unknown",
    "score_out_of_range": "set_aside",
    "ended_before_started": "set_aside",
}
#: What a check reads, as file.column: without one of them it is not checked.
_READS: Final[dict[out.CheckId, tuple[tuple[FileName, str], ...]]] = {
    "negative_amount": (("invoices", "amount"),),
    "resolved_before_opened": (
        ("support_tickets", "opened_at"),
        ("support_tickets", "resolved_at"),
    ),
    "impossible_value": (("usage_weekly", "active_users"), ("subscriptions", "seats")),
    "currency_mismatch": (("invoices", "currency"), ("accounts", "currency")),
    "country_spelling": (("accounts", "country"),),
    "negative_count": (("usage_weekly", "sessions"),),
    "missing_segment": (("accounts", "segment"),),
    "score_out_of_range": (("nps_surveys", "nps_score"),),
    "ended_before_started": (("subscriptions", "started_at"), ("subscriptions", "ended_at")),
}


def percent(part: int, whole: int) -> Decimal | None:
    """A share with one decimal, rounded; 100 only for all of them, and 0 only for none."""
    if whole == 0:
        return None
    tenths = (2000 * part + whole) // (2 * whole)
    if part < whole:
        tenths = min(tenths, 999)
    if part > 0:
        tenths = max(tenths, 1)
    return Decimal(tenths).scaleb(-1)


@dataclass(slots=True)
class Group:
    """Rows of a file with one thing to say about them."""

    field: str | None
    code: str
    message: str
    rows: list[int]
    check: out.CheckId | None = None


@dataclass(slots=True)
class Judged:
    """One file with the choices applied: which rows are used, and why the others are not."""

    file: DataFile
    aside: bytearray
    waiting: bytearray
    problems: list[Group] = field(default_factory=list)
    warnings: list[Group] = field(default_factory=list)
    #: Columns that differ from what was read: dates in the chosen order, one country's name.
    changed: dict[str, list[Any]] = field(default_factory=dict)
    found: Counter[out.CheckId] = field(default_factory=Counter)

    def column(self, name: str) -> list[Any]:
        return self.changed[name] if name in self.changed else self.file.column(name)

    def refuse(self, group: Group) -> None:
        if group.rows:
            self.problems.append(group)
            for i in group.rows:
                self.aside[i] = 1
            self._count(group)

    def wait(self, group: Group) -> None:
        if group.rows:
            self.problems.append(group)
            for i in group.rows:
                self.waiting[i] = 1

    def tell(self, group: Group) -> None:
        if group.rows:
            self.warnings.append(group)
            self._count(group)

    def _count(self, group: Group) -> None:
        if group.check is not None:
            self.found[group.check] += len(group.rows)

    def accepted(self) -> list[int]:
        """The rows that are used, in file order."""
        gone = zip(self.file.repeated, self.aside, self.waiting, strict=True)
        return [i for i, (a, b, d) in enumerate(gone) if not (a or b or d)]


def _ref(column: Column | None) -> one_file.ColumnRef | None:
    return None if column is None else column_ref(column)


def _shown(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat(" ", "seconds" if value.second else "minutes")
    return value.isoformat() if isinstance(value, date) else str(value)


def _day(value: Any) -> date | None:
    """The day of a date or a time read as YYYY-MM-DD; None for anything else."""
    if isinstance(value, datetime):
        return value.date()
    return value if isinstance(value, date) else None


class Checker:
    """Files that were read, judged for any choices."""

    def __init__(self, files: Iterable[DataFile | Unread], *, example: bool = False) -> None:
        self._example = example
        self._sent = {f.name: f for f in files}
        absent = [name for name in c.REQUIRED_FILES if name not in self._sent]
        if absent:
            raise SchemaValidationError(
                "two files are required", [f"{name}.csv is missing" for name in absent]
            )
        #: The files with every column their contract asks for.
        self._files: dict[FileName, DataFile] = {
            name: f
            for name, f in self._sent.items()
            if isinstance(f, DataFile) and not f.mapping.missing_required
        }
        self._judged: dict[tuple[object, ...], Judged] = {}
        self._paid: dict[object, dict[str, list[tuple[date, date | None]]]] = {}
        self._covered: dict[object, out.Coverage | None] = {}

    # --- what no choice touches ------------------------------------------------------------------

    def _has(self, file: FileName, *fields: str) -> bool:
        return file in self._files and self._files[file].has(*fields)

    @cached_property
    def _known(self) -> frozenset[str]:
        """Every account ID of accounts.csv, whatever else is wrong with its row."""
        ids = self._files["accounts"].column("account_id") if "accounts" in self._files else []
        return frozenset(i for i in set(ids) if i is not None)

    @cached_property
    def _seats(self) -> dict[str, int]:
        largest: dict[str, int] = {}
        if self._has("subscriptions", "seats"):
            f = self._files["subscriptions"]
            for account, seats in zip(f.column("account_id"), f.column("seats"), strict=True):
                if account is not None and seats is not None and seats >= largest.get(account, 0):
                    largest[account] = seats
        return largest

    @cached_property
    def _currencies(self) -> dict[str, str]:
        """Each account's currency; an account whose rows name two has none."""
        named: dict[str, str | None] = {}
        if self._has("accounts", "currency"):
            f = self._files["accounts"]
            for account, currency in zip(f.column("account_id"), f.column("currency"), strict=True):
                if account is not None and currency is not None:
                    same = named.get(account, currency) == currency
                    named[account] = currency if same else None
        return {a: currency for a, currency in named.items() if currency is not None}

    @cached_property
    def _linked(self) -> frozenset[FileName]:
        return frozenset(link.file for link in self._links if link.state != "not_linked")

    @cached_property
    def _links(self) -> list[out.Link]:
        return [
            self._link(f)
            for name, f in self._sent.items()
            if name != "accounts" and isinstance(f, DataFile)
        ]

    def _link(self, f: DataFile) -> out.Link:
        rows = len(f.numbers) - sum(f.repeated)
        column = f.mapping.targets.get("account_id")
        known = 0
        if column is not None:
            accounts, gone = self._known, f.repeated
            known = sum(a in accounts and not gone[i] for i, a in enumerate(f.column("account_id")))
        state: Any = "whole" if rows and known == rows else "partly"
        better = mine = None
        if known * 100 < c.LINKED_PERCENT * rows or column is None:
            state = "not_linked"
            better = self._best(f, self._known, column)
            if better is None and column is not None:
                texts = f.texts[column.position]
                accounts_file = self._sent["accounts"]
                if isinstance(accounts_file, DataFile):
                    mine = self._holding(accounts_file, set(texts) - {""})
        return out.Link(
            file=f.name,
            rows=rows,
            known=known,
            percent=percent(known, rows) or Decimal(0),
            state=state,
            column=_ref(column),
            better_column=_ref(better),
            accounts_column=_ref(mine),
        )

    @staticmethod
    def _best(f: DataFile, accounts: frozenset[str], used: Column | None) -> Column | None:
        """The column most of whose cells are IDs of accounts.csv, if for one that is so."""
        columns = {a.column.position: a.column for a in f.mapping.applied}
        columns |= {column.position: column for column in f.mapping.ignored}
        best, most = None, 0
        for position, texts in f.texts.items():
            if used is not None and position == used.position:
                continue
            if not accounts.isdisjoint(texts):
                held = sum(map(accounts.__contains__, texts))
                if held > most:
                    best, most = columns[position], held
        return best if most * 100 >= c.LINKED_PERCENT * len(f.numbers) else None

    @staticmethod
    def _holding(f: DataFile, ids: set[str]) -> Column | None:
        """The column of accounts.csv, other than its account_id, with most of these IDs."""
        columns = {a.column.position: a.column for a in f.mapping.applied}
        columns |= {column.position: column for column in f.mapping.ignored}
        used = f.mapping.targets.get("account_id")
        for position, texts in f.texts.items():
            if used is not None and position == used.position:
                continue
            if ids and len(ids.intersection(texts)) * 100 >= c.LINKED_PERCENT * len(ids):
                return columns[position]
        return None

    @cached_property
    def _dates(self) -> dict[tuple[FileName, str], Counter[date]]:
        """How often each day is written YYYY-MM-DD in each column: what no choice can move."""
        found: dict[tuple[FileName, str], Counter[date]] = {}
        for name, f in self._files.items():
            for spec in c.CONTRACTS[name]:
                if spec.kind in ("date", "time") and f.has(spec.name):
                    days: Counter[date] = Counter()
                    for value, n in Counter(f.column(spec.name)).items():
                        if (day := _day(value)) is not None:
                            days[day] += n
                    found[name, spec.name] = days
        return found

    @cached_property
    def _owned(self) -> tuple[date, date] | None:
        """The days that hold the rows (``period``). A subscription may have begun long before
        the history, so its start says something only from where the other files begin."""
        begun = ("subscriptions", "started_at")
        rows: dict[date, Counter[FileName]] = defaultdict(Counter)

        def add(key: tuple[FileName, str], since: date = date.min) -> None:
            for day, n in self._dates.get(key, Counter()).items():
                if day >= since:
                    rows[day][key[0]] += n

        for name, columns in c.HAPPENED.items():
            for column in columns:
                if (name, column) != begun:
                    add((name, column))
        own = period.owned(rows)
        add(begun, own[0] if own else date.min)
        return period.owned(rows)

    @cached_property
    def _span(self) -> tuple[date | None, date | None]:
        """The first and the last day of the history, from the dates no choice can move."""
        if self._owned is None:
            return None, None
        low, high = self._owned

        def days(fields: Mapping[FileName, tuple[str, ...]], week: timedelta) -> list[date]:
            return [
                day + (week if name == "usage_weekly" else timedelta(0))
                for name, columns in fields.items()
                for column in columns
                for day in self._dates.get((name, column), ())
                if low <= day <= high
            ]

        last = max(days(c.HAPPENED, WEEK - DAY))
        ends = [d for d in self._ends() if d <= last]
        begins = days(c.BEGINS, timedelta(0)) or ends
        if not begins:
            return None, last
        return period.reached_back(min(begins) if begins is not ends else max(ends), ends), last

    @cached_property
    def _stray(self) -> dict[tuple[FileName, str], tuple[date, date]]:
        """For each column, the days a date of it may lie between; only columns with others."""
        first, last = self._span
        if last is None:
            return {}
        first = min(first or last, self._owned[0] if self._owned else last)
        found = {}
        for key, days in self._dates.items():
            before, after = c.MAY_LIE.get(key, (0, 0))
            low, high = first - before * YEAR, last + after * YEAR
            if any(not low <= day <= high for day in days):
                found[key] = (low, high)
        return found

    def _far(self, f: DataFile, column: str) -> tuple[list[int], list[int]]:
        """The rows, repeats left out, whose date lies far before the history, and far after it."""
        if (f.name, column) not in self._stray:
            return [], []
        low, high = self._stray[f.name, column]
        # An end before its own start is refused as that, and told there.
        ends = f.name == "subscriptions" and column == "ended_at" and f.has("started_at")
        starts = f.column("started_at") if ends else None
        before, after = [], []
        for i, value in enumerate(f.column(column)):
            if f.repeated[i] or (day := _day(value)) is None or low <= day <= high:
                continue
            if starts is not None and (start := _day(starts[i])) is not None and day < start:
                continue
            (before if day < low else after).append(i)
        return before, after

    def _ends(self) -> set[date]:
        """The ends of subscription rows that hold together: one before its start says nothing."""
        if "subscriptions" not in self._files:
            return set()
        f = self._files["subscriptions"]
        pairs = set(zip(f.column("started_at"), f.column("ended_at"), strict=True))
        return {b for a, b in pairs if _day(a) and _day(b) and a <= b}

    @cached_property
    def _date_evidence(self) -> out.DateEvidence | None:
        kinds: Counter[str] = Counter()
        for f in self._files.values():
            for values in f.values.values():
                for i in values.other_dates:
                    if f.repeated[i]:
                        continue
                    d: OtherDate = values.cells[i]
                    if d.day_first is None:
                        kinds["month_first_only" if d.month_first else "neither"] += 1
                    elif d.month_first is None:
                        kinds["day_first_only"] += 1
                    else:
                        kinds["same" if d.day_first == d.month_first else "either"] += 1
        if not (dates := sum(kinds.values())):
            return None
        names = ("day_first_only", "month_first_only", "either", "same", "neither")
        return out.DateEvidence(dates=dates, **{name: kinds[name] for name in names})

    @cached_property
    def _negative_amounts(self) -> list[int]:
        if not self._has("invoices", "amount"):
            return []
        return self._files["invoices"].where(lambda v: v < 0, "amount")

    @cached_property
    def _has_core(self) -> bool:
        if not self._has("subscriptions", "product"):
            return False
        products = set(self._files["subscriptions"].column("product"))
        return any(p is not None and p.casefold() == c.CORE for p in products)

    def _core(self) -> Callable[[int], bool]:
        if not self._has_core:
            return lambda _i: True
        products = self._files["subscriptions"].column("product")
        core = {p for p in set(products) if p is not None and p.casefold() == c.CORE}
        return lambda i: products[i] in core

    # --- one file, with the choices --------------------------------------------------------------

    def judged(self, name: FileName) -> Judged:
        """One file before any choice is made."""
        return self._judge(name, None, None)

    def _judge(self, name: FileName, order: str | None, negative: str | None) -> Judged:
        f = self._files[name]
        dated = any(v.other_dates for v in f.values.values())
        key = (name, order if dated else None, negative if name == "invoices" else None)
        if key not in self._judged:
            self._judged[key] = self._judge_now(f, order, negative)
        return self._judged[key]

    def _judge_now(self, f: DataFile, order: str | None, negative: str | None) -> Judged:
        j = Judged(f, bytearray(len(f.numbers)), bytearray(len(f.numbers)))
        gone = f.repeated

        def live(rows: list[int]) -> list[int]:
            return [i for i in rows if not gone[i]]

        for values in f.values.values():
            spec = values.spec
            for fault, rows in values.faults.items():
                j.refuse(Group(spec.name, fault.code, f"{spec.name} {fault.rule}", live(rows)))
            if values.other_dates:
                self._other_dates(j, spec.name, live(values.other_dates), order)
            negative_is_a_fault = spec.kind == "count" or (
                spec.kind == "decimal" and spec.name != "amount"
            )
            if negative_is_a_fault and spec.name != "sessions":
                rows = f.where(lambda v: v < 0, spec.name)
                message = f"{spec.name} must not be negative"
                j.refuse(Group(spec.name, "negative_value", message, rows))
        self._conflicts(j)
        if f.name != "accounts":
            known = self._known
            j.refuse(
                Group(
                    "account_id",
                    "orphan_account",
                    "account_id is not in accounts.csv",
                    f.where(lambda a: a not in known, "account_id"),
                    "orphan_account",
                )
            )
        special = getattr(self, f"_{f.name}", None)
        if special is not None:
            special(j, negative)
        for name in f.values:
            message = f"{name} is far from all the other dates; the history is measured without it"
            before, after = self._far(f, name)
            j.tell(Group(name, "stray_date", message, sorted([*before, *after])))
        repeats = [i for i, again in enumerate(gone) if again]
        j.tell(
            Group(
                None,
                "duplicate_row",
                "the same as an earlier row; removed",
                repeats,
                "duplicate_row",
            )
        )
        return j

    @staticmethod
    def _other_dates(j: Judged, name: str, rows: list[int], order: str | None) -> None:
        cells = j.file.column(name)
        j.found["date_format"] += len(rows)
        never = [i for i in rows if cells[i].day_first is None and cells[i].month_first is None]
        j.refuse(Group(name, "invalid_date", f"{name} {DATE_RULE}", never))
        rest = [
            i for i in rows if not (cells[i].day_first is None and cells[i].month_first is None)
        ]
        changed = list(cells)
        for i, v in enumerate(cells):
            if isinstance(v, OtherDate):
                changed[i] = None if order is None else getattr(v, order)
        j.changed[name] = changed
        if order is None:
            message = (
                f"{name} is not written YYYY-MM-DD: choose whether the day or the month is first"
            )
            j.wait(Group(name, "date_order_needed", message, rest))
            return
        which = "the day first" if order == "day_first" else "the month first"
        unread = [i for i in rest if changed[i] is None]
        message = f"{name} is no date when it is read with {which}"
        j.refuse(Group(name, "invalid_date_in_order", message, unread))

    def _conflicts(self, j: Judged) -> None:
        """Different rows with one key: which of them is right cannot be known, so none is used."""
        key = c.KEYS[j.file.name]
        if not j.file.has(*key):
            return
        columns = [j.column(k) for k in key]
        names = columns[0] if len(columns) == 1 else list(zip(*columns, strict=True))
        gone = j.file.repeated
        if len(set(names)) + sum(gone) == len(names):
            return
        empty: set[Any] = {n for n in set(names) if n is None or (len(key) > 1 and None in n)}
        times = Counter(n for i, n in enumerate(names) if not gone[i])
        shared = {n for n, count in times.items() if count > 1} - empty
        rows = [i for i, n in enumerate(names) if n in shared and not gone[i]]
        what = " and ".join(key)
        message = f"another, different row has the same {what}; give each one row"
        j.refuse(Group(key[0], "conflicting_rows", message, rows))

    def _accounts(self, j: Judged, _negative: str | None) -> None:
        f = j.file
        if f.has("segment"):
            segments, refused = f.column("segment"), set()
            for rows in f.values["segment"].faults.values():
                refused.update(rows)
            blank = [
                i
                for i, v in enumerate(segments)
                if v is None and not f.repeated[i] and i not in refused
            ]
            message = "segment is empty; the account is kept with an unknown segment"
            j.tell(Group("segment", "missing_segment", message, blank, "missing_segment"))
        if f.has("country"):
            written = f.column("country")
            times = Counter(v for i, v in enumerate(written) if v is not None and not f.repeated[i])
            ways: dict[str, list[str]] = defaultdict(list)
            for text in times:
                ways[country(text)].append(text)
            usual = {
                text: max(sorted(texts), key=lambda t: times[t])
                for texts in ways.values()
                for text in texts
            }
            rows = f.where(lambda v: usual.get(v, v) != v, "country")
            if rows:
                j.changed["country"] = [None if v is None else usual.get(v, v) for v in written]
            message = "country is written in another way in most rows; read as that country"
            j.tell(Group("country", "country_spelling", message, rows, "country_spelling"))

    def _subscriptions(self, j: Judged, _negative: str | None) -> None:
        pairs = zip(j.column("started_at"), j.column("ended_at"), strict=True)
        rows = [
            i
            for i, (a, b) in enumerate(pairs)
            if b is not None and a is not None and b < a and not j.file.repeated[i]
        ]
        message = "ended_at is before started_at"
        j.refuse(Group("ended_at", "ended_before_started", message, rows, "ended_before_started"))

    def _usage_weekly(self, j: Judged, _negative: str | None) -> None:
        f = j.file
        if f.has("active_users") and self._seats:
            seats, far = self._seats, float("inf")
            pairs = zip(f.column("account_id"), f.column("active_users"), strict=True)
            rows = [
                i
                for i, (a, n) in enumerate(pairs)
                if n is not None and n > seats.get(a, far) and not f.repeated[i]
            ]
            message = "active_users is above every seat count the account ever had"
            j.refuse(Group("active_users", "impossible_value", message, rows, "impossible_value"))
        if f.has("sessions"):
            rows = f.where(lambda v: v < 0, "sessions")
            message = "sessions must not be negative"
            j.refuse(Group("sessions", "negative_count", message, rows, "negative_count"))

    def _invoices(self, j: Judged, negative: str | None) -> None:
        f = j.file
        if f.has("currency") and self._currencies:
            theirs = self._currencies
            pairs = zip(f.column("account_id"), f.column("currency"), strict=True)
            rows = [
                i
                for i, (a, currency) in enumerate(pairs)
                if currency is not None
                and theirs.get(a, currency) != currency
                and not f.repeated[i]
            ]
            message = "currency is not the account's own"
            j.refuse(Group("currency", "currency_mismatch", message, rows, "currency_mismatch"))
        rows = self._negative_amounts
        j.found["negative_amount"] += len(rows)
        if negative is None:
            message = "amount is negative: choose whether it is a refund"
            j.wait(Group("amount", "negative_amount", message, rows))
        elif negative == "set_aside":
            j.refuse(Group("amount", "negative_amount", "amount is negative; set aside", rows))
        else:
            j.tell(Group("amount", "negative_amount", "amount is negative; read as a refund", rows))

    def _support_tickets(self, j: Judged, _negative: str | None) -> None:
        if not j.file.has("resolved_at"):
            return
        resolved = j.column("resolved_at")
        pairs = zip(j.column("opened_at"), resolved, strict=True)
        rows = [
            i
            for i, (a, b) in enumerate(pairs)
            if b is not None and a is not None and b < a and not j.file.repeated[i]
        ]
        if rows:
            resolved = list(resolved)
            for i in rows:
                resolved[i] = None
            j.changed["resolved_at"] = resolved
        message = "resolved_at is before opened_at; the ticket is kept without it"
        j.tell(
            Group("resolved_at", "resolved_before_opened", message, rows, "resolved_before_opened")
        )

    def _nps_surveys(self, j: Judged, _negative: str | None) -> None:
        if j.file.has("nps_score"):
            rows = j.file.where(lambda v: not 0 <= v <= 10, "nps_score")
            message = "nps_score must be from 0 to 10"
            j.refuse(Group("nps_score", "score_out_of_range", message, rows, "score_out_of_range"))

    # --- the business, from the accepted rows ----------------------------------------------------

    def _dates_wait(self, order: str | None, *files: FileName) -> list[out.ChoiceName]:
        """``date_order`` where it is not chosen and one of ``files`` has dates that wait for it."""
        waits = order is None and any(
            any(v.other_dates for v in self._files[name].values.values())
            for name in files
            if name in self._files
        )
        return ["date_order"] if waits else []

    def _paying(self, order: str | None) -> dict[str, list[tuple[date, date | None]]]:
        """When each account paid, by account."""
        if order not in self._paid:
            j = self._judge("subscriptions", order, None)
            accounts, mrr = j.file.column("account_id"), j.file.column("mrr")
            starts, ends = j.column("started_at"), j.column("ended_at")
            spans: dict[str, list[tuple[date, date | None]]] = defaultdict(list)
            for i in j.accepted():
                if mrr[i] > 0:
                    spans[accounts[i]].append((starts[i], ends[i]))
            self._paid[order] = spans
        return self._paid[order]

    def _paying_on(self, order: str | None, day: date | None) -> set[str]:
        if day is None:
            return set()
        return {
            account
            for account, spans in self._paying(order).items()
            if any(a <= day and (b is None or b > day) for a, b in spans)
        }

    def _revenue(self, j: Judged) -> list[out.CurrencyTotal]:
        """What is paid a month on the last day, in each currency; add-ons are in it."""
        last = self._span[1]
        if last is None:
            return []
        f = j.file
        accounts, mrr, currency = f.column("account_id"), f.column("mrr"), f.column("currency")
        starts, ends = j.column("started_at"), j.column("ended_at")
        sums: dict[str, Decimal] = {}
        who: dict[str, set[str]] = defaultdict(set)
        for i in j.accepted():
            if mrr[i] > 0 and starts[i] <= last and (ends[i] is None or ends[i] > last):
                sums[currency[i]] = MONEY.add(sums.get(currency[i], Decimal(0)), mrr[i])
                who[currency[i]].add(accounts[i])
        return [
            out.CurrencyTotal(currency=k, count=len(who[k]), amount=sums[k])
            for k in sorted(sums)[:MAX_TOTALS]
        ]

    @staticmethod
    def _invoiced(j: Judged) -> list[out.CurrencyTotal]:
        if not j.file.has("currency"):
            return []
        amounts, currency = j.file.column("amount"), j.file.column("currency")
        sums: dict[str, Decimal] = {}
        count: Counter[str] = Counter()
        for i in j.accepted():
            if (k := currency[i]) is not None:
                sums[k] = MONEY.add(sums.get(k, Decimal(0)), amounts[i])
                count[k] += 1
        return [
            out.CurrencyTotal(currency=k, count=count[k], amount=sums[k])
            for k in sorted(sums)[:MAX_TOTALS]
        ]

    def _coverage(self, order: str | None) -> out.Coverage | None:
        if "usage_weekly" not in self._linked or "usage_weekly" not in self._files:
            return None
        if order not in self._covered:
            self._covered[order] = self._coverage_now(order)
        return self._covered[order]

    def _coverage_now(self, order: str | None) -> out.Coverage | None:
        usage = self._judge("usage_weekly", order, None)
        weeks = usage.column("week_start")
        written = Counter(d for d in weeks if d is not None)
        own = period.owned({d: Counter(usage_weekly=n) for d, n in written.items()})
        if own is None:
            return None
        days = {d for d in written if own[0] <= d <= own[1]}
        latest = own[1]
        first = max(min(days), latest - (c.COVERAGE_WEEKS - 1) * WEEK)
        first = latest - ((latest - first) // WEEK) * WEEK
        before = len({(first - d + WEEK - DAY) // WEEK for d in days if d < first})
        number = {d: (d - first).days // 7 for d in days if d >= first}
        count = (latest - first) // WEEK + 1
        # Each account's paying weeks: those on whose last day it pays.
        paying = [0] * count
        spans: dict[str, set[int]] = {}
        for account, held in self._paying(order).items():
            mine: set[int] = set()
            for a, b in held:
                start = max(0, -((first + WEEK - DAY - a).days // 7))
                end = count if b is None else min(count, -((first + WEEK - DAY - b).days // 7))
                mine.update(range(start, end))
            if mine:
                spans[account] = mine
                for w in mine:
                    paying[w] += 1
        used = [0] * count
        accounts = usage.file.column("account_id")
        nobody: set[int] = set()
        for account, day in set(zip(accounts, weeks, strict=True)):
            if (w := number.get(day)) is not None and w in spans.get(account, nobody):
                used[w] += 1
        enough = [w for w in range(count) if paying[w] >= c.COVERAGE_LEAST]
        usual = median(used[w] / paying[w] for w in enough) if enough else 0.0
        return out.Coverage(
            weeks=[
                out.CoverageWeek(
                    week=first + w * WEEK,
                    paying=paying[w],
                    with_usage=used[w],
                    percent=percent(used[w], paying[w]) if paying[w] >= c.COVERAGE_LEAST else None,
                    gap=paying[w] >= c.COVERAGE_LEAST
                    and used[w] * 100 < c.GAP_PERCENT * usual * paying[w],
                )
                for w in range(count)
            ],
            weeks_omitted=before,
            waits_for=self._dates_wait(order, "subscriptions", "usage_weekly"),
        )

    def _blank(self, name: FileName, column: str) -> list[bool]:
        f = self._files[name]
        return [not t for t in f.texts[f.mapping.targets[column].position]]

    @cached_property
    def _cancellations(self) -> tuple[int, int | None] | None:
        """Customers who left, and how many gave no reason: over every row, repeats left out."""
        if not self._has("subscriptions", "end_reason"):
            return None
        f, core = self._files["subscriptions"], self._core()
        left = [i for i in f.where(lambda v: v.casefold() == c.CANCELED, "end_reason") if core(i)]
        if not f.has("cancellation_reason"):
            return len(left), None
        blank = self._blank("subscriptions", "cancellation_reason")
        return len(left), sum(blank[i] for i in left)

    @cached_property
    def _surveys(self) -> tuple[int, int] | None:
        answer = next(
            (x for x in ("responded_at", "nps_score") if self._has("nps_surveys", x)), None
        )
        if answer is None:
            return None
        gone = self._files["nps_surveys"].repeated
        kept = [
            b
            for b, again in zip(self._blank("nps_surveys", answer), gone, strict=True)
            if not again
        ]
        return len(kept), sum(kept)

    # --- the answer ------------------------------------------------------------------------------

    def answer(
        self,
        date_order: out.DateOrder | None = None,
        negative_amounts: out.NegativeAmounts | None = None,
    ) -> out.FilesCheckResponse:
        blocked = [name for name in c.REQUIRED_FILES if name not in self._files]
        judged = (
            {}
            if blocked
            else {name: self._judge(name, date_order, negative_amounts) for name in self._files}
        )
        waiting: list[out.ChoiceName] = []
        evidence = None if blocked else self._date_evidence
        negatives = None if blocked or "invoices" not in self._files else self._negative_amounts
        if date_order is None and evidence and evidence.neither < evidence.dates:
            waiting.append("date_order")
        if negative_amounts is None and negatives:
            waiting.append("negative_amounts")
        notes = [NOTE_KEPT_NOWHERE]
        if self._example:
            notes = [NOTE_EXAMPLE]
        notes.append(NOTE_REPEATS)
        if not blocked and not self._has_core:
            notes.append(NOTE_NO_CORE)
        return out.FilesCheckResponse(
            example=self._example,
            contract_version=VERSION,
            files=[
                self._report(self._sent[name], judged.get(name), date_order, negative_amounts)
                for name in c.FILES
                if name in self._sent
            ],
            missing_files=[name for name in c.FILES if name not in self._sent],
            blocked_by=blocked,
            choices=out.Choices(
                date_order=date_order,
                negative_amounts=negative_amounts,
                waiting=waiting,
                date_evidence=evidence,
                negative_amount_count=None if negatives is None else len(negatives),
            ),
            result=None if blocked else self._result(judged, date_order),
            definitions=DEFINITIONS,
            notes=notes,
        )

    def _report(
        self,
        f: DataFile | Unread,
        j: Judged | None,
        order: str | None,
        negative: str | None,
    ) -> out.FileReport:
        contract = c.CONTRACTS[f.name]
        empty: dict[str, Any] = {
            "contract": [out.ContractField(name=x.name, required=x.required) for x in contract],
            "statuses": [s for x in contract if x.kind == "status" for s in x.choices],
            "unreadable": None,
            "unreadable_details": [],
            "accepted": 0,
            "set_aside": 0,
            "waiting": 0,
            "fields": [],
            "preview": [],
            "rejected_by_field": [],
            "problems": [],
            "problems_omitted": 0,
            "warnings": [],
            "warnings_omitted": 0,
            "totals": [],
            "totals_waits_for": [],
            "notes": [],
        }
        if isinstance(f, Unread):
            return out.FileReport(
                file=f.name,
                status="unreadable",
                mapping=None,
                columns=None,
                column_count=0,
                rows=0,
                repeated=0,
                blank_rows=0,
                **{**empty, "unreadable": f.message, "unreadable_details": list(f.details)},
            )
        m = f.mapping
        rest: dict[str, Any] = {
            "file": f.name,
            "mapping": mapping_report(m),
            "columns": one_file.ColumnsReport(
                ignored=[column_ref(x) for x in m.ignored],
                dropped_personal=[column_ref(x) for x in m.dropped],
            ),
            "column_count": f.width,
            "rows": f.rows,
            "repeated": sum(f.repeated),
            "blank_rows": f.tally.blank_count,
        }
        notes = [NOTE_SUGGESTED] if m.source == "suggested" and m.applied else []
        if j is None:
            status = "mapping_required" if m.missing_required else "valid"
            if m.missing_required:
                notes.append(
                    "Rows were not checked: map the required field(s) "
                    f"{', '.join(m.missing_required)}."
                )
            return out.FileReport(**{**empty, **rest, "status": status, "notes": notes})
        accepted = j.accepted()
        # A row that is refused for one thing does not also wait for another.
        waiting = sum(w and not a for w, a in zip(j.waiting, j.aside, strict=True))
        aside = f.rows - rest["repeated"] - waiting - len(accepted)
        problems = list(j.problems)
        wide = [
            one_file.RowIssue(
                row=row,
                field=None,
                code="row_width_mismatch",
                message=f"row has {width:,} fields but the header has {f.width:,}; check for an "
                "unquoted comma or a missing field",
            )
            for row, width in f.misshapen[:MAX_ISSUES]
        ]
        blanks = [
            one_file.RowIssue(row=row, field=None, code="blank_row", message="blank row skipped")
            for row in f.tally.blank_rows
        ]
        listed, omitted = self._issues(f, problems, wide, len(f.misshapen))
        told, untold = self._issues(f, j.warnings, blanks, f.tally.blank_count)
        by_field = [out.Tally(field=g.field, code=g.code, rows=len(g.rows)) for g in problems]
        if f.misshapen:
            by_field.append(out.Tally(field=None, code="row_width_mismatch", rows=len(f.misshapen)))
        by_field.sort(key=lambda t: (-t.rows, t.field or "", t.code))
        fields = [spec.name for spec in c.CONTRACTS[f.name] if spec.name in f.values]
        columns = [j.column(name) for name in fields]
        totals: list[out.CurrencyTotal] = []
        waits: list[out.ChoiceName] = []
        if f.name == "subscriptions":
            totals, waits = self._revenue(j), self._dates_wait(order, "subscriptions")
        elif f.name == "invoices":
            totals, waits = self._invoiced(j), self._dates_wait(order, "invoices")
            if negative is None and self._negative_amounts:
                waits = [*waits, "negative_amounts"]
        notes.append(NOTE_TRIM)
        if f.name in ("subscriptions", "invoices", "accounts"):
            notes.append(NOTE_CURRENCY)
        if f.folded:
            notes.append(f"{f.folded:,} status value(s) written in another case were read.")
        if f.translated:
            notes.append(f"{f.translated:,} status value(s) were translated by the mapping sent.")
        status = "valid" if not (aside or waiting) else "partially_valid"
        return out.FileReport(
            **{
                **empty,
                **rest,
                "status": status if accepted else "invalid",
                "accepted": len(accepted),
                "set_aside": aside,
                "waiting": waiting,
                "fields": fields,
                "preview": [
                    out.AcceptedRow(row=f.numbers[i], values=[_shown(col[i]) for col in columns])
                    for i in accepted[:PREVIEW_ROWS]
                ],
                "rejected_by_field": by_field,
                "problems": listed,
                "problems_omitted": omitted,
                "warnings": told,
                "warnings_omitted": untold,
                "totals": totals,
                "totals_waits_for": waits,
                "notes": notes,
            }
        )

    @staticmethod
    def _issues(
        f: DataFile, groups: list[Group], others: list[one_file.RowIssue], others_count: int
    ) -> tuple[list[one_file.RowIssue], int]:
        """The first ``MAX_ISSUES`` in file order, and how many more there are."""
        place = {spec.name: n for n, spec in enumerate(c.CONTRACTS[f.name])}
        # The first of all are among the first of each.
        found = [
            (f.numbers[i], place.get(g.field or "", -1), g.code, g)
            for g in groups
            for i in g.rows[:MAX_ISSUES]
        ]
        found.sort(key=lambda x: x[:3])
        listed = [
            one_file.RowIssue(row=row, field=g.field, code=g.code, message=g.message)
            for row, _, _, g in found[:MAX_ISSUES]
        ]
        listed = sorted([*listed, *others], key=lambda issue: issue.row)[:MAX_ISSUES]
        return listed, sum(len(g.rows) for g in groups) + others_count - len(listed)

    def _result(self, judged: dict[FileName, Judged], order: str | None) -> out.Result:
        first, last = self._span
        weeks = 0 if first is None or last is None else ((last - first).days + 1 + 6) // 7
        checks = [self._check(name, judged, order) for name in _HANDLING]
        coverage = self._coverage(order)
        return out.Result(
            rows=sum(f.rows for f in self._sent.values() if isinstance(f, DataFile)),
            linked_files=len(self._linked & set(self._files)) + 1,
            first_day=first,
            last_day=last,
            stray_dates=[
                out.StrayDates(file=file, field=column, before=len(before), after=len(after))
                for file, column in self._stray
                for before, after in [self._far(self._files[file], column)]
                if before or after
            ],
            weeks=weeks,
            problems=sum(check.found or 0 for check in checks),
            checks=checks,
            links=self._links,
            supports=self._supports(judged, order, weeks),
            coverage=coverage,
            missing=self._missing(order, last),
        )

    def _check(
        self,
        name: out.CheckId,
        judged: dict[FileName, Judged],
        order: str | None,
    ) -> out.Check:
        missing: list[str] = []
        for file, column in _READS.get(name, ()):
            if file not in self._files:
                missing.append(file)
            elif not self._files[file].has(column):
                missing.append(f"{file}.{column}")
        waits: list[out.ChoiceName] = []
        if name == "ended_before_started":
            waits = self._dates_wait(order, "subscriptions")
        elif name == "resolved_before_opened":
            waits = self._dates_wait(order, "support_tickets")
        handling = _HANDLING[name]
        if missing:
            return out.Check(
                id=name,
                handling=handling,
                state="not_checked",
                found=None,
                by_file=[],
                missing=list(dict.fromkeys(missing)),
                waits_for=[],
            )
        counts = [
            out.FileCount(file=file, found=judged[file].found[name])
            for file in c.FILES
            if file in judged and judged[file].found[name]
        ]
        counts.sort(key=lambda count: -count.found)
        return out.Check(
            id=name,
            handling=handling,
            state="checked",
            found=sum(count.found for count in counts),
            by_file=counts,
            missing=[],
            waits_for=waits,
        )

    def _supports(
        self, judged: dict[FileName, Judged], order: str | None, weeks: int
    ) -> list[out.Support]:
        def support(analysis: Any, verdict: str, **facts: Any) -> out.Support:
            needs = list(_NEEDS[analysis])
            missing = [name for name in needs if name not in self._files]
            return out.Support(
                analysis=analysis,
                verdict="waiting" if missing else verdict,
                needs=needs,
                missing=missing,
                **{"waits_for": [], **facts},
            )

        subs = judged["subscriptions"]
        rows = subs.file.rows - sum(subs.file.repeated)
        unusable = sum(subs.aside) + len(subs.file.misshapen)
        if weeks < c.COHORT_LEAST_WEEKS or not self._paying(order):
            cohorts = "not_enough"
        elif weeks < c.COHORT_READY_WEEKS or unusable * 100 > c.COHORT_UNUSABLE_PERCENT * rows:
            cohorts = "with_care"
        else:
            cohorts = "ready"
        left, silent = self._cancellations or (None, None)
        said = left is not None and silent is not None
        enough = (
            said
            and (left or 0) >= c.REASONS_LEAST
            and (silent or 0) * 100 <= c.REASONS_MISSING_PERCENT * (left or 0)
        )
        calls: dict[str, int] = {}
        if self._has("account_events", "event_type"):
            f = self._files["account_events"]
            who = f.column("account_id")
            calls = {
                event: len({who[i] for i in f.where(lambda v, e=event: v == e, "event_type")})
                for event in c.PILOT_EVENTS
            }
        pilot = bool(calls) and min(calls.values()) >= c.PILOT_LEAST
        return [
            support(
                "cohorts",
                cohorts,
                waits_for=self._dates_wait(order, "subscriptions"),
                weeks=weeks,
                unusable_percent=percent(unusable, rows),
            ),
            support(
                "reasons",
                "with_care" if enough else "not_enough",
                cancellations=left,
                without_reason=silent,
                without_reason_percent=percent(silent or 0, left or 0) if said else None,
            ),
            support(
                "calls",
                "pilot_only" if pilot else "not_enough",
                pilot_calls=calls.get(c.PILOT_EVENTS[0]),
                pilot_no_calls=calls.get(c.PILOT_EVENTS[1]),
            ),
        ]

    def _missing(self, order: str | None, last: date | None) -> out.Missing:
        paying = self._paying_on(order, last)
        never = None
        if "usage_weekly" in self._files and "usage_weekly" in self._linked:
            never = len(paying - set(self._files["usage_weekly"].column("account_id")))
        surveys, silent = self._surveys or (None, None)
        left, unsaid = self._cancellations or (None, None)
        return out.Missing(
            paying_never_used=never,
            paying=len(paying),
            paying_waits_for=self._dates_wait(order, "subscriptions"),
            surveys=surveys,
            surveys_unanswered=silent,
            surveys_unanswered_percent=percent(silent or 0, surveys or 0),
            cancellations=left,
            cancellations_without_reason=unsaid,
            cancellations_without_reason_percent=(
                None if unsaid is None else percent(unsaid, left or 0)
            ),
        )
