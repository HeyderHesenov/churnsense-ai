"""Keep a copy of the local V2 workflow preview's SQLite file, or put a kept copy back.

    .venv/bin/python scripts/v2_workflow_backup.py                       # make v2-preview-backup
    .venv/bin/python scripts/v2_workflow_backup.py --list                # make v2-preview-restore
    .venv/bin/python scripts/v2_workflow_backup.py --restore COPY         # says what it would do
    .venv/bin/python scripts/v2_workflow_backup.py --restore COPY --confirm PATH
                                                       # make v2-preview-restore COPY=.. CONFIRM=..

**The file is the preview's own**, exactly as ``v2_workflow_reset.py`` finds it.

**A copy is a whole one.** It is made with SQLite's online backup (one consistent
state, even while the preview writes) into ``backups/`` beside the file, owner-only,
then checked on its own: SQLite's integrity check, the same identity and the same
records. A copy that fails is removed. It is an ordinary SQLite file, readable by any
SQLite tool: this is also the export.

**Copies are never deleted for you.** No copy is removed automatically, the newest
included, so no record is ever lost behind your back. Every new copy, and ``--list``,
says how many copies there are and how much disk they take; delete the ones you no
longer need by hand (``rm`` on the file, as listed).

**A restore loses nothing.** Without ``--confirm`` it only says what the copy holds.
Confirmed (with the file's exact path, as for the reset), it first keeps a copy of the
file's current state, then puts the copy back: its records exactly as they were, with
their own dates. A copy whose evidence had expired is still expired; nothing is made to
look fresh. A copy that is not a workflow database (empty, damaged, another
application's) is refused and nothing is changed. A missing current file is created; a
current file that is not a workflow database is refused: move it aside first.
"""

from __future__ import annotations

import argparse
import os
import sys
from collections.abc import Sequence
from pathlib import Path
from types import ModuleType

sys.path.insert(0, str(Path(__file__).resolve().parent))
from v2_workflow_reset import confirm_argument

sys.path.pop(0)

LISTED = 10


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--list", action="store_true", help="list the kept copies; change nothing")
    parser.add_argument("--restore", metavar="COPY", help="a kept copy to put back")
    parser.add_argument(
        "--confirm",
        metavar="PATH",
        help="with --restore: the exact path of the preview's workflow file, as printed",
    )
    args = parser.parse_args(argv)
    try:
        from churnsense.workspace import workflow_store
    except ImportError as exc:
        print(f"V2 workflow backup: the Python environment is incomplete ({exc}). Run: make setup")
        return 1

    path = workflow_store.configured_path(os.environ).absolute()
    if args.list:
        if args.confirm is not None:
            print(
                "V2 workflow restore: CONFIRM needs COPY, the copy to put back. Nothing was changed."
            )
            _list(workflow_store, path)
            return 2
        _list(workflow_store, path)
        print("To put one back: make v2-preview-restore COPY=<its path>")
        return 0
    if args.restore is None:
        if args.confirm is not None:
            print("V2 workflow backup: --confirm goes with --restore. Nothing was changed.")
            return 2
        return _backup(workflow_store, path)
    copy = Path(args.restore).expanduser()
    if args.restore.strip() and copy.name == args.restore and not copy.exists():
        copy = workflow_store.backup_folder(path) / copy  # a name as the list prints it
    copy = copy.absolute()
    if not args.restore.strip() or copy.is_symlink() or not copy.is_file():
        print(
            f"V2 workflow restore: {args.restore!r} is not a kept copy: name one file, by the "
            "name the list prints or by its path. Nothing was changed."
        )
        _list(workflow_store, path)
        return 1
    return _restore(workflow_store, path, copy, args.confirm)


def _backup(store: ModuleType, path: Path) -> int:
    if not path.exists() and not path.is_symlink():
        print(f"V2 workflow backup: there is no workflow file at {path}; nothing to copy.")
        return 1
    try:
        copy, held = store.backup(path)
    except store.StoreError as exc:
        print(f"V2 workflow backup: no copy of {path} was kept: {exc}.")
        return 1
    print(f"V2 workflow backup: kept a copy of {path} ({held.describe()}) in")
    print(f"  {copy}")
    print(usage_line(store, path))
    print("To put it back: make v2-preview-restore " + confirm_argument(copy, "COPY"))
    return 0


def _restore(store: ModuleType, path: Path, copy: Path, confirm: str | None) -> int:
    try:
        held = store.holdings(copy)
        if held.header.schema_version < 1 or held.empty:
            raise store.StoreError(store.NO_WORKFLOW_DATA)
    except store.StoreError as exc:
        print(f"V2 workflow restore: {copy} cannot be restored: {exc}. Nothing was changed.")
        _list(store, path)
        return 1
    if confirm is None:
        print(f"V2 workflow restore: {copy} holds {held.describe()}.")
        print(
            f"Nothing was changed. To keep a copy of {path} as it is now and then put this "
            "copy in its place, name the preview's file:"
        )
        print(
            f"  make v2-preview-restore {confirm_argument(copy, 'COPY')} {confirm_argument(path)}"
        )
        return 2
    named = Path(confirm).expanduser()
    if named.absolute() != path:
        print(
            f"V2 workflow restore: the confirmation names {named}, but the preview's workflow "
            f"file is {path}. Nothing was changed."
        )
        return 2
    try:
        kept, restored = store.restore(copy, path)
    except store.StoreError as exc:
        print(f"V2 workflow restore: {path} was not restored: {exc}.")
        return 1
    if kept is None:
        print(f"V2 workflow restore: there was no file at {path}; nothing needed keeping.")
    else:
        print(f"V2 workflow restore: the replaced state was kept in {kept}.")
    print(f"V2 workflow restore: {path} now holds {restored.describe()}, from {copy}.")
    print("Its dates are the copy's own: evidence that had expired is still expired.")
    return 0


def usage_line(store: ModuleType, path: Path) -> str:
    """How many copies are kept and how much disk they take: they are never deleted for you."""
    usage = store.backup_usage(path)
    return (
        f"{usage.describe()} in {store.backup_folder(path)}. None is ever deleted for you, "
        "the newest included: delete the ones you no longer need (rm), as they take disk space."
    )


def _list(store: ModuleType, path: Path) -> None:
    kept = store.backups(path)
    if not kept:
        print(f"No copies are kept in {store.backup_folder(path)}.")
        return
    print(f"In {store.backup_folder(path)}, newest first:")
    for copy in kept[:LISTED]:
        print(f"  {copy.name}")
    if len(kept) > LISTED:
        print(f"  ... and {len(kept) - LISTED} older")
    print(usage_line(store, path))


if __name__ == "__main__":
    sys.exit(main())
