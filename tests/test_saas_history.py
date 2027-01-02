"""The synthetic SaaS history: the same bytes on every machine, one file that holds exactly
them, and nothing of the hidden truth or the damaged copy anywhere it could be served from."""

from __future__ import annotations

import ast
import hashlib
import shutil
import sqlite3
import subprocess
import sys
from pathlib import Path

import pandas as pd
import pytest
from scripts import verify_deploy_bundle as bundle

from churnsense.config import PROJECT_ROOT
from churnsense.saas_history import expected, generate, store

SEED, SCALE = expected.SMALL
SOURCE = PROJECT_ROOT / "src/churnsense"
#: Columns only the simulation knows (``truth/``), as the generator names them.
HIDDEN_COLUMNS = {
    "decline_started",
    "decline_trigger",
    "hidden_fit",
    "hidden_unmeasured",
    "recovered_dips",
    "price_sensitivity",
    "tracking_never_installed",
    "true_cause",
    "engagement",
    "satisfaction",
}
#: What makes the hidden layers and the damaged copy, or names their files.
HIDDEN_WORDS = {
    "simulate",
    "write_truth",
    "write_raw",
    "export",
    "accounts_truth",
    "churn_truth",
    "hidden_states",
    "raw_defects",
}


@pytest.fixture(scope="module")
def simulated():
    """The small history, simulated once for this file: about half a minute."""
    return generate.simulate(SEED, scale=SCALE)


@pytest.fixture(scope="module")
def tables(simulated) -> dict[str, pd.DataFrame]:
    """What ``generate.generate`` gives, from that one simulation; it may write nothing."""

    def refuse(*_args):
        raise AssertionError("the hidden truth or the damaged copy was written")

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(generate, "simulate", lambda *asked: _same(simulated, *asked))
        patch.setattr(generate, "write_truth", refuse)
        patch.setattr(generate, "write_raw", refuse)
        return generate.generate(SEED, SCALE)


def _same(simulated, seed, memory, scale):
    assert (seed, memory, scale) == (SEED, True, SCALE)
    return simulated


@pytest.fixture(scope="module")
def built(tables, tmp_path_factory) -> Path:
    path = tmp_path_factory.mktemp("history") / "history.sqlite"
    store.build(path, SEED, SCALE, tables)
    return path


@pytest.fixture
def copy(built, tmp_path) -> Path:
    return Path(shutil.copy(built, tmp_path / "copy.sqlite"))


# --- the generator --------------------------------------------------------------------------


def test_the_small_data_set_is_the_same_byte_for_byte(tables):
    assert {name: store.table_sha256(t) for name, t in tables.items()} == expected.TABLES_SHA256[
        SEED, SCALE
    ]


def test_the_site_data_has_expected_hashes_for_every_table():
    assert expected.SITE == (777, 4)
    assert set(expected.TABLES_SHA256[expected.SITE]) == set(store.COLUMNS)


def test_the_clean_tables_hold_exactly_the_documented_columns(tables):
    assert {name: list(t.columns) for name, t in tables.items()} == {
        name: list(columns) for name, columns in store.COLUMNS.items()
    }


# --- the file ---------------------------------------------------------------------------------


def test_the_file_gives_every_table_back_byte_for_byte(built):
    con = store.connect(built, SEED, SCALE)
    try:
        back = store.read_tables(con)
    finally:
        con.close()
    assert {name: store.table_sha256(t) for name, t in back.items()} == expected.TABLES_SHA256[
        SEED, SCALE
    ]


def test_the_file_cannot_be_written(built):
    con = store.connect(built, SEED, SCALE)
    try:
        with pytest.raises(sqlite3.OperationalError, match="readonly"):
            con.execute("DELETE FROM accounts")
    finally:
        con.close()


@pytest.mark.parametrize("seed_scale", [(777, SCALE), (SEED, 4)])
def test_a_file_of_another_seed_or_scale_is_refused(built, seed_scale):
    with pytest.raises(store.StoreMismatch, match=r"another (seed|scale)"):
        store.connect(built, *seed_scale)


@pytest.mark.parametrize("name", ["format", "version", "generator_sha256", "as_of"])
def test_a_file_of_another_generator_is_refused(copy, name):
    con = sqlite3.connect(copy)
    con.execute("UPDATE meta SET value = 'other' WHERE name = ?", (name,))
    con.commit()
    con.close()
    with pytest.raises(store.StoreMismatch, match=name):
        store.connect(copy, SEED, SCALE)


@pytest.mark.parametrize(
    "change",
    [
        "UPDATE usage_weekly SET sessions = sessions + 1 WHERE rowid_is(account_id, week_start)",
        "DELETE FROM account_events WHERE event_id = 1",
        "UPDATE invoices SET amount = amount + 1 WHERE invoice_id = 1",
        "UPDATE accounts SET customer_since = 0 WHERE customer_since IS NULL",
    ],
)
def test_one_changed_value_is_found_by_the_check(copy, change):
    con = sqlite3.connect(copy)
    first = con.execute("SELECT account_id, week_start FROM usage_weekly LIMIT 1").fetchone()
    con.create_function("rowid_is", 2, lambda account, week: (account, week) == first)
    assert con.execute(change).rowcount >= 1
    con.commit()
    con.close()
    with pytest.raises(store.StoreMismatch, match="differ from the expected data"):
        store.check(copy, SEED, SCALE)


def test_something_else_than_a_history_file_is_refused(tmp_path):
    other = tmp_path / "other.sqlite"
    other.write_bytes(b"not a database" * 100)
    with pytest.raises(store.StoreMismatch, match="not a history file"):
        store.connect(other, SEED, SCALE)


def test_nothing_is_built_from_tables_that_differ(tables, tmp_path):
    changed = dict(tables)
    changed["accounts"] = tables["accounts"].assign(segment="SMB")
    path = tmp_path / "history.sqlite"
    with pytest.raises(store.StoreMismatch, match="accounts differ"):
        store.build(path, SEED, SCALE, changed)
    assert list(tmp_path.iterdir()) == []


def test_nothing_is_built_for_a_seed_without_expected_hashes(tables, tmp_path):
    with pytest.raises(store.StoreMismatch, match="no expected hashes"):
        store.build(tmp_path / "history.sqlite", 1, SCALE, tables)
    assert list(tmp_path.iterdir()) == []


def test_a_build_that_writes_something_else_leaves_no_file(tables, tmp_path, monkeypatch):
    write = store._write

    def forget_a_row(tables, facts, path):
        write({**tables, "nps_surveys": tables["nps_surveys"].iloc[1:]}, facts, path)

    monkeypatch.setattr(store, "_write", forget_a_row)
    with pytest.raises(store.StoreMismatch, match="nps_surveys differ"):
        store.build(tmp_path / "history.sqlite", SEED, SCALE, tables)
    assert list(tmp_path.iterdir()) == []


# --- the hidden truth and the damaged copy stay out --------------------------------------------


def test_the_file_holds_no_hidden_column_and_no_other_table(built):
    con = store.connect(built, SEED, SCALE)
    try:
        names = {row[0] for row in con.execute("SELECT name FROM sqlite_master")}
        columns = {
            row[1] for name in store.COLUMNS for row in con.execute(f"PRAGMA table_info({name})")
        }
    finally:
        con.close()
    assert names == {*store.COLUMNS, "meta"}
    assert columns.isdisjoint(HIDDEN_COLUMNS)


@pytest.fixture(scope="module")
def exported(simulated, tables, tmp_path_factory) -> Path:
    """All three layers on disk, as the command writes them. After ``tables``: it reads first."""
    out = tmp_path_factory.mktemp("layers")
    generate.export(*simulated, out, SEED)
    return out


def test_the_command_writes_the_same_clean_tables(exported):
    assert {
        path.stem: hashlib.sha256(path.read_bytes()).hexdigest()
        for path in (exported / "clean").iterdir()
    } == expected.TABLES_SHA256[SEED, SCALE]


def test_the_hidden_columns_are_all_of_them(exported, tables):
    """``HIDDEN_COLUMNS`` is what ``truth/`` says and no clean table does."""
    said = set()
    for path in (exported / "truth").iterdir():
        assert path.name in bundle.FORBIDDEN_NAMES
        if path.name != "raw_defects.csv":
            said |= set(pd.read_csv(path, nrows=0).columns)
    clean = {column for table in tables.values() for column in table.columns}
    # A churn's own date is in the clean data, as the day its subscription ended.
    assert said - clean == HIDDEN_COLUMNS | {"churned_at"}


def _sources() -> dict[str, ast.Module]:
    return {
        path.relative_to(SOURCE).as_posix(): ast.parse(path.read_text(encoding="utf-8"))
        for path in SOURCE.rglob("*.py")
    }


#: The one call from outside: the Data Hub's example files are the damaged copy. Its list of what
#: was broken goes into a folder removed at once (``test_the_list_of_faults_is_not_kept``).
NAMED_OUTSIDE = {"saas_site/example.py": {"write_raw"}}


def test_only_the_generator_names_what_makes_the_hidden_layers():
    for name, tree in _sources().items():
        if name == "saas_history/generate.py":
            continue
        used = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}
        used |= {n.attr for n in ast.walk(tree) if isinstance(n, ast.Attribute)}
        used |= {a.name for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) for a in n.names}
        used |= {
            word
            for n in ast.walk(tree)
            if isinstance(n, ast.Constant) and isinstance(n.value, str)
            for word in HIDDEN_WORDS - {"simulate", "export"}
            if word in n.value
        }
        hidden = used & (HIDDEN_WORDS | HIDDEN_COLUMNS - {"engagement", "satisfaction"})
        assert hidden == NAMED_OUTSIDE.get(name, set()), name


def test_the_service_loads_nothing_of_the_history():
    """Showing the 500 accounts, as by default: only the shapes of the answers it does not give."""
    code = (
        "import sys, churnsense.api.main\n"
        "print([m for m in sys.modules if m.startswith('churnsense.saas_')])"
    )
    ran = subprocess.run(
        [sys.executable, "-c", code], capture_output=True, text=True, check=True, cwd=PROJECT_ROOT
    )
    shapes = ["saas_site", "saas_site.forecast_schemas", "saas_site.schemas"]
    assert ran.stdout.strip() == str([f"churnsense.{name}" for name in shapes])


def test_no_data_file_lies_among_the_sources_the_image_takes():
    """``src/`` goes into the image whole: it holds the generator, never what it wrote."""
    kept = {
        path.suffix
        for path in SOURCE.rglob("*")
        if path.is_file() and "__pycache__" not in path.parts
    }
    assert kept == {".py"}
