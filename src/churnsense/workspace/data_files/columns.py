"""One of the seven files read into columns: every cell once, every different text once.

A file is read row by row by the one-file check's reader and kept by column. A text that repeats
is kept and parsed once, so a file costs what its different values cost, not what its cells do.
A date written in another form than YYYY-MM-DD is kept with both its readings: which one holds is
a person's choice, made later (``checks``), and reading the file again is not needed for it.

Nothing here repeats a value of the file in a message.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Final

from churnsense.exceptions import SchemaValidationError
from churnsense.workspace import contract, privacy, validate
from churnsense.workspace.contract import Field
from churnsense.workspace.data_files.contracts import CONTRACTS, FileName
from churnsense.workspace.mapping import Column, parse_mapping, parse_status_mapping, resolve
from churnsense.workspace.mapping import Mapping as ColumnMapping
from churnsense.workspace.reader import CsvFile, Tally

#: Rows read before they are turned into columns.
_CHUNK: Final = 4096

_OTHER_DATE = re.compile(
    r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?", re.ASCII
)
_TIME = re.compile(r"(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?", re.ASCII)
_AMOUNT = re.compile(r"-?\d{1,12}(?:\.\d{1,4})?", re.ASCII)
_COUNT = re.compile(r"-?\d{1,9}", re.ASCII)
_CURRENCY = re.compile(r"[A-Z]{3}", re.ASCII)


@dataclass(frozen=True, slots=True)
class Fault:
    """Why a text is not a value of its field."""

    code: str
    rule: str


@dataclass(frozen=True, slots=True)
class OtherDate:
    """A date not written as YYYY-MM-DD, and what it says either way round."""

    day_first: date | datetime | None
    month_first: date | datetime | None


Parser = Callable[[str], Any]


def _with_time(day: date | None, time: str | None, wanted: bool) -> date | datetime | None:
    if day is None:
        return None
    if not wanted:
        # A date has no time of day: cutting one off would change the value in silence.
        return day if time is None else None
    try:
        return datetime.fromisoformat(f"{day.isoformat()}T{time or '00:00'}")
    except ValueError:
        return None


def _in_other_form(text: str, time: bool) -> OtherDate | None:
    if (m := _OTHER_DATE.fullmatch(text)) is None:
        return None
    first, second, year = m[1].zfill(2), m[2].zfill(2), m[3]
    return OtherDate(
        _with_time(validate.date_of(f"{year}-{second}-{first}"), m[4], time),
        _with_time(validate.date_of(f"{year}-{first}-{second}"), m[4], time),
    )


def _date(text: str) -> date | OtherDate | Fault:
    if (value := validate.date_of(text)) is not None:
        return value
    other = _in_other_form(text, time=False)
    return other if other is not None else Fault("invalid_date", validate.DATE_RULE)


def _time(text: str) -> datetime | OtherDate | Fault:
    if m := _TIME.fullmatch(text):
        value = _with_time(validate.date_of(m[1]), m[2], wanted=True)
        if isinstance(value, datetime):
            return value
    other = _in_other_form(text, time=True)
    if other is not None:
        return other
    return Fault("invalid_date", "must be a date and time written YYYY-MM-DD HH:MM")


def _decimal(text: str) -> Decimal | Fault:
    if _AMOUNT.fullmatch(text):
        return Decimal(text)
    return Fault(
        "invalid_decimal",
        "must be a plain decimal number such as 1250.50: digits, at most "
        f"{contract.MRR_FRACTION_DIGITS} after the point, no symbol, thousands separator or "
        "exponent",
    )


def _count(text: str) -> int | Fault:
    if _COUNT.fullmatch(text):
        return int(text)
    return Fault(
        "invalid_integer",
        f"must be a whole number from 0 to {contract.COUNT_MAX:,}, digits only",
    )


def _currency(text: str) -> str | Fault:
    if _CURRENCY.fullmatch(text):
        return text
    return Fault("invalid_currency", "must be a three-letter uppercase code such as USD")


def _text(max_length: int) -> Parser:
    def parse(text: str) -> str | Fault:
        if (fault := validate.text_fault(text, max_length)) is not None:
            return Fault(*fault)
        if privacy.looks_like_personal_identifier(text):
            return Fault(
                "personal_identifier_value",
                "looks like an email address or a phone number; give no person's contact details",
            )
        return text

    return parse


def _status(statuses: tuple[str, ...], translations: Mapping[str, str]) -> Parser:
    def parse(text: str) -> str | Fault:
        if text in statuses:
            return text
        if text in translations:
            return translations[text]
        if (folded := text.casefold()) in statuses:
            return folded
        return Fault(
            "invalid_status",
            f"must be one of {list(statuses)} (any case), or a value the request's status "
            "mapping translates",
        )

    return parse


def _parser(spec: Field, translations: Mapping[str, str]) -> Parser:
    match spec.kind:
        case "id" | "text":
            assert spec.max_length is not None
            return _text(spec.max_length)
        case "date":
            return _date
        case "time":
            return _time
        case "decimal":
            return _decimal
        case "currency":
            return _currency
        case "status":
            assert spec.choices is not None
            return _status(spec.choices, translations)
        case "count" | "score":
            return _count
        case "choice":
            raise AssertionError("no field of the seven files is a choice")


@dataclass(slots=True)
class Values:
    """One mapped column: a value for every row, None where the cell is empty or refused."""

    spec: Field
    cells: list[Any]
    #: The rows whose cell is refused, by why.
    faults: dict[Fault, list[int]] = field(default_factory=dict)
    #: The rows whose cell is a date in another form.
    other_dates: list[int] = field(default_factory=list)


@dataclass(slots=True)
class DataFile:
    """A file as it was read: nothing judged yet, and nothing of it chosen."""

    name: FileName
    mapping: ColumnMapping
    width: int
    tally: Tally
    #: Each row's number in the file, for the rows as wide as the header.
    numbers: list[int]
    #: The number and the width of every other row.
    misshapen: list[tuple[int, int]]
    #: Every column that may be read, by position, as text.
    texts: dict[int, list[str]]
    values: dict[str, Values]
    #: Whether a row repeats an earlier one in every column that may be read.
    repeated: bytearray
    translated: int = 0
    folded: int = 0

    @property
    def rows(self) -> int:
        return len(self.numbers) + len(self.misshapen)

    def has(self, *fields: str) -> bool:
        return all(f in self.values for f in fields)

    def column(self, name: str) -> list[Any]:
        return self.values[name].cells

    def where(self, test: Callable[[Any], bool], name: str) -> list[int]:
        """The rows, repeats left out, whose value passes ``test``; asked once a value."""
        cells = self.column(name)
        passing = {v for v in set(cells) if v is not None and test(v)}
        if not passing:
            return []
        gone = self.repeated
        return [i for i, v in enumerate(cells) if v in passing and not gone[i]]


@dataclass(frozen=True, slots=True)
class Unread:
    """A file that could not be read at all, or whose mapping cannot hold, and why."""

    name: FileName
    message: str
    details: tuple[str, ...] = ()


def _keep(values: list[str], seen: dict[str, str]) -> list[str]:
    """The same texts, trimmed, each different one held once."""
    return [seen.setdefault(v, v) for v in map(str.strip, values)]


def _columns(file: CsvFile, width: int, kept: list[Column]) -> tuple[Any, ...]:
    """The rows by column. A column that holds personal identifiers is not kept: each row is let
    go as soon as the others are taken from it."""
    texts: dict[int, list[str]] = {c.position: [] for c in kept}
    seen: dict[int, dict[str, str]] = {c.position: {} for c in kept}
    numbers: list[int] = []
    misshapen: list[tuple[int, int]] = []
    chunk: list[list[str]] = []

    def flush() -> None:
        if chunk:
            across = list(zip(*chunk, strict=True))
            for position, held in texts.items():
                held.extend(_keep(across[position - 1], seen[position]))
            chunk.clear()

    for record in file.records():
        if len(record.fields) != width:
            misshapen.append((record.row, len(record.fields)))
            continue
        numbers.append(record.row)
        chunk.append(record.fields)
        if len(chunk) == _CHUNK:
            flush()
    flush()
    return texts, numbers, misshapen


def _values(spec: Field, texts: list[str], translations: Mapping[str, str]) -> Values:
    parse = _parser(spec, translations)
    missing = Fault("required", "is required") if spec.required and not spec.blank_ok else None
    read: dict[str, Any] = {t: (parse(t) if t else missing) for t in set(texts)}
    refused = {t: v for t, v in read.items() if isinstance(v, Fault)}
    other = {t for t, v in read.items() if isinstance(v, OtherDate)}
    faults: dict[Fault, list[int]] = {}
    if refused:
        for i, t in enumerate(texts):
            if t in refused:
                faults.setdefault(refused[t], []).append(i)
        read.update(dict.fromkeys(refused))
    cells = list(map(read.__getitem__, texts))
    return Values(
        spec, cells, faults, [i for i, t in enumerate(texts) if t in other] if other else []
    )


def _repeats(texts: dict[int, list[str]], rows: int) -> bytearray:
    repeated = bytearray(rows)
    seen: set[tuple[str, ...]] = set()
    for i, row in enumerate(zip(*texts.values(), strict=True)):
        if row in seen:
            repeated[i] = 1
        else:
            seen.add(row)
    return repeated


def read(
    name: FileName,
    payload: bytes,
    *,
    max_columns: int,
    max_rows: int,
    mapping_text: str | None = None,
    status_mapping_text: str | None = None,
) -> DataFile | Unread:
    """One file read and parsed, or why it was not: a file's own fault never raises."""
    fields = CONTRACTS[name]
    statuses = next((f.choices for f in fields if f.kind == "status"), None)
    try:
        explicit = parse_mapping(mapping_text, max_columns)
        translations = parse_status_mapping(status_mapping_text, statuses or ())
        file = CsvFile(payload, max_columns=max_columns, max_rows=max_rows)
        header = file.header()
        mapping = resolve(header.names, explicit, fields)
        width = len(header.names)
        gone = {c.position for c in mapping.dropped}
        used = {c.position: c for c in (*(a.column for a in mapping.applied), *mapping.ignored)}
        kept = [used[p] for p in sorted(used) if p not in gone]
        texts, numbers, misshapen = _columns(file, width, kept)
    except SchemaValidationError as error:
        reasons = tuple(error.problems)
        return Unread(name, str(error).removesuffix(f": {'; '.join(reasons)}"), reasons)
    if not numbers and not misshapen:
        return Unread(name, "file contains a header but no data rows")
    targets = mapping.targets
    values = {
        spec.name: _values(spec, texts[targets[spec.name].position], translations)
        for spec in fields
        if spec.name in targets
    }
    found = DataFile(
        name,
        mapping,
        width,
        file.tally,
        numbers,
        misshapen,
        texts,
        values,
        _repeats(texts, len(numbers)),
    )
    if statuses and "status" in targets:
        written = texts[targets["status"].position]
        found.translated = sum(t in translations for t in written)
        found.folded = sum(
            bool(t) and t not in statuses and t not in translations and t.casefold() in statuses
            for t in written
        )
    return found
