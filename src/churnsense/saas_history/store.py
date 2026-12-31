"""The clean tables in one read-only SQLite file, built once.

    python -m churnsense.saas_history.store build FILE [--seed 777] [--scale 4]
    python -m churnsense.saas_history.store check FILE [--seed 777] [--scale 4]

``build`` generates the clean tables in memory (never ``truth/`` or ``raw/``), refuses them
unless they hash to ``expected.TABLES_SHA256``, writes the file beside its final name, reads
every row back and hashes the tables again, and only then puts it in place. ``check`` does the
same reading on a file that exists. ``connect`` is the quick form for a reader: it opens the
file read-only and refuses one made by another generator, version, seed or scale.

Ids are kept as their number, dates as days and times as minutes since 1970, money as whole
cents. A table is stored in the order of its accounts, so one account is one short read.
Nothing serves this file yet.
"""

from __future__ import annotations

import argparse
import hashlib
import sqlite3
import sys
from pathlib import Path
from typing import Final

import numpy as np
import pandas as pd

from churnsense.saas_history import expected, generate

FORMAT: Final = "saas_history_store.v1"

#: Every column of every clean table, in the order of its CSV, and how it is kept.
#: ``id:PREFIX:WIDTH`` is a number written with that prefix and at least that many digits.
COLUMNS: Final[dict[str, dict[str, str]]] = {
    "accounts": {
        "account_id": "id:SYN:5",
        "account_name": "text",
        "signup_at": "day",
        "customer_since": "day",
        "segment": "text",
        "industry": "text",
        "country": "text",
        "currency": "text",
        "acquisition_channel": "text",
        "billing_interval": "text",
        "payment_method": "text",
    },
    "subscriptions": {
        "subscription_id": "id:SUB:6",
        "account_id": "id:SYN:5",
        "product": "text",
        "plan": "text",
        "seats": "int",
        "mrr": "cents",
        "currency": "text",
        "started_at": "day",
        "ended_at": "day",
        "change_type": "text",
        "end_reason": "text",
        "cancellation_reason": "text",
    },
    "invoices": {
        "invoice_id": "id:INV:7",
        "account_id": "id:SYN:5",
        "issued_at": "day",
        "due_at": "day",
        "paid_at": "day",
        "currency": "text",
        "amount": "cents",
        "status": "text",
        "payment_attempts": "int",
    },
    "usage_weekly": {
        "account_id": "id:SYN:5",
        "week_start": "day",
        "active_users": "int",
        "sessions": "int",
        "key_actions": "int",
        "api_calls": "int",
        "features_used": "int",
    },
    "support_tickets": {
        "ticket_id": "id:TIC:7",
        "account_id": "id:SYN:5",
        "opened_at": "minute",
        "first_response_at": "minute",
        "resolved_at": "minute",
        "category": "text",
        "priority": "text",
        "csat_score": "int",
    },
    "nps_surveys": {
        "survey_id": "id:SRV:6",
        "account_id": "id:SYN:5",
        "sent_at": "day",
        "responded_at": "day",
        "nps_score": "int",
    },
    "account_events": {
        "event_id": "id:EVT:6",
        "account_id": "id:SYN:5",
        "event_date": "day",
        "event_type": "text",
    },
}
#: What a row is found by, and the order the rows are stored in.
KEYS: Final[dict[str, tuple[str, ...]]] = {
    "accounts": ("account_id",),
    "subscriptions": ("account_id", "subscription_id"),
    "invoices": ("account_id", "invoice_id"),
    "usage_weekly": ("account_id", "week_start"),
    "support_tickets": ("account_id", "ticket_id"),
    "nps_surveys": ("account_id", "survey_id"),
    "account_events": ("account_id", "event_id"),
}
_UNITS: Final = {"day": "D", "minute": "m"}


class StoreMismatch(RuntimeError):
    """The tables or the file are not the ones this generator, version, seed and scale give."""


def table_sha256(table: pd.DataFrame) -> str:
    """The hash of a table as the generator writes it."""
    return hashlib.sha256(table.to_csv(index=False).encode()).hexdigest()


def generator_sha256() -> str:
    return hashlib.sha256(Path(generate.__file__).read_bytes()).hexdigest()


def identity(seed: int, scale: int) -> dict[str, str]:
    """What a file must say about itself to be used."""
    return {
        "format": FORMAT,
        "version": generate.VERSION,
        "generator_sha256": generator_sha256(),
        "seed": str(seed),
        "scale": str(scale),
        "as_of": str(generate.AS_OF),
    }


def _refuse_other_tables(tables: dict[str, pd.DataFrame], seed: int, scale: int, what: str) -> None:
    want = expected.TABLES_SHA256.get((seed, scale))
    if want is None:
        raise StoreMismatch(f"no expected hashes are known for seed {seed}, scale {scale}")
    if set(tables) != set(want):
        raise StoreMismatch(f"{what}: the tables are {sorted(tables)}, not {sorted(want)}")
    wrong = [name for name, table in tables.items() if table_sha256(table) != want[name]]
    if wrong:
        raise StoreMismatch(f"{what}: {', '.join(wrong)} differ from the expected data")


def _packed(values: pd.Series, kind: str) -> list:
    """A column as the file keeps it: whole numbers and text, with ``None`` for nothing."""
    if kind == "text":
        return values.astype(object).where(values.notna(), None).tolist()
    if kind.startswith("id:"):
        return values.str.split("-").str[1].astype("int64").tolist()
    if kind == "cents":
        return values.str.replace(".", "", regex=False).astype("int64").tolist()
    if kind in _UNITS:
        numbers = values.to_numpy().astype(f"datetime64[{_UNITS[kind]}]").astype("int64")
    else:
        numbers = values.fillna(0).to_numpy().astype("int64")
    missing = values.isna().to_numpy()
    return [
        None if gone else number for number, gone in zip(numbers.tolist(), missing, strict=True)
    ]


def _unpacked(values: pd.Series, kind: str) -> pd.Series:
    """The other way: a column that writes the same CSV as the generator's."""
    if kind == "text":
        return values.astype(object)
    if kind.startswith("id:"):
        _, prefix, width = kind.split(":")
        return prefix + "-" + values.astype(str).str.zfill(int(width))
    if kind == "cents":
        whole, part = values // 100, values % 100
        return whole.astype(str) + "." + part.astype(str).str.zfill(2)
    if kind in _UNITS:
        numbers = values.astype("Int64")
        dates = numbers.fillna(0).to_numpy(dtype="int64").astype(f"datetime64[{_UNITS[kind]}]")
        return pd.Series(np.where(numbers.isna(), np.datetime64("NaT", _UNITS[kind]), dates))
    return values.astype("Int64")


def _write(tables: dict[str, pd.DataFrame], facts: dict[str, str], path: Path) -> None:
    con = sqlite3.connect(path)
    try:
        con.executescript("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;")
        con.execute("CREATE TABLE meta (name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID")
        con.executemany("INSERT INTO meta VALUES (?, ?)", facts.items())
        for name, columns in COLUMNS.items():
            types = ", ".join(
                f"{c} {'TEXT' if kind == 'text' else 'INTEGER'}" for c, kind in columns.items()
            )
            key = ", ".join(KEYS[name])
            con.execute(f"CREATE TABLE {name} ({types}, PRIMARY KEY ({key})) WITHOUT ROWID")
            # In the order of the key, so every page is filled once and none is split.
            rows = tables[name].sort_values(list(KEYS[name]))
            packed = [_packed(rows[c], kind) for c, kind in columns.items()]
            marks = ", ".join("?" * len(columns))
            con.executemany(f"INSERT INTO {name} VALUES ({marks})", zip(*packed, strict=True))
        con.commit()
    finally:
        con.close()


def read_tables(con: sqlite3.Connection) -> dict[str, pd.DataFrame]:
    """Every table as the generator gave it, rows in their first order."""
    tables = {}
    for name, columns in COLUMNS.items():
        order = next(iter(columns)) if name != "usage_weekly" else "account_id, week_start"
        rows = pd.read_sql_query(f"SELECT {', '.join(columns)} FROM {name} ORDER BY {order}", con)
        tables[name] = pd.DataFrame({c: _unpacked(rows[c], kind) for c, kind in columns.items()})
    return tables


def connect(path: Path, seed: int, scale: int) -> sqlite3.Connection:
    """The file opened for reading only, refused unless it says it is the one asked for."""
    # Not ``mode=ro`` alone: ``immutable`` needs no lock file beside it, on a read-only disk.
    con = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro&immutable=1", uri=True)
    try:
        said = dict(con.execute("SELECT name, value FROM meta"))
        want = identity(seed, scale)
        wrong = [name for name, value in want.items() if said.get(name) != value]
        if wrong:
            raise StoreMismatch(f"{path.name} was built from another {', '.join(wrong)}")
    except sqlite3.DatabaseError as error:
        con.close()
        raise StoreMismatch(f"{path.name} is not a history file") from error
    except StoreMismatch:
        con.close()
        raise
    return con


def check(path: Path, seed: int, scale: int) -> None:
    """Every row of the file, read and hashed: it holds the expected tables or is refused."""
    con = connect(path, seed, scale)
    try:
        _refuse_other_tables(read_tables(con), seed, scale, path.name)
    except (sqlite3.DatabaseError, pd.errors.DatabaseError) as error:
        raise StoreMismatch(f"{path.name} cannot be read") from error
    finally:
        con.close()


def build(path: Path, seed: int, scale: int, tables: dict[str, pd.DataFrame] | None = None) -> None:
    """Generate, refuse anything unexpected, write, read back; the file appears only when right."""
    if tables is None:
        tables = generate.generate(seed, scale)
    _refuse_other_tables(tables, seed, scale, "the generated data")
    path.parent.mkdir(parents=True, exist_ok=True)
    unfinished = path.with_name(path.name + ".unfinished")
    unfinished.unlink(missing_ok=True)
    try:
        _write(tables, identity(seed, scale), unfinished)
        check(unfinished, seed, scale)
        unfinished.replace(path)
    finally:
        unfinished.unlink(missing_ok=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build or check the one file of the SaaS history.")
    parser.add_argument("command", choices=("build", "check"))
    parser.add_argument("file", type=Path)
    parser.add_argument("--seed", type=int, default=expected.SITE[0])
    parser.add_argument("--scale", type=int, default=expected.SITE[1])
    args = parser.parse_args(argv)
    try:
        {"build": build, "check": check}[args.command](args.file, args.seed, args.scale)
    except StoreMismatch as error:
        print(f"refused: {error}", file=sys.stderr)
        return 1
    print(f"{args.file.name}: the expected tables, {args.file.stat().st_size:,} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
