"""The seven example files of the Data Hub: the site's own data with faults put in on purpose.

The generator writes them (``generate.write_raw``) from the clean tables and its own stream of
random numbers, so they are made here from the tables the site is built from and the data is not
simulated twice. What was broken is also written down by the generator, beside its hidden truth:
that list goes into a folder that is removed at once. Nothing here reads it, and it is in no file,
answer or message. The checks find the faults in the files.

Two things are kept for the site: the answer for every choice, and a small part of the files to
download. The files themselves are not.
"""

from __future__ import annotations

import csv
import hashlib
import io
import tempfile
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Final, get_args

import numpy as np
import pandas as pd

from churnsense.saas_history import expected, generate
from churnsense.workspace.data_files import contracts
from churnsense.workspace.data_files import schemas as out
from churnsense.workspace.data_files.checks import Checker, Judged
from churnsense.workspace.data_files.columns import DataFile, OtherDate, read
from churnsense.workspace.data_files.contracts import FileName

#: By (seed, scale), then by file: another generator, library or table gives other files.
RAW_SHA256: Final[dict[tuple[int, int], dict[FileName, str]]] = {
    expected.SITE: {
        "accounts": "c7907b6e590c7ee2a166031c0ed6f02ba40e06b4725efe74a23955e937bebce8",
        "subscriptions": "5aec2182f631b3120851d337fdb20e990b2203763eebf2acdfde6e80b037142c",
        "usage_weekly": "47ecc256fcac4319813c763d9a076512ad6b921b1979f58ac510a8cfb5ca4568",
        "invoices": "a5f03009eece7810375fc7114b42ee9adc92fefdfa4a45042da1ea7b30c69b53",
        "support_tickets": "adf1acf8bdf128ea03ad17aca02a2f707d16e3924215151df3dff6bf6476a91b",
        "account_events": "9c3de6be5207d5328d73e808c3d249b022e7c7e935be21bed601642338569e43",
        "nps_surveys": "b023f8cd1a3e890bc18eeca8f19711372c6f83de99d9337e94cd884c6179e890",
    }
}
#: How many accounts the generator begins with, by its scale (``generate.simulate``).
ACCOUNTS_BY_SCALE: Final = 5000
#: The small part: every so many accounts, and this many of each fault in each file.
EVERY: Final = 60
OF_EACH_FAULT: Final = 3


class ExampleMismatch(RuntimeError):
    """The example files are not the ones expected, or the small part lacks a fault."""


def raw_files(tables: Mapping[str, pd.DataFrame], seed: int, scale: int) -> dict[FileName, bytes]:
    """The seven files as ``generate.export`` writes them: the same random numbers in the same
    order, of which the accounts' public IDs take the first."""
    r = np.random.default_rng([seed, 7])
    some = np.zeros(ACCOUNTS_BY_SCALE * scale)
    generate.account_ids({"seg": some, "end": some}, r)
    with tempfile.TemporaryDirectory() as folder:
        raw, hidden = Path(folder) / "raw", Path(folder) / "hidden"
        raw.mkdir()
        hidden.mkdir()
        generate.write_raw(dict(tables), r, raw, hidden)
        files = {name: (raw / f"{name}.csv").read_bytes() for name in contracts.FILES}
    wanted = RAW_SHA256.get((seed, scale))
    if wanted is not None:
        wrong = [n for n, b in files.items() if hashlib.sha256(b).hexdigest() != wanted[n]]
        if wrong:
            raise ExampleMismatch(f"these example files are not the expected ones: {wrong}")
    return files


def _read(files: Mapping[FileName, bytes]) -> list[DataFile]:
    found = [read(name, body, max_columns=100, max_rows=10**9) for name, body in files.items()]
    return [f for f in found if isinstance(f, DataFile)]


def state(date_order: str | None, negative_amounts: str | None) -> str:
    return f"{date_order or 'open'}/{negative_amounts or 'open'}"


def answers(files: Iterable[DataFile]) -> dict[str, str]:
    """The answer for every choice, by ``state``."""
    checker = Checker(files, example=True)
    return {
        state(order, negative): checker.answer(order, negative).model_dump_json()
        for order in (None, *get_args(out.DateOrder))
        for negative in (None, *get_args(out.NegativeAmounts))
    }


def _rows_of_each_fault(j: Judged) -> set[int]:
    """A few rows of every check that found something in a file. Of the dates in another form,
    a few that only one order can read and a few that either can."""
    rows: set[int] = set()
    for group in (*j.problems, *j.warnings):
        rows.update(group.rows[:OF_EACH_FAULT])
    for values in j.file.values.values():
        kinds: dict[bool, list[int]] = {True: [], False: []}
        for i in values.other_dates:
            d: OtherDate = values.cells[i]
            kinds[d.day_first is None or d.month_first is None].append(i)
        for found in kinds.values():
            rows.update(found[:OF_EACH_FAULT])
    return rows


def small_part(files: Mapping[FileName, bytes], read_files: list[DataFile]) -> dict[str, bytes]:
    """Every row of some accounts: one in ``EVERY``, and those with a few of each fault.

    A row whose account is unknown belongs to none, so a few of those come by themselves."""
    checker = Checker(read_files)
    accounts = next(a for a in read_files if a.name == "accounts").column("account_id")
    known = set(accounts)
    chosen = set(accounts[::EVERY])
    alone: dict[str, set[int]] = {}
    for f in read_files:
        ids = f.column("account_id")
        rows = _rows_of_each_fault(checker.judged(f.name))
        chosen.update(ids[i] for i in rows if ids[i] in known)
        alone[f.name] = {i for i in rows if ids[i] not in known}
    part: dict[str, bytes] = {}
    for f in read_files:
        ids = f.column("account_id")
        lines = csv.reader(io.StringIO(files[f.name].decode(), newline=""))
        text = io.StringIO()
        writer = csv.writer(text, lineterminator="\n")
        writer.writerow(next(lines))
        writer.writerows(
            row for i, row in enumerate(lines) if ids[i] in chosen or i in alone[f.name]
        )
        part[f.name] = text.getvalue().encode()
    return part


def _refuse_a_part_without_every_fault(part: Mapping[str, bytes]) -> None:
    result = Checker(_read({name: part[name] for name in contracts.FILES})).answer().result
    if result is None or not all(check.found for check in result.checks):
        raise ExampleMismatch("the small part of the example files lacks one of the faults")


def build(
    tables: Mapping[str, pd.DataFrame], seed: int, scale: int
) -> tuple[dict[str, str], dict[str, bytes]]:
    """Every answer for the example files, and the small part of them, by file."""
    files = raw_files(tables, seed, scale)
    found = _read(files)
    part = small_part(files, found)
    _refuse_a_part_without_every_fault(part)
    return answers(found), part
