"""The local workflow preview's storage: one SQLite file, outside the project's tracked files.

**Local preview state only.** The Retention Action Center (M3) and Outcomes &
Experiments (M4) keep their tasks, audit events, outcomes, experiments,
assignments, task-outcome links and the simulated date here, so they survive a
reload and an API restart. The Data Hub (M1) stays stateless and the Workbench
(M2) keeps generating its synthetic accounts; neither reads or writes this file.

**Where.** ``CHURNSENSE_V2_WORKFLOW_DB`` names the file; without it the file is
``.local/v2-workflow/workflow.sqlite3`` under the project's root. ``.local/`` is
ignored by git and left out of the Docker build context (``.dockerignore`` lets
back in an allowlist that does not name it).

**Whose.** A file must be this application's before anything is written to it.
``APPLICATION_ID`` is stamped into the SQLite header, and an existing file is
first read through a read-only connection: one stamped by another application,
one holding tables of its own, or one from a newer schema is refused before any
setting (write-ahead logging included) or permission is applied, so its bytes
stay exactly as they were. A file from before the stamp is accepted only if it
holds exactly the version 1 tables.

**Private.** The file is owner-only (0600) and so is its folder (0700) where the
platform supports it. A missing folder is created 0700; the default folder is
narrowed to 0700 if it is wider; any other folder that other users can open is
refused rather than changed, since it is the reader's own. An existing file is
narrowed to 0600, never widened; SQLite's side files (``-wal``, ``-shm``) are kept
at exactly 0600 before every connection, so one created while the file was
read-only cannot keep the preview from writing once it is writable again. A path,
folder or side file that is a symbolic link is refused, never followed, and
permissions are changed through a descriptor opened without following links.

**How.** Python's own ``sqlite3``: no server, no extra dependency, nothing in the
cloud. Every connection turns foreign keys on, uses write-ahead logging and waits
at most ``BUSY_TIMEOUT_MS`` for another writer: a request is answered quickly,
never held. A change runs in one ``BEGIN IMMEDIATE`` transaction - a task and its
audit event are written together or not at all, and two writers never
interleave. A request's connection opens the file read-write but never creates
it, so a file removed under a running preview is reported, not silently
replaced. Records are kept as the contract models' own JSON and validated again
on every read, so a row that no longer satisfies its contract is an error, never
shown.

**Failures are reported, never leaked.** A locked file raises ``StorageBusy`` and
any other SQLite failure (a damaged file, a read or write error) raises
``StoreError``; the API answers both with a 503 and a stable code, and neither the
response nor the message names a path or a value from the file. A failed change
is rolled back whole. A constraint violation stays ``sqlite3.IntegrityError``, for
the service to answer as a conflict.

**Versioned.** ``PRAGMA user_version`` holds the schema version; ``MIGRATIONS``
bring an older file up to date in one transaction, and a file from a newer
version is refused. Recorded facts - audit events, outcomes, experiment
versions, assignments, links - are append-only: triggers refuse an update or a
delete. What was wrong or unknown in an outcome is put right by a further record
(``outcome_corrections``), never by a change of the first. Only ``reset`` (``scripts/v2_workflow_reset.py``, explicit confirmation)
removes them, by dropping and recreating every table inside one transaction.
"""

from __future__ import annotations

import contextlib
import glob
import os
import sqlite3
import stat
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Final, TypeVar

from churnsense.config import PROJECT_ROOT

#: The environment variable naming the database file.
DB_ENV: Final = "CHURNSENSE_V2_WORKFLOW_DB"
DEFAULT_DB_PATH: Final = PROJECT_ROOT / ".local" / "v2-workflow" / "workflow.sqlite3"
#: How long a connection waits for another writer before the request is answered "busy".
BUSY_TIMEOUT_MS: Final = 2_000


@dataclass(frozen=True, slots=True)
class StoreProfile:
    """How every connection to a file is set up: the local preview's, or a public visitor's.

    ``max_page_count`` None is the local preview's profile, exactly as it always was:
    write-ahead logging, ``synchronous = NORMAL`` and SQLite's own size limit.

    A number is a public visitor's workspace (``churnsense.workspace.public_sessions``):
    pages of exactly ``PUBLIC_PAGE_SIZE`` bytes, a rollback journal (``journal_mode =
    DELETE``, no -wal or -shm file to bound), at most that many pages, dirty pages never
    spilled into the journal before the commit (``cache_spill = OFF``), a bounded page
    cache, temporary tables and indices in memory rather than in a file outside the
    workspace (``temp_store = MEMORY``) and no memory-mapped I/O. Every connection
    applies all of it and reads each value back: a setting SQLite did not take refuses
    the connection, it is never assumed.
    """

    max_page_count: int | None = None

    def __post_init__(self) -> None:
        if self.max_page_count is not None and (
            isinstance(self.max_page_count, bool)
            or not isinstance(self.max_page_count, int)
            or self.max_page_count < 1
        ):
            raise ValueError("max_page_count must be a whole number of at least 1, or None")

    @property
    def public(self) -> bool:
        return self.max_page_count is not None


#: The local preview's profile: write-ahead logging, as before public workspaces existed.
LOCAL_PROFILE: Final = StoreProfile()
#: A public workspace's page cache, in KiB (``PRAGMA cache_size`` takes a negative KiB count).
PUBLIC_CACHE_KIB: Final = 512
#: A public workspace database's page size in bytes: with ``max_page_count`` it bounds the file.
PUBLIC_PAGE_SIZE: Final = 4096


def public_profile(max_pages: int) -> StoreProfile:
    """The profile of a public visitor's workspace database, capped at ``max_pages`` pages."""
    return StoreProfile(max_page_count=max_pages)


SCHEMA_VERSION: Final = 5
#: ``PRAGMA application_id`` of a workflow database: "CSWF", ChurnSense workflow.
APPLICATION_ID: Final = 0x43535746

#: ``workspace_meta`` keys of the simulated clock (``workflow.SimulatedClock``).
SIMULATED_DATE_KEY: Final = "simulated_date"
CLOCK_LAST_KEY: Final = "clock_last_stamp"
#: Where the simulated date came from: absent for the scenario's own date, ``CLOCK_FROM_V1``
#: for one carried over from a version 1 file's machine-clock offset.
CLOCK_ORIGIN_KEY: Final = "clock_origin"
CLOCK_FROM_V1: Final = "migrated_from_v1"
_LEGACY_OFFSET_KEY: Final = "clock_offset_seconds"

T = TypeVar("T")

_TABLES: Final = (
    "task_outcome_links",
    "assignments",
    "experiments",
    "outcome_corrections",
    "outcomes",
    "task_events",
    "tasks",
    "workspace_meta",
)

#: Rows of these tables are facts once written: no update, no delete. Version 1's are its
#: own list: its schema below is history, and a table added since is not in it.
_V1_APPEND_ONLY: Final = (
    "task_events",
    "outcomes",
    "experiments",
    "assignments",
    "task_outcome_links",
)
_APPEND_ONLY: Final = (*_V1_APPEND_ONLY, "outcome_corrections")


def _refuse_changes(table: str) -> str:
    return f"""
CREATE TRIGGER {table}_no_update BEFORE UPDATE ON {table}
BEGIN SELECT RAISE(ABORT, '{table} rows are append-only'); END;
CREATE TRIGGER {table}_no_delete BEFORE DELETE ON {table}
BEGIN SELECT RAISE(ABORT, '{table} rows are append-only'); END;
"""


_SCHEMA_V1: Final = """
CREATE TABLE workspace_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE tasks (
    task_id     TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL,
    playbook_id TEXT NOT NULL,
    status      TEXT NOT NULL CHECK (status IN
        ('proposed', 'approved', 'in_progress', 'completed', 'dismissed', 'cancelled')),
    assignee_id TEXT,
    due_date    TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    record      TEXT NOT NULL
);
-- One open task per account and playbook: proposing it again is a duplicate.
CREATE UNIQUE INDEX tasks_one_open_per_account_playbook ON tasks (account_id, playbook_id)
    WHERE status IN ('proposed', 'approved', 'in_progress');
CREATE INDEX tasks_by_status ON tasks (status);
CREATE TABLE task_events (
    event_id TEXT PRIMARY KEY,
    task_id  TEXT NOT NULL REFERENCES tasks (task_id) ON DELETE RESTRICT,
    sequence INTEGER NOT NULL CHECK (sequence >= 1),
    record   TEXT NOT NULL,
    UNIQUE (task_id, sequence)
);
CREATE TABLE outcomes (
    outcome_id    TEXT PRIMARY KEY,
    account_id    TEXT NOT NULL,
    window_start  TEXT NOT NULL,
    window_end    TEXT NOT NULL,
    source_system TEXT NOT NULL,
    recorded_at   TEXT NOT NULL,
    record        TEXT NOT NULL,
    UNIQUE (account_id, window_start, window_end)
);
CREATE TABLE experiments (
    experiment_id TEXT NOT NULL,
    version       INTEGER NOT NULL CHECK (version >= 1),
    created_at    TEXT NOT NULL,
    record        TEXT NOT NULL,
    PRIMARY KEY (experiment_id, version)
);
CREATE TABLE assignments (
    assignment_id      TEXT PRIMARY KEY,
    experiment_id      TEXT NOT NULL,
    experiment_version INTEGER NOT NULL,
    account_id         TEXT NOT NULL,
    arm                TEXT NOT NULL CHECK (arm IN ('control', 'treatment')),
    assigned_at        TEXT NOT NULL,
    record             TEXT NOT NULL,
    UNIQUE (experiment_id, experiment_version, account_id),
    FOREIGN KEY (experiment_id, experiment_version)
        REFERENCES experiments (experiment_id, version) ON DELETE RESTRICT
);
CREATE TABLE task_outcome_links (
    association_id TEXT PRIMARY KEY,
    task_id        TEXT NOT NULL REFERENCES tasks (task_id) ON DELETE RESTRICT,
    outcome_id     TEXT NOT NULL REFERENCES outcomes (outcome_id) ON DELETE RESTRICT,
    created_at     TEXT NOT NULL,
    record         TEXT NOT NULL,
    UNIQUE (task_id, outcome_id)
);
""" + "".join(_refuse_changes(table) for table in _V1_APPEND_ONLY)

#: The tables a version 1 file holds: the only shape accepted without the application stamp.
_V1_TABLES: Final = frozenset(_TABLES) - {"outcome_corrections"}

#: The clock of the one migration that needs "now": version 1 derived its date from the machine's.
Now = Callable[[], datetime]


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _has_records(connection: sqlite3.Connection) -> bool:
    return any(
        connection.execute(f"SELECT EXISTS (SELECT 1 FROM {table})").fetchone()[0]
        for table in ("tasks", "outcomes", "experiments")
    )


def _v2_keep_the_simulated_date(connection: sqlite3.Connection, now: Now) -> None:
    """Version 2 keeps the simulated date in the file instead of deriving it from the machine's.

    A version 1 file's date was the machine's UTC time plus ``clock_offset_seconds``.
    That effective date and time are written down as they stand at the migration, so
    the preview opens on the very day it showed before, and from then on only the
    reviewer moves it; the file also notes that its date was carried over
    (``CLOCK_ORIGIN_KEY``), so the preview can say why its evidence may already be
    stale. The date is never rewritten to make evidence fresh: only the confirmed
    reset brings the scenario's date back. A file that holds nothing yet gets no
    date: the scenario gives it one.
    """
    row = connection.execute(
        "SELECT value FROM workspace_meta WHERE key = ?", (_LEGACY_OFFSET_KEY,)
    ).fetchone()
    if row is not None or _has_records(connection):
        offset = int(row[0]) if row is not None else 0
        effective = (now() + timedelta(seconds=offset)).astimezone(UTC)
        connection.executemany(
            "INSERT INTO workspace_meta (key, value) VALUES (?, ?)",
            (
                (SIMULATED_DATE_KEY, effective.date().isoformat()),
                (CLOCK_LAST_KEY, effective.isoformat()),
                (CLOCK_ORIGIN_KEY, CLOCK_FROM_V1),
            ),
        )
    connection.execute("DELETE FROM workspace_meta WHERE key = ?", (_LEGACY_OFFSET_KEY,))


#: Version 3: how a call went. A try is one more event, whose record says it; the task keeps
#: the day of its next call beside its due date, and only while it is in progress. Old rows
#: are left as they are: no day, and no result read out of an old note.
_V3_NEXT_CALL: Final = """
ALTER TABLE tasks ADD COLUMN next_call_on TEXT
    CHECK (next_call_on IS NULL OR status = 'in_progress');
"""

#: Version 4: the next call after a talk is a task of its own and names the task it follows.
#: Old rows follow nothing.
_V4_FOLLOWS: Final = """
ALTER TABLE tasks ADD COLUMN follows TEXT REFERENCES tasks (task_id) ON DELETE RESTRICT;
CREATE INDEX tasks_by_follows ON tasks (follows) WHERE follows IS NOT NULL;
"""

#: Version 5: a recorded outcome can be corrected. The correction is a record of its own that
#: names the outcome; the last one counts, and the outcome's own row stays as it was written.
_V5_CORRECTIONS: Final = """
CREATE TABLE outcome_corrections (
    correction_id TEXT PRIMARY KEY,
    outcome_id    TEXT NOT NULL REFERENCES outcomes (outcome_id) ON DELETE RESTRICT,
    sequence      INTEGER NOT NULL CHECK (sequence >= 1),
    source_system TEXT NOT NULL,
    recorded_at   TEXT NOT NULL,
    record        TEXT NOT NULL,
    UNIQUE (outcome_id, sequence)
);
""" + _refuse_changes("outcome_corrections")

Migration = str | Callable[[sqlite3.Connection, Now], None]

#: ``MIGRATIONS[n]`` brings a file at version ``n`` to ``n + 1``.
MIGRATIONS: Final[tuple[Migration, ...]] = (
    _SCHEMA_V1,
    _v2_keep_the_simulated_date,
    _V3_NEXT_CALL,
    _V4_FOLLOWS,
    _V5_CORRECTIONS,
)
assert len(MIGRATIONS) == SCHEMA_VERSION


#: Why a copy with no task, outcome or experiment is never restored: it holds nothing to
#: put back, and the preview would seed the demo scenario into it on its next start.
NO_WORKFLOW_DATA: Final = "the copy holds no workflow data (no task, outcome or experiment)"


class StoreError(RuntimeError):
    """The database file cannot be used: not this application's, newer, damaged, unreadable."""


class StorageBusy(StoreError):
    """Another connection held the file's lock for longer than ``BUSY_TIMEOUT_MS``."""


class StorageFull(StoreError):
    """The file reached its page cap, or its file system is full: the change was rolled back."""


#: SQLite's primary result codes for a lock held elsewhere.
_BUSY_CODES: Final = frozenset({sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED})


@contextmanager
def _reported() -> Iterator[None]:
    """SQLite's own failures as ``StorageBusy`` or ``StoreError``, naming no path and no value.

    A constraint violation stays an ``IntegrityError`` (the service answers it as a
    conflict) and a programming error stays what it is: a bug, not storage.
    """
    try:
        yield
    except (sqlite3.IntegrityError, sqlite3.ProgrammingError):
        raise
    except sqlite3.Error as error:
        code = getattr(error, "sqlite_errorcode", None)
        name = getattr(error, "sqlite_errorname", None) or type(error).__name__
        if code is not None and code & 0xFF in _BUSY_CODES:
            raise StorageBusy(
                f"the workflow database is locked by another connection ({name})"
            ) from None
        if code is not None and code & 0xFF == sqlite3.SQLITE_FULL:
            raise StorageFull(f"the workflow database is full ({name})") from None
        raise StoreError(f"the workflow database cannot be used ({name})") from None


def configured_path(environ: dict[str, str] | os._Environ[str] | None = None) -> Path:
    """The database file: ``CHURNSENSE_V2_WORKFLOW_DB`` if set and not empty, else the default."""
    value = (os.environ if environ is None else environ).get(DB_ENV, "")
    return Path(value).expanduser() if value.strip() else DEFAULT_DB_PATH


_POSIX: Final = os.name == "posix" and hasattr(os, "fchmod")
_NOFOLLOW: Final = getattr(os, "O_NOFOLLOW", 0)
_CLOEXEC: Final = getattr(os, "O_CLOEXEC", 0)
_DIRECTORY: Final = getattr(os, "O_DIRECTORY", 0)


def _private_folder(folder: Path) -> None:
    """The file's folder, owner-only: created 0700, the default one narrowed, any other checked."""
    if folder.is_symlink():
        raise StoreError("the workflow database's folder is a symbolic link; it is not followed")
    if not folder.exists():
        folder.parent.mkdir(parents=True, exist_ok=True)
        with contextlib.suppress(FileExistsError):
            folder.mkdir(mode=0o700)
    try:
        fd = os.open(folder, os.O_RDONLY | _DIRECTORY | _NOFOLLOW | _CLOEXEC)
    except OSError as error:
        raise StoreError("the workflow database's folder cannot be opened as a folder") from error
    try:
        info = os.fstat(fd)
        if not stat.S_ISDIR(info.st_mode):
            raise StoreError("the workflow database's folder is not a folder")
        if not _POSIX or not stat.S_IMODE(info.st_mode) & 0o077:
            return
        if info.st_uid != os.getuid():
            raise StoreError("the workflow database's folder belongs to another user")
        if folder.absolute() != DEFAULT_DB_PATH.parent:
            raise StoreError(
                "the workflow database's folder can be opened by other users; keep the file in "
                "a folder only you can open (mode 0700)"
            )
        os.fchmod(fd, 0o700)
    finally:
        os.close(fd)


def _open_regular(path: Path) -> int:
    """A descriptor of ``path``, opened without following a link; refused unless a regular file."""
    fd = os.open(path, os.O_RDONLY | _NOFOLLOW | _CLOEXEC)
    if not stat.S_ISREG(os.fstat(fd).st_mode):
        os.close(fd)
        raise StoreError("a workflow database path is not a regular file")
    return fd


def _narrow(path: Path) -> None:
    """Remove every permission beyond owner read and write (never widens); a missing file is fine."""
    try:
        fd = _open_regular(path)
    except FileNotFoundError:
        return
    except OSError as error:  # ELOOP: a link swapped in after the check
        raise StoreError("a workflow database path cannot be opened as a file") from error
    try:
        if _POSIX and stat.S_IMODE(os.fstat(fd).st_mode) & 0o077:
            os.fchmod(fd, 0o600)
    finally:
        os.close(fd)


def _side_files(path: Path) -> tuple[Path, Path]:
    return path.with_name(path.name + "-wal"), path.with_name(path.name + "-shm")


def _side_files_owner_only(path: Path) -> None:
    """The -wal and -shm files exactly 0600: never wider, and never left read-only.

    SQLite gives a side file the database's permissions when it creates one, so a
    side file made while the database was read-only stays read-only after the
    database is writable again, and every write would fail. These are SQLite's own
    working files, so they are set back to owner read and write; the database file
    itself is only ever narrowed, so one made read-only on purpose stays so.
    """
    for side in _side_files(path):
        try:
            info = os.lstat(side)
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode):
            raise StoreError("a workflow database path is a symbolic link; it is not followed")
        if not _POSIX or stat.S_IMODE(info.st_mode) == 0o600:
            continue
        try:
            fd = _open_regular(side)
        except FileNotFoundError:
            continue
        except OSError as error:
            raise StoreError("a workflow database path cannot be opened as a file") from error
        try:
            if os.fstat(fd).st_uid == os.getuid():
                os.fchmod(fd, 0o600)
        finally:
            os.close(fd)


def _no_links(path: Path, *, journal: bool = False) -> None:
    """Refuse a database, -wal or -shm path that is a link; with ``journal``, a -journal too.

    A public workspace (``StoreProfile``) keeps a rollback journal: SQLite would write it
    through a link, or read one planted there as a hot journal to roll back from.
    """
    extra = (path.with_name(path.name + "-journal"),) if journal else ()
    for candidate in (path, *_side_files(path), *extra):
        if candidate.is_symlink():
            raise StoreError("a workflow database path is a symbolic link; it is not followed")


def _uri(path: Path, mode: str) -> str:
    return f"{path.absolute().as_uri()}?mode={mode}"


@dataclass(frozen=True, slots=True)
class Identity:
    """What an existing file is, read without changing it."""

    schema_version: int
    stamped: bool


def _identify(connection: sqlite3.Connection) -> Identity:
    """This application's file at a version this code reads, or ``StoreError`` saying it is not.

    Reads the header and the names of the schema's objects only: it never writes.
    """
    application = int(connection.execute("PRAGMA application_id").fetchone()[0])
    version = int(connection.execute("PRAGMA user_version").fetchone()[0])
    if application == APPLICATION_ID:
        if version > SCHEMA_VERSION:
            raise StoreError(
                f"the workflow database has schema version {version}, newer than this code's "
                f"{SCHEMA_VERSION}; it is not changed"
            )
        if version < 1:
            raise StoreError("the workflow database's header is inconsistent; it is not changed")
        return Identity(version, stamped=True)
    if application != 0:
        raise StoreError("the file belongs to another application; it is not changed")
    objects = connection.execute(
        "SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'"
    ).fetchall()
    if version == 0 and not objects:
        return Identity(0, stamped=False)  # a new, empty file
    tables = {name for kind, name in objects if kind == "table"}
    if version == 1 and tables == _V1_TABLES:
        return Identity(1, stamped=False)  # written by version 1, before the stamp
    if version > SCHEMA_VERSION:
        raise StoreError(
            f"the file has schema version {version}, newer than this code's {SCHEMA_VERSION}, "
            "and no workflow stamp; it is not changed"
        )
    raise StoreError("the file is not a workflow database; it is not changed")


@contextmanager
def _read_only(path: Path, *, live: bool = False) -> Iterator[sqlite3.Connection]:
    """A read-only connection to ``path``.

    With no journal beside it, the file alone is the whole database: ``immutable`` reads
    it without creating the -wal and -shm files a read-only connection would otherwise
    leave. With one (a preview is running), the plain read-only connection reads its
    changes too. ``live`` never reads immutably: for a copy, which must hold one
    consistent state even if a preview starts writing between that check and the read
    (an immutable reader takes no lock and assumes no change).
    """
    _no_links(path)
    if not path.exists():
        raise StoreError("there is no workflow database file at the configured path")
    if not path.is_file():
        raise StoreError("the workflow database path is not a regular file")
    hot = live or any(path.with_name(path.name + side).exists() for side in ("-wal", "-journal"))
    uri = _uri(path, "ro") + ("" if hot else "&immutable=1")
    with _reported(), contextlib.closing(sqlite3.connect(uri, uri=True)) as c:
        c.execute(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}")
        yield c


def inspect(path: Path) -> Identity:
    """Identify an existing file through a read-only connection: nothing in it is changed."""
    with _read_only(path) as connection:
        return _identify(connection)


@dataclass(frozen=True, slots=True)
class Holdings:
    """How many records a file holds, counted through a read-only connection: everything a
    reset drops."""

    header: Identity  # what the file is (schema version, stamp), read from its header
    tasks: int
    events: int  # the tasks' audit history
    outcomes: int
    experiments: int
    experiment_versions: int
    assignments: int
    links: int  # outcomes linked to tasks
    corrections: int = 0  # of recorded outcomes: none before version 5

    @property
    def empty(self) -> bool:
        """No task, outcome or experiment: nothing a person made, nothing to put back."""
        return self.tasks == self.outcomes == self.experiments == 0

    def describe(self) -> str:
        return (
            f"{self.tasks} task(s) with {self.events} audit event(s), {self.outcomes} outcome(s) "
            f"with {self.corrections} correction(s), {self.experiments} experiment(s) in {self.experiment_versions} version(s), "
            f"{self.assignments} assignment(s), {self.links} task-outcome link(s)"
        )


_COUNTS: Final = (
    "SELECT COUNT(*) FROM tasks",
    "SELECT COUNT(*) FROM task_events",
    "SELECT COUNT(*) FROM outcomes",
    "SELECT COUNT(DISTINCT experiment_id) FROM experiments",
    "SELECT COUNT(*) FROM experiments",
    "SELECT COUNT(*) FROM assignments",
    "SELECT COUNT(*) FROM task_outcome_links",
)
#: The version whose schema has the corrections: an older file is counted as it is.
_CORRECTIONS_SINCE: Final = 5


def _holdings(connection: sqlite3.Connection) -> Holdings:
    identity = _identify(connection)
    if identity.schema_version == 0:
        return Holdings(identity, 0, 0, 0, 0, 0, 0, 0)
    counting = list(_COUNTS)
    if identity.schema_version >= _CORRECTIONS_SINCE:
        counting.append("SELECT COUNT(*) FROM outcome_corrections")
    counts = (int(connection.execute(sql).fetchone()[0]) for sql in counting)
    return Holdings(identity, *counts)


def holdings(path: Path) -> Holdings:
    """Identify an existing file and count its records, read-only: never migrated, never changed."""
    with _read_only(path) as connection:
        connection.execute("BEGIN")
        try:
            return _holdings(connection)
        finally:
            _rollback(connection)


#: Copies sit in this folder beside the file, owner-only like the file's own folder.
BACKUP_FOLDER: Final = "backups"


def backup_folder(path: Path) -> Path:
    return path.parent / BACKUP_FOLDER


def backups(path: Path) -> list[Path]:
    """The copies kept for ``path``, newest first (their names sort by the time in them)."""
    folder = backup_folder(path)
    if folder.is_symlink() or not folder.is_dir():
        return []
    pattern = f"{glob.escape(path.stem)}-*{glob.escape(path.suffix)}"
    found = (c for c in folder.glob(pattern) if c.is_file() and not c.is_symlink())
    return sorted(found, reverse=True)


@dataclass(frozen=True, slots=True)
class BackupUsage:
    """The kept copies of a file: how many, and the disk space they take together."""

    copies: int
    size_bytes: int

    def describe(self) -> str:
        return (
            f"{self.copies} kept {'copy' if self.copies == 1 else 'copies'}, "
            f"{self.size_bytes / 1_000_000:.1f} MB"
        )


def backup_usage(path: Path) -> BackupUsage:
    """Every copy is kept until a person deletes it: nothing here removes one. This says how
    much they take, so the scripts can say so after each new copy."""
    kept = backups(path)
    return BackupUsage(len(kept), sum(copy.stat().st_size for copy in kept))


def _stamp(now: Now) -> str:
    return now().strftime("%Y%m%dT%H%M%S%fZ")


def _new_private_file(target: Path) -> None:
    """``target`` created empty and owner-only; never an existing file, never through a link."""
    try:
        fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY | _NOFOLLOW | _CLOEXEC, 0o600)
    except OSError as error:
        raise StoreError("a copy of the workflow database cannot be created") from error
    os.close(fd)


def _remove(path: Path) -> None:
    for candidate in (path, *_side_files(path), path.with_name(path.name + "-journal")):
        with contextlib.suppress(OSError):
            candidate.unlink()


def _whole(path: Path) -> Holdings:
    """What a written copy holds, after SQLite's integrity check of it."""
    with _read_only(path, live=True) as connection:
        if connection.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise StoreError("a copy of the workflow database failed SQLite's integrity check")
        return _holdings(connection)


def backup(path: Path, *, now: Now = _utc_now) -> tuple[Path, Holdings]:
    """Copy the file, as it stands, into a new owner-only file beside it; return the copy and
    what it holds.

    The source is read through a read-only connection, never immutably and never
    migrated, so a version 1 file is kept as version 1. SQLite's online backup copies one
    consistent state even while the preview writes. The copy is then checked on its own
    (``integrity_check``, the same identity, the same records as the source in that
    state); a copy that fails any check is removed and ``StoreError`` raised, so a copy
    that exists is a whole one. Nothing is created unless the file is there to be copied.
    """
    _no_links(path)
    if not path.is_file():
        raise StoreError("there is no workflow database file at the configured path")
    folder = backup_folder(path)
    _private_folder(folder)
    target = folder / f"{path.stem}-{_stamp(now)}{path.suffix}"
    _new_private_file(target)
    try:
        with _read_only(path, live=True) as source:
            source.execute("BEGIN")  # one state for the counts and the copy
            try:
                held = _holdings(source)
                with (
                    _reported(),
                    contextlib.closing(sqlite3.connect(_uri(target, "rw"), uri=True)) as copy,
                ):
                    source.backup(copy)
                    copy.execute("PRAGMA journal_mode = DELETE")
            finally:
                _rollback(source)
        if _whole(target) != held:
            raise StoreError("the copy of the workflow database does not hold what the file holds")
    except BaseException:
        _remove(target)
        raise
    finally:
        _side_files_owner_only(path)  # a read-only reader of a live file may have made them
    return target, held


def restore(copy: Path, path: Path, *, now: Now = _utc_now) -> tuple[Path | None, Holdings]:
    """Put a kept copy back as the file at ``path``, after keeping the file's current state.

    1. The copy is read once, in one snapshot: SQLite's integrity check, its identity (a
       workflow database this code reads, with its schema: an empty or new file holds no
       workflow and is refused, as is another application's file) and its records, which
       are copied into a staging file in the backup folder.
    2. The staging file is migrated there (a version 1 copy gets the current schema, its
       date carried over as the preview's start would) and checked again, so the preview
       never sees a file it would refuse.
    3. Only then, under one write lock on the current file (``BEGIN IMMEDIATE``), is the
       current file identified and copied (``backup``), its tables rebuilt and the staging
       file's records written into them, and the transaction committed: a preview that
       writes meanwhile waits, so no write lands between the copy and the replacement,
       and a restore never loses what it replaces. A missing current file has nothing to
       keep and is created; a current file that is not a workflow database (damaged,
       another application's) is refused and left as it is: move it aside by hand first.
    4. The result is checked against the staging file. The staging file is always removed.

    The copy's records come back exactly as they were, with their own dates: a stale copy
    stays stale. Returns the copy of the replaced state (``None`` when there was no file)
    and what the restored file holds.
    """
    path = path.absolute()
    copy = copy.absolute()
    if copy.resolve() in {c.resolve() for c in (path, *_side_files(path))}:
        raise StoreError("the copy is the workflow database itself; nothing was changed")
    folder = backup_folder(path)
    _private_folder(folder)
    staging = folder / f".{path.stem}-restoring-{_stamp(now)}.tmp"
    _new_private_file(staging)
    try:
        with _read_only(copy, live=True) as source:
            source.execute("BEGIN")  # one state for every check and the copy
            try:
                if source.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                    raise StoreError(
                        "the copy failed SQLite's integrity check; nothing was changed"
                    )
                held = _holdings(source)  # another application's file is refused here
                if held.header.schema_version < 1 or held.empty:
                    raise StoreError(NO_WORKFLOW_DATA + "; nothing was changed")
                with (
                    _reported(),
                    contextlib.closing(sqlite3.connect(_uri(staging, "rw"), uri=True)) as staged,
                ):
                    source.backup(staged)
            finally:
                _rollback(source)
        Store(staging, now=now)  # migrated here, never where the preview reads
        restored = _whole(staging)
        if (
            restored.tasks,
            restored.events,
            restored.outcomes,
            restored.experiment_versions,
            restored.assignments,
            restored.links,
            restored.corrections,
        ) != (
            held.tasks,
            held.events,
            held.outcomes,
            held.experiment_versions,
            held.assignments,
            held.links,
            held.corrections,
        ):
            raise StoreError(
                "the staged copy does not hold what the copy holds; nothing was changed"
            )
        existing = path.exists() or path.is_symlink()
        if not existing:
            Store(path, now=now)  # created owner-only and migrated, with nothing to keep
        kept = _replace(path, staging, keep=existing, now=now)
        _narrow(path)
        if _whole(path) != restored:
            raise StoreError(
                "the restored file does not hold what the copy holds; the replaced state is kept"
            )
        _side_files_owner_only(path)
        return kept, restored
    finally:
        _remove(staging)


def _rebuild(
    connection: sqlite3.Connection, seed: Callable[[sqlite3.Connection], None] | None
) -> None:
    """Drop every table, recreate the schema and run ``seed``, in the caller's transaction."""
    for table in _APPEND_ONLY:
        connection.execute(f"DROP TRIGGER IF EXISTS {table}_no_update")
        connection.execute(f"DROP TRIGGER IF EXISTS {table}_no_delete")
    for table in _TABLES:
        connection.execute(f"DROP TABLE IF EXISTS {table}")
    for migration in MIGRATIONS:
        _apply(connection, migration, _utc_now)
    connection.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
    connection.execute(f"PRAGMA application_id = {APPLICATION_ID}")
    if seed is not None:
        seed(connection)


def _copy_rows(staging: Path) -> Callable[[sqlite3.Connection], None]:
    """A ``seed`` that writes every record of ``staging`` (same schema version) as it stands,
    each with its own ``rowid``: the order records were written in is kept (outcomes are
    read back in that order)."""

    def seed(connection: sqlite3.Connection) -> None:
        with _read_only(staging, live=True) as source:
            source.execute("BEGIN")
            try:
                for table in reversed(_TABLES):  # parents first
                    rows = source.execute(f"SELECT rowid, * FROM {table} ORDER BY rowid")
                    columns = ", ".join(f'"{d[0]}"' for d in rows.description)
                    holes = ", ".join("?" * len(rows.description))
                    connection.executemany(
                        f"INSERT INTO {table} ({columns}) VALUES ({holes})", rows
                    )
            finally:
                _rollback(source)

    return seed


def _replace(path: Path, staging: Path, *, keep: bool, now: Now) -> Path | None:
    """Under one write lock on ``path``: identify it, keep a copy (``keep``), then put
    ``staging``'s records in its place. Returns the copy. If anything fails, nothing of
    ``path`` is changed: the transaction is rolled back."""
    _no_links(path)
    with (
        _reported(),
        contextlib.closing(
            sqlite3.connect(
                _uri(path, "rw"),
                uri=True,
                timeout=BUSY_TIMEOUT_MS / 1000,
                isolation_level=None,
            )
        ) as connection,
    ):
        connection.execute(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}")
        # Foreign keys cannot be switched inside a transaction; every table is rebuilt anyway.
        connection.execute("PRAGMA foreign_keys = OFF")
        connection.execute("BEGIN IMMEDIATE")
        try:
            _identify(connection)  # this application's file, under the write lock
            kept = backup(path, now=now)[0] if keep else None
            _rebuild(connection, _copy_rows(staging))
            connection.execute("COMMIT")
        except BaseException:
            _rollback(connection)
            raise
    _side_files_owner_only(path)
    return kept


class Store:
    """One SQLite file. Each call opens its own connection, so the store is safe across threads.

    Opening it creates a missing file owner-only, identifies an existing one
    read-only (refusing it, unchanged, unless it is this application's), narrows
    its permissions and only then migrates it. ``profile`` sets up every connection,
    the first one included (``StoreProfile``): the local preview's unless stated.
    """

    #: Whether everybody reads this one (``SharedCopy``), or it is one workspace's own.
    shared: bool = False
    #: Run on every connection once it is set up, outside any transaction: what the workflow
    #: reads beside the workspace's own tables (``accounts.AccountSet.prepare``).
    prepare: Callable[[sqlite3.Connection], None] | None = None

    def __init__(
        self, path: Path, *, now: Now = _utc_now, profile: StoreProfile = LOCAL_PROFILE
    ) -> None:
        self.path = Path(path)
        self.profile = profile
        self._settled = False  # until migrated, the file may still be new or an older version
        _private_folder(self.path.parent)
        _no_links(self.path, journal=profile.public)
        with contextlib.suppress(FileExistsError):
            os.close(
                os.open(
                    self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY | _NOFOLLOW | _CLOEXEC, 0o600
                )
            )
        inspect(self.path)  # read-only: refused before any setting or permission is applied
        _narrow(self.path)
        with self.connection() as connection:
            self._migrate(connection, now)
        self._settled = True
        _side_files_owner_only(self.path)

    def _connect(self) -> sqlite3.Connection:
        """A connection to this application's file, identified before any setting is applied.

        The file can be replaced while the preview runs (another program, a restore from a
        backup). So every connection checks again, on the very file it opened, that it is
        still this application's file, before write-ahead logging or anything else that
        writes: another file put in its place is refused and left as it was.
        """
        _no_links(self.path, journal=self.profile.public)
        try:
            _side_files_owner_only(self.path)
        except OSError as error:
            raise StoreError("a workflow database path cannot be opened as a file") from error
        # mode=rw: a request never creates the file; only the constructor does, owner-only.
        connection = sqlite3.connect(
            _uri(self.path, "rw"),
            uri=True,
            timeout=BUSY_TIMEOUT_MS / 1000,
            isolation_level=None,  # transactions are explicit: BEGIN IMMEDIATE ... COMMIT
            check_same_thread=True,
        )
        try:
            connection.execute(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}")
            identity = _identify(connection)  # reads the header only
            if self._settled and not identity.stamped:
                raise StoreError("the file is not a workflow database; it is not changed")
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            if self.profile.max_page_count is None:
                connection.execute("PRAGMA journal_mode = WAL")
                connection.execute("PRAGMA synchronous = NORMAL")
            else:
                _bound(connection, self.profile.max_page_count)
            if self.prepare is not None:
                self.prepare(connection)
        except BaseException:
            connection.close()
            raise
        return connection

    def _migrate(self, connection: sqlite3.Connection, now: Now) -> None:
        connection.execute("BEGIN IMMEDIATE")
        try:
            version = _identify(connection).schema_version  # again, under the write lock
            for target in range(version, SCHEMA_VERSION):
                _apply(connection, MIGRATIONS[target], now)
                connection.execute(f"PRAGMA user_version = {target + 1}")
            connection.execute(f"PRAGMA application_id = {APPLICATION_ID}")
            connection.execute("COMMIT")
        except BaseException:
            _rollback(connection)
            raise

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        with _reported():
            connection = self._connect()
            try:
                yield connection
            finally:
                connection.close()

    def read(self, work: Callable[[sqlite3.Connection], T]) -> T:
        """``work`` on a consistent snapshot (one read transaction)."""
        with self.connection() as connection:
            connection.execute("BEGIN")
            try:
                return work(connection)
            finally:
                _rollback(connection)

    def write(self, work: Callable[[sqlite3.Connection], T]) -> T:
        """``work`` in one ``BEGIN IMMEDIATE`` transaction: all of it is kept, or none."""
        with self.connection() as connection:
            connection.execute("BEGIN IMMEDIATE")
            try:
                result = work(connection)
                connection.execute("COMMIT")
            except BaseException:
                _rollback(connection)
                raise
            return result

    def schema_version(self) -> int:
        with self.connection() as connection:
            return int(connection.execute("PRAGMA user_version").fetchone()[0])

    def reset[T](
        self,
        seed: Callable[[sqlite3.Connection], None] | None = None,
        *,
        keep: Callable[[], T] | None = None,
    ) -> T | None:
        """Drop every table, recreate the schema and run ``seed``, in one transaction.

        ``keep`` (the confirmed reset's copy, ``backup``) runs first, under the write
        lock: readers still read, so it copies the file, but no one can write between the
        copy and the drop, so the copy holds exactly what the reset drops. If it raises,
        nothing is dropped. Called only by the confirmed reset
        (``scripts/v2_workflow_reset.py``) and by tests on their own temporary files:
        never automatically.
        """
        kept: list[T] = []

        def work(connection: sqlite3.Connection) -> None:
            _identify(connection)  # still this application's file, under the write lock
            if keep is not None:
                kept.append(keep())
            _rebuild(connection, seed)

        # Foreign keys cannot be switched inside a transaction; every table goes anyway.
        with self.connection() as connection:
            connection.execute("PRAGMA foreign_keys = OFF")
            connection.execute("BEGIN IMMEDIATE")
            try:
                work(connection)
                connection.execute("COMMIT")
            except BaseException:
                _rollback(connection)
                raise
            connection.execute("PRAGMA foreign_keys = ON")
        return kept[0] if kept else None


class SharedCopy(Store):
    """One workspace that everybody reads and nobody can change: a database kept as bytes.

    ``seed`` is written once, into a database in memory, and what is kept of it is its
    serialized image: a ``bytes`` object, which nothing can change. Each connection opens a
    copy of its own from that image, so readers share no file, no lock and no journal, never
    wait for one another and cannot see one another. Writing is refused by SQLite itself: every
    connection is ``query_only`` (read back, never assumed), so ``write`` and ``reset`` fail
    here as ``StoreError``; and what got past that would change its own copy, which goes when
    it closes. There is no folder and no file, so none counts, none is swept and none is left.
    """

    shared = True

    def __init__(
        self,
        seed: Callable[[sqlite3.Connection], None],
        *,
        profile: StoreProfile,
        now: Now = _utc_now,
    ) -> None:
        self.path = Path("no-file")  # nothing opens it: every way to a file is overridden
        self.profile = profile
        with _reported(), contextlib.closing(self._memory()) as connection:
            connection.execute(f"PRAGMA page_size = {PUBLIC_PAGE_SIZE}")
            connection.execute("PRAGMA foreign_keys = ON")
            self._migrate(connection, now)
            connection.execute("BEGIN IMMEDIATE")
            seed(connection)
            connection.execute("COMMIT")
            self._image = connection.serialize()

    @staticmethod
    def _memory() -> sqlite3.Connection:
        connection = sqlite3.connect("file::memory:", uri=True, isolation_level=None)
        connection.row_factory = sqlite3.Row
        return connection

    def _connect(self) -> sqlite3.Connection:
        connection = self._memory()
        try:
            connection.deserialize(self._image)
            _identify(connection)
            connection.execute("PRAGMA temp_store = MEMORY")
            if self.prepare is not None:
                self.prepare(connection)
            connection.execute("PRAGMA query_only = ON")
            if connection.execute("PRAGMA query_only").fetchone()[0] != 1:
                raise StoreError("the shared copy did not take the setting query_only")
        except BaseException:
            connection.close()
            raise
        return connection


def _bound(connection: sqlite3.Connection, max_pages: int) -> None:
    """A public workspace's settings (``StoreProfile``), each read back after it is set.

    The page size comes first, and only a new file takes it: SQLite applies ``page_size``
    while the file has no page yet - this connection's own, opened before the schema is
    made - and on a file that has pages it changes nothing (only a ``VACUUM`` would rewrite
    them, and none is ever run). So the read-back is the file's real page size, and a file
    made with any other is refused before any setting here can write to it (the journal
    mode is set after): the cap below bounds the database file's bytes only at
    ``PUBLIC_PAGE_SIZE``. (A write-ahead log found beside such a file - a public workspace
    never makes one - is still SQLite's to fold in when its last connection closes.)

    ``max_page_count`` is the cap only if SQLite reports exactly it: SQLite never sets it
    below the file's own size, so a file already larger than the cap is refused here.
    """
    connection.execute(f"PRAGMA page_size = {PUBLIC_PAGE_SIZE}").fetchall()
    if connection.execute("PRAGMA page_size").fetchone()[0] != PUBLIC_PAGE_SIZE:
        raise StoreError(
            f"the workspace database's page size is not {PUBLIC_PAGE_SIZE} bytes "
            "(the setting page_size); it is not changed"
        )
    settings: tuple[tuple[str, str, object], ...] = (
        ("journal_mode", "DELETE", "delete"),
        ("max_page_count", str(max_pages), max_pages),
        ("cache_spill", "OFF", 0),
        ("cache_size", str(-PUBLIC_CACHE_KIB), -PUBLIC_CACHE_KIB),
        ("temp_store", "MEMORY", 2),
        ("mmap_size", "0", 0),
    )
    for name, value, expected in settings:
        connection.execute(f"PRAGMA {name} = {value}").fetchall()
        actual = connection.execute(f"PRAGMA {name}").fetchone()[0]
        if (actual.lower() if isinstance(actual, str) else actual) != expected:
            raise StoreError(f"the workspace database did not take the setting {name}")


def _rollback(connection: sqlite3.Connection) -> None:
    """Undo the open transaction, unless SQLite already has: never hides the error being raised."""
    if connection.in_transaction:
        with contextlib.suppress(sqlite3.Error):
            connection.execute("ROLLBACK")


def _apply(connection: sqlite3.Connection, migration: Migration, now: Now) -> None:
    if isinstance(migration, str):
        for statement in _statements(migration):
            connection.execute(statement)
    else:
        migration(connection, now)


def _statements(script: str) -> list[str]:
    """``script`` split into statements, triggers kept whole (``sqlite3.complete_statement``)."""
    statements: list[str] = []
    current = ""
    for line in script.splitlines(keepends=True):
        current += line
        if sqlite3.complete_statement(current):
            if current.strip():
                statements.append(current.strip())
            current = ""
    if current.strip():
        raise ValueError("an incomplete SQL statement in a migration")
    return statements
