"""Where public visitors' workspaces live: one dedicated tmpfs, one folder per session.

**One root, never a fallback.** Every public workspace is a folder in ``ROOT``,
``/run/churnsense-v2``: a tmpfs mounted there for this purpose alone, so a workspace is
memory, bounded by the mount's size, and gone with the container. ``WorkspaceRoot.check``
refuses anything else - a missing path, a link, a file, another user's or a group- or
world-accessible folder, a folder on the container's own file system, a tmpfs mounted
above it rather than at it, or one without ``nosuid``, ``nodev`` and ``noexec`` - and
there is no second place to try: no ``/tmp``, no ``.local``, no working directory.

**The mount table is read, not assumed.** ``/proc/self/mountinfo`` is parsed field by
field, its octal escapes undone, and the mount that covers the root is the one with
the longest mount point that is the root or its ancestor (the last listed, where one is
mounted over another). It must be mounted exactly at the root, be ``tmpfs`` with the
options above, mount that tmpfs's own top (its mountinfo root is ``/``: not a folder of
some other tmpfs bound here), and be the file system the root folder is actually on
(its device number). Where there is no such table (not Linux) the root is unavailable.

**Names are the server's.** A workspace folder is ``ws-`` and 32 random hex digits,
made with ``secrets`` (``new_name``); nothing a request sends ever names one. The folder
is 0700, and the database inside it is ``DATABASE`` (``churnsense.workspace.workflow_store``).

**The folder checked is the folder used.** ``create``, ``stale`` and ``remove`` each open
the root once, without following a link, check that descriptor (``WorkspaceRoot.check``,
the write probe included, made through it), confirm the root path still names that very
folder (device and inode), and then work only relative to it (``dir_fd``): a path
changed after the check cannot redirect what follows. What a descriptor cannot cover is
said where it applies: SQLite opens the database by its path (``WorkspaceRoot.database``),
and a folder is removed by its name, empty, after its contents were checked through its
own descriptor.

**Removal touches only what this module makes.** ``remove`` works through descriptors
opened without following links: it takes a name of the workspace pattern only, opens
the folder relative to the root, unlinks the database and SQLite's own side files and
nothing else, and removes the folder only if nothing else is in it. A link is removed
as a link, never followed. ``stale`` lists only names of the workspace pattern, so a
restart's clean-up can never reach anything else in the root.
"""

from __future__ import annotations

import contextlib
import logging
import os
import re
import secrets
import stat
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Final

logger = logging.getLogger(__name__)

#: The public workspaces' root: a dedicated tmpfs (deploy/compose.yaml mounts it in PR-D).
ROOT: Final = Path("/run/churnsense-v2")
#: The mount table of this process's mount namespace.
MOUNTINFO: Final = Path("/proc/self/mountinfo")
#: The workspace database's name inside its folder.
DATABASE: Final = "workflow.sqlite3"
#: Every file SQLite may leave beside the database: the only names ``remove`` unlinks.
SQLITE_FILES: Final = frozenset(
    {DATABASE, f"{DATABASE}-journal", f"{DATABASE}-wal", f"{DATABASE}-shm"}
)
#: The per-mount options the root's tmpfs must have.
REQUIRED_OPTIONS: Final = frozenset({"rw", "nosuid", "nodev", "noexec"})
#: A workspace folder's name: the only names ever made, listed or removed in the root.
WORKSPACE_NAME: Final = re.compile(r"ws-[0-9a-f]{32}")

_DIRECTORY: Final = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC


class StorageUnavailable(Exception):
    """The root cannot hold public workspaces. The message names no path."""


# --- the mount table ---------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class Mount:
    """One line of ``/proc/self/mountinfo``, the fields this module reads."""

    major: int
    minor: int
    #: The folder of the file system mounted here: ``/`` unless a part of it is bound.
    root: str
    mount_point: str
    options: frozenset[str]
    fstype: str


_ESCAPE: Final = re.compile(r"\\([0-7]{3})")


def _unescape(field: str) -> str:
    """A mountinfo path with the kernel's octal escapes (space, tab, newline, ``\\``) undone."""
    return _ESCAPE.sub(lambda match: chr(int(match.group(1), 8)), field)


def parse_mountinfo(text: str) -> list[Mount]:
    """Every well-formed line of a mountinfo table, in order; a malformed line is refused.

    ``id parent major:minor root mount_point options [optional...] - fstype source super``
    """
    mounts: list[Mount] = []
    for line in text.splitlines():
        if not line.strip():
            continue
        fields = line.split(" ")
        try:
            separator = fields.index("-", 6)
            major, minor = (int(part) for part in fields[2].split(":"))
            fstype = fields[separator + 1]
        except (ValueError, IndexError):
            raise StorageUnavailable("the mount table could not be read") from None
        mounts.append(
            Mount(
                major=major,
                minor=minor,
                root=_unescape(fields[3]),
                mount_point=_unescape(fields[4]),
                options=frozenset(fields[5].split(",")),
                fstype=_unescape(fstype),
            )
        )
    return mounts


def covering_mount(mounts: list[Mount], path: str) -> Mount | None:
    """The mount ``path`` is on: the longest mount point that is it or an ancestor of it.

    Where two mounts share that mount point the later one is mounted over the earlier,
    so the last listed wins.
    """
    found: Mount | None = None
    for mount in mounts:
        point = mount.mount_point
        covers = point == path or path.startswith(point.rstrip("/") + "/")
        if covers and (found is None or len(point) >= len(found.mount_point)):
            found = mount
    return found


def read_mountinfo() -> str:
    return MOUNTINFO.read_text(encoding="utf-8", errors="surrogateescape")


# --- the root -----------------------------------------------------------------------------------


class WorkspaceRoot:
    """The root folder of the public workspaces, and the folders in it.

    ``path`` and ``mountinfo`` are fixed by the code (``ROOT``, ``read_mountinfo``); a test
    passes its own, as arguments - nothing read from the environment changes either.
    """

    def __init__(self, path: Path = ROOT, *, mountinfo: Callable[[], str] = read_mountinfo):
        self.path = Path(path)
        self._mountinfo = mountinfo

    # --- checking it ---------------------------------------------------------------------------

    def _open(self) -> int:
        """A descriptor of the root, opened without following a link."""
        try:
            return os.open(self.path, _DIRECTORY)
        except FileNotFoundError:
            raise StorageUnavailable("the workspace root does not exist") from None
        except NotADirectoryError:
            raise StorageUnavailable("the workspace root is not a folder") from None
        except OSError:
            # ELOOP: a link. Anything else: it cannot be opened as a folder.
            raise StorageUnavailable("the workspace root cannot be opened as a folder") from None

    def check(self) -> None:
        """Raise ``StorageUnavailable`` unless the root can hold public workspaces safely."""
        os.close(self._checked())

    def _checked(self) -> int:
        """A descriptor of the root that passed every check: the caller uses it, then closes it.

        The root is opened once, without following a link, and each check is of that
        descriptor: its type, owner and mode, its device against the mount table's entry
        for the root path, and the write probe, made through it. Last, the root path must
        still name this very folder (device and inode), so the mount entry read for the
        path is the descriptor's. Everything the caller does next goes through the
        descriptor, never the path again.
        """
        text = str(self.path)
        if not self.path.is_absolute() or os.path.realpath(text) != text:
            raise StorageUnavailable("the workspace root is not a canonical absolute path")
        fd = self._open()
        try:
            info = os.fstat(fd)
            if not stat.S_ISDIR(info.st_mode):
                raise StorageUnavailable("the workspace root is not a folder")
            if info.st_uid != os.geteuid():
                raise StorageUnavailable("the workspace root belongs to another user")
            if stat.S_IMODE(info.st_mode) != 0o700:
                raise StorageUnavailable("the workspace root is not owner-only (0700)")
            try:
                mounts = parse_mountinfo(self._mountinfo())
            except OSError:
                raise StorageUnavailable("the mount table could not be read") from None
            mount = covering_mount(mounts, text)
            if mount is None or mount.mount_point != text:
                raise StorageUnavailable("the workspace root is not a mount point of its own")
            if mount.fstype != "tmpfs":
                raise StorageUnavailable("the workspace root is not a tmpfs")
            if mount.root != "/":
                raise StorageUnavailable("the workspace root is a part of another tmpfs")
            if (mount.major, mount.minor) != (os.major(info.st_dev), os.minor(info.st_dev)):
                raise StorageUnavailable("the workspace root is not on its own mount")
            if not mount.options >= REQUIRED_OPTIONS:
                raise StorageUnavailable(
                    "the workspace root's tmpfs lacks one of rw, nosuid, nodev, noexec"
                )
            try:
                named = self.path.lstat()
            except OSError:
                named = None
            if named is None or (named.st_dev, named.st_ino) != (info.st_dev, info.st_ino):
                raise StorageUnavailable("the workspace root changed while it was checked")
            self._probe(fd)
        except BaseException:
            os.close(fd)
            raise
        return fd

    @staticmethod
    def _probe(fd: int) -> None:
        """Create and remove a file in the root: it can be written, by this process, now."""
        name = f".probe-{secrets.token_hex(8)}"
        try:
            os.close(
                os.open(
                    name,
                    os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW | os.O_CLOEXEC,
                    0o600,
                    dir_fd=fd,
                )
            )
            os.unlink(name, dir_fd=fd)
        except OSError:
            raise StorageUnavailable("the workspace root cannot be written") from None

    # --- the workspaces in it ----------------------------------------------------------------

    def create(self, name: str) -> None:
        """Make the workspace folder ``name`` (``new_name``): new, empty, owner-only.

        ``StorageUnavailable`` means no folder was left by this call: the root failed its
        check, the name was taken, or the folder made could not be finished and was
        removed again. Any other error means a folder of that name may be left, and the
        caller must account for it.
        """
        _require_name(name)
        root = self._checked()
        try:
            try:
                os.mkdir(name, 0o700, dir_fd=root)
            except OSError:
                raise StorageUnavailable("a workspace folder could not be made") from None
            try:
                folder = os.open(name, _DIRECTORY, dir_fd=root)
                try:
                    os.fchmod(folder, 0o700)
                finally:
                    os.close(folder)
            except OSError:
                os.rmdir(name, dir_fd=root)  # made empty just now; if this fails, it is said
                raise StorageUnavailable("a workspace folder could not be made") from None
        finally:
            os.close(root)

    def database(self, name: str) -> Path:
        """The database path of the workspace folder ``name`` (one this module made)."""
        _require_name(name)
        return self.path / name / DATABASE

    def stale(self) -> list[str]:
        """The workspace folders in the checked root: only names of the workspace pattern."""
        fd = self._checked()
        try:
            # By descriptor (no Path can): the folder listed is the one checked.
            names = os.listdir(fd)  # noqa: PTH208
            return sorted(name for name in names if WORKSPACE_NAME.fullmatch(name))
        finally:
            os.close(fd)

    def remove(self, name: str) -> bool:
        """Remove the workspace ``name``: whether it is gone (or never was).

        Works in the checked root only, through descriptors opened without following
        links: unlinks the database and SQLite's side files only, then the folder if
        nothing else is left in it. A folder of another owner or on another file system,
        an entry swapped while it was looked at, another file or a folder inside is left
        as it is and reported as not removed (or raised, as ``OSError``). An entry of the
        workspace pattern that is not a folder - a link or a file, which this module never
        makes - is unlinked as an entry: a link is never followed.
        """
        _require_name(name)
        root = self._checked()
        try:
            try:
                info = os.stat(name, dir_fd=root, follow_symlinks=False)
            except FileNotFoundError:
                return True
            if not stat.S_ISDIR(info.st_mode):
                if stat.S_ISLNK(info.st_mode) or stat.S_ISREG(info.st_mode):
                    with contextlib.suppress(FileNotFoundError):
                        os.unlink(name, dir_fd=root)  # the entry itself: a link is never followed
                    return True
                return False
            folder = os.open(name, _DIRECTORY, dir_fd=root)  # a link swapped in: ELOOP
            try:
                held = os.fstat(folder)
                if (
                    (held.st_dev, held.st_ino) != (info.st_dev, info.st_ino)
                    or held.st_uid != os.geteuid()
                    or held.st_dev != os.fstat(root).st_dev
                ):
                    # Swapped since it was looked at, another owner's, or another file
                    # system mounted here: nothing in it is touched.
                    return False
                left = False
                for entry in os.listdir(folder):  # noqa: PTH208 - by descriptor, never by path
                    if entry not in SQLITE_FILES:
                        left = True
                        continue
                    try:
                        kind = os.stat(entry, dir_fd=folder, follow_symlinks=False).st_mode
                    except FileNotFoundError:
                        continue  # SQLite removed its own journal meanwhile
                    if stat.S_ISDIR(kind):
                        left = True
                        continue
                    with contextlib.suppress(FileNotFoundError):
                        os.unlink(entry, dir_fd=folder)
            finally:
                os.close(folder)
            if left:
                return False
            with contextlib.suppress(FileNotFoundError):
                os.rmdir(name, dir_fd=root)
            return True
        finally:
            os.close(root)


def new_name() -> str:
    """A new workspace folder name: ``ws-`` and 128 random bits, from ``secrets``."""
    return f"ws-{secrets.token_hex(16)}"


def _require_name(name: str) -> None:
    if not isinstance(name, str) or not WORKSPACE_NAME.fullmatch(name):
        raise ValueError("not a workspace folder name")
