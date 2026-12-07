"""Reset the local V2 workflow preview's SQLite file to its fictional demo scenario.

    .venv/bin/python scripts/v2_workflow_reset.py                 # says what it would do; changes nothing
    .venv/bin/python scripts/v2_workflow_reset.py --confirm PATH  # make v2-preview-reset CONFIRM=PATH

Every task, audit event, outcome, experiment version, assignment and link in the
file is dropped and the scenario is written again, in one transaction: a failure
leaves the file as it was. It never runs by itself: the preview creates a missing
file and reads an existing one as it is.

**Nothing is dropped before it is kept.** The confirmed reset first copies the
file, as it stands, into ``backups/`` beside it (owner-only, checked whole); if
the copy cannot be made or checked, nothing is reset. ``make v2-preview-restore``
puts a kept copy back (``scripts/v2_workflow_backup.py``).

**The file is the preview's own**: ``CHURNSENSE_V2_WORKFLOW_DB`` when set, else
``.local/v2-workflow/workflow.sqlite3``, read exactly as the running preview reads
it (``workflow_store.configured_path``).

**The dry run changes nothing.** Without ``--confirm`` the file is opened through
a read-only connection: it is identified and its records are counted, never
migrated or written. A file that is not a workflow database - damaged, another
application's, from a newer version - is reported in one line, without a
traceback, and left exactly as it is.

**The confirmation names the file.** ``--confirm`` takes the exact path the dry
run prints, and the reset happens only if it is the very file the preview uses: a
shell with another ``CHURNSENSE_V2_WORKFLOW_DB`` can never reset a file nobody
named. The path is printed again before anything is dropped. A running preview
reads the reset state on its next request.
"""

from __future__ import annotations

import argparse
import os
import shlex
import sys
from collections.abc import Sequence
from pathlib import Path


def confirm_argument(path: Path, name: str = "CONFIRM") -> str:
    """``CONFIRM=<path>`` as one shell word that make hands to this script unchanged.

    The shell keeps any character inside single quotes (an apostrophe is closed, escaped
    and reopened); make would still expand a ``$`` in a variable given on its command
    line, so it is doubled. The Makefile passes the value on through the environment, in
    double quotes, so neither make nor the shell reads it again.
    """
    return shlex.quote(f"{name}={str(path).replace('$', '$$')}")


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "--confirm",
        metavar="PATH",
        help="the exact path of the file to reset, as the dry run prints it: drop every record "
        "in it and write the demo scenario again",
    )
    args = parser.parse_args(argv)
    try:
        from churnsense.workspace import workflow, workflow_store
    except ImportError as exc:
        print(f"V2 workflow reset: the Python environment is incomplete ({exc}). Run: make setup")
        return 1

    path = workflow_store.configured_path(os.environ).absolute()
    if not path.exists() and not path.is_symlink():
        print(f"V2 workflow reset: there is no workflow file at {path}; nothing to reset.")
        print("The preview creates it, with the demo scenario, when it first starts.")
        return 1
    try:
        found = workflow_store.holdings(path)  # read-only: never migrated, never changed
    except workflow_store.StoreError as exc:
        print(f"V2 workflow reset: {path} cannot be reset: {exc}. Nothing was changed.")
        return 1
    held = found.describe()
    summary = workflow.scenario_summary()
    if args.confirm is None:
        print(f"V2 workflow reset: {path} holds {held}.")
        print(
            "Nothing was changed. To drop all of it and write the demo scenario "
            f"({summary['tasks']} tasks, {summary['experiment_assignments']} experiment "
            "assignments, synthetic outcomes) again, name this file:"
        )
        print(f"  make v2-preview-reset {confirm_argument(path)}")
        print(
            f"A copy of everything it holds is kept first, in {workflow_store.backup_folder(path)}; "
            "make v2-preview-restore puts a copy back."
        )
        return 2
    named = Path(args.confirm).expanduser()
    # The path the dry run prints, as written: a link or another route to the file is not it.
    if named.absolute() != path:
        print(
            f"V2 workflow reset: the confirmation names {named}, but the preview's workflow "
            f"file is {path}. Nothing was changed."
        )
        return 2

    class NoCopy(Exception):
        """The copy could not be kept, so the reset dropped nothing."""

    def keep() -> tuple[Path, workflow_store.Holdings]:
        # Under the reset's write lock: no one writes between this copy and the drop.
        try:
            return workflow_store.backup(path)
        except workflow_store.StoreError as exc:
            raise NoCopy(str(exc)) from exc

    try:
        result = workflow.WorkflowService(workflow_store.Store(path)).reset_scenario(keep)
    except NoCopy as exc:
        print(f"V2 workflow reset: {path} was not reset: no copy could be kept ({exc}).")
        print("Nothing was changed.")
        return 1
    except workflow_store.StoreError as exc:
        print(f"V2 workflow reset: {path} was not reset: {exc}. Nothing was changed.")
        return 1
    assert result is not None
    copy, kept = result
    print(f"V2 workflow reset: kept a copy of {kept.describe()} in {copy}.")
    usage = workflow_store.backup_usage(path)
    print(
        f"V2 workflow reset: {usage.describe()} in {workflow_store.backup_folder(path)}; "
        "none is ever deleted for you (delete old ones by hand: they take disk space)."
    )
    print(f"V2 workflow reset: resetting {path} ({kept.describe()}).")
    print(f"V2 workflow reset: {path} now holds the demo scenario again.")
    print(f"The simulated date is {summary['opens_on']} again.")
    print("To bring the records back: make v2-preview-restore (it lists the kept copies).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
