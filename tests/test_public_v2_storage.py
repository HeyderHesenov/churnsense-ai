"""The public workspaces' root: what it accepts, what it refuses, and what removal may touch.

The root is checked against a mount table the test passes as an argument
(``tests/public_v2.py``); production code reads ``/proc/self/mountinfo`` only.
"""

from __future__ import annotations

import ast
import inspect
import os
import re
from pathlib import Path

import pytest

from churnsense.workspace import public_storage
from churnsense.workspace.public_storage import (
    DATABASE,
    StorageUnavailable,
    WorkspaceRoot,
    covering_mount,
    parse_mountinfo,
)
from tests.public_v2 import base_mounts, make_root, mount_line, tmpfs_root


def _root(tmp_path: Path, table: str | None = None, name: str = "root") -> WorkspaceRoot:
    root = make_root(tmp_path, name)
    text = base_mounts() + mount_line(root) if table is None else table
    return WorkspaceRoot(root, mountinfo=lambda: text)


def _refused(root: WorkspaceRoot, reason: str) -> None:
    with pytest.raises(StorageUnavailable, match=reason) as caught:
        root.check()
    # The message names no path.
    assert str(root.path) not in str(caught.value)
    assert "/" not in str(caught.value)


# --- the root's checks --------------------------------------------------------------------------


def test_a_dedicated_tmpfs_root_is_accepted_and_its_probe_leaves_nothing(tmp_path):
    root = _root(tmp_path)
    root.check()
    assert list(root.path.iterdir()) == []


def test_the_production_root_and_mount_table_are_fixed_in_the_code():
    assert Path("/run/churnsense-v2") == public_storage.ROOT
    assert Path("/proc/self/mountinfo") == public_storage.MOUNTINFO
    defaults = inspect.signature(WorkspaceRoot.__init__).parameters
    assert defaults["path"].default == public_storage.ROOT
    assert defaults["mountinfo"].default is public_storage.read_mountinfo
    # No environment variable is read anywhere in the storage, session or API modules.
    for module in ("public_storage", "public_sessions", "public_api"):
        tree = ast.parse((Path(public_storage.__file__).parent / f"{module}.py").read_text())
        names = {n.attr for n in ast.walk(tree) if isinstance(n, ast.Attribute)}
        names |= {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}
        assert not names & {"environ", "getenv", "environb", "getenvb"}, module


def test_a_missing_root_is_refused(tmp_path):
    root = WorkspaceRoot(Path(os.path.realpath(tmp_path)) / "absent", mountinfo=base_mounts)
    _refused(root, "does not exist")


def test_a_file_in_place_of_the_root_is_refused(tmp_path):
    path = Path(os.path.realpath(tmp_path)) / "file"
    path.write_text("x")
    _refused(WorkspaceRoot(path, mountinfo=base_mounts), "not a folder")


def test_a_link_in_place_of_the_root_is_refused_even_to_a_good_folder(tmp_path):
    good = make_root(tmp_path, "good")
    link = Path(os.path.realpath(tmp_path)) / "link"
    link.symlink_to(good, target_is_directory=True)
    table = base_mounts() + mount_line(good) + mount_line(link)
    _refused(WorkspaceRoot(link, mountinfo=lambda: table), "canonical")


def test_a_root_under_a_linked_parent_is_refused(tmp_path):
    real = Path(os.path.realpath(tmp_path))
    make_root(real, "inner")
    (real / "parent").symlink_to(real, target_is_directory=True)
    via_link = real / "parent" / "inner"
    _refused(WorkspaceRoot(via_link, mountinfo=base_mounts), "canonical")


def test_a_relative_root_is_refused():
    _refused(WorkspaceRoot(Path("run/churnsense-v2"), mountinfo=base_mounts), "canonical")


@pytest.mark.parametrize("mode", [0o750, 0o755, 0o770, 0o777, 0o711, 0o500])
def test_a_root_that_is_not_exactly_owner_only_is_refused(tmp_path, mode):
    root = _root(tmp_path)
    root.path.chmod(mode)
    try:
        _refused(root, "owner-only")
    finally:
        root.path.chmod(0o700)


def test_a_root_of_another_owner_is_refused(tmp_path, monkeypatch):
    root = _root(tmp_path)
    monkeypatch.setattr(public_storage.os, "geteuid", lambda: os.getuid() + 4242)
    _refused(root, "another user")


@pytest.mark.skipif(os.geteuid() == 0, reason="root writes through any mode")
def test_a_root_this_process_cannot_write_is_refused(tmp_path, monkeypatch):
    root = _root(tmp_path)
    # Owner-only but without write: the mode check would refuse 0500 first, so make
    # writing fail another way - a root whose probe file name is already taken.
    monkeypatch.setattr(public_storage.secrets, "token_hex", lambda _n=8: "same")
    (root.path / ".probe-same").write_text("in the way")
    _refused(root, "cannot be written")


def test_an_ordinary_folder_on_the_containers_own_file_system_is_refused(tmp_path):
    # The mount table has the root's file system only at "/": an overlay, not a tmpfs.
    _refused(_root(tmp_path, table=base_mounts()), "not a mount point of its own")


def test_a_tmpfs_mounted_above_the_root_is_not_enough(tmp_path):
    parent = make_root(tmp_path, "parent")
    root = make_root(parent, "root")
    table = base_mounts() + mount_line(parent)
    _refused(WorkspaceRoot(root, mountinfo=lambda: table), "not a mount point of its own")


def test_a_mount_of_another_file_system_type_at_the_root_is_refused(tmp_path):
    root = make_root(tmp_path, "root")
    table = base_mounts() + mount_line(root, fstype="ext4")
    _refused(WorkspaceRoot(root, mountinfo=lambda: table), "not a tmpfs")


@pytest.mark.parametrize("missing", ["nosuid", "nodev", "noexec"])
def test_a_tmpfs_without_each_required_option_is_refused(tmp_path, missing):
    root = make_root(tmp_path, "root")
    all_options = ["rw", "nosuid", "nodev", "noexec", "relatime"]
    options = ",".join(o for o in all_options if o != missing)
    table = base_mounts() + mount_line(root, options=options)
    _refused(WorkspaceRoot(root, mountinfo=lambda: table), "lacks one of")


def test_a_read_only_tmpfs_is_refused(tmp_path):
    root = make_root(tmp_path, "root")
    table = base_mounts() + mount_line(root, options="ro,nosuid,nodev,noexec")
    _refused(WorkspaceRoot(root, mountinfo=lambda: table), "lacks one of")


def test_a_tmpfs_line_for_the_path_on_another_device_is_refused(tmp_path):
    root = make_root(tmp_path, "root")
    line = mount_line(root)
    other = re.sub(r" \d+:\d+ ", " 0:999 ", line, count=1)
    table = base_mounts() + other
    _refused(WorkspaceRoot(root, mountinfo=lambda: table), "not on its own mount")


def test_the_last_mount_at_the_root_is_the_effective_one(tmp_path):
    root = make_root(tmp_path, "root")
    tmpfs_then_overlay = base_mounts() + mount_line(root) + mount_line(root, fstype="ext4")
    _refused(WorkspaceRoot(root, mountinfo=lambda: tmpfs_then_overlay), "not a tmpfs")
    overlay_then_tmpfs = base_mounts() + mount_line(root, fstype="ext4") + mount_line(root)
    WorkspaceRoot(root, mountinfo=lambda: overlay_then_tmpfs).check()


def test_an_unreadable_or_malformed_mount_table_is_refused(tmp_path):
    root = make_root(tmp_path, "root")

    def unreadable() -> str:
        raise PermissionError("no")

    _refused(WorkspaceRoot(root, mountinfo=unreadable), "could not be read")
    _refused(WorkspaceRoot(root, mountinfo=lambda: "not a mountinfo line\n"), "could not be read")


def test_a_root_with_spaces_and_backslashes_is_matched_through_the_escapes(tmp_path):
    root = tmpfs_root(tmp_path, "run churnsense\\v2\ttab")
    root.check()
    table = root._mountinfo()
    assert "\\040" in table and "\\134" in table and "\\011" in table


def test_the_mount_table_parser_reads_optional_fields_and_unescapes():
    text = (
        "29 1 0:26 / / rw - overlay overlay rw\n"
        "40 29 0:50 / /run/a\\040b rw,nosuid shared:3 master:1 - tmpfs tmpfs rw\n"
    )
    mounts = parse_mountinfo(text)
    assert [m.mount_point for m in mounts] == ["/", "/run/a b"]
    assert mounts[1].options == frozenset({"rw", "nosuid"})
    assert (mounts[1].major, mounts[1].minor, mounts[1].fstype) == (0, 50, "tmpfs")
    assert covering_mount(mounts, "/run/a b/ws").mount_point == "/run/a b"
    # A prefix that is not a path ancestor does not cover.
    assert covering_mount(mounts, "/run/a bc").mount_point == "/"


# --- workspace folders --------------------------------------------------------------------------


def test_a_workspace_is_a_new_owner_only_folder_with_a_random_name(tmp_path):
    root = tmpfs_root(tmp_path)
    first, second = root.create(), root.create()
    assert first != second
    for name in (first, second):
        assert public_storage.WORKSPACE_NAME.fullmatch(name)
        info = os.lstat(root.path / name)
        assert oct(info.st_mode & 0o777) == oct(0o700)
        assert root.database(name) == root.path / name / DATABASE


def test_a_workspace_is_not_made_in_a_root_that_fails_its_check(tmp_path):
    root = _root(tmp_path, table=base_mounts())
    with pytest.raises(StorageUnavailable):
        root.create()
    assert list(root.path.iterdir()) == []


@pytest.mark.parametrize(
    "name",
    ["..", "../x", "/etc", "ws-" + "0" * 31, "ws-" + "A" * 32, "ws-" + "0" * 32 + "/x", "x", ""],
)
def test_only_names_of_the_workspace_pattern_are_ever_resolved_or_removed(tmp_path, name):
    root = tmpfs_root(tmp_path)
    with pytest.raises(ValueError):
        root.database(name)
    with pytest.raises(ValueError):
        root.remove(name)


def test_removal_unlinks_the_database_and_sqlite_side_files_then_the_folder(tmp_path):
    root = tmpfs_root(tmp_path)
    name = root.create()
    for file in public_storage.SQLITE_FILES:
        (root.path / name / file).write_bytes(b"x")
    assert root.remove(name) is True
    assert not (root.path / name).exists()
    assert root.remove(name) is True  # already gone


def test_removal_never_follows_a_link_out_of_the_root(tmp_path):
    root = tmpfs_root(tmp_path)
    outside = Path(os.path.realpath(tmp_path)) / "outside"
    outside.mkdir()
    (outside / DATABASE).write_text("keep me")
    (outside / "other").write_text("keep me too")
    # A workspace name that is a link to a folder outside: the link goes, not its target.
    name = "ws-" + "a" * 32
    (root.path / name).symlink_to(outside, target_is_directory=True)
    assert root.remove(name) is True
    assert not (root.path / name).is_symlink()
    assert sorted(p.name for p in outside.iterdir()) == ["other", DATABASE]
    # A database that is a link to a file outside: the link goes, not its target.
    name = root.create()
    (root.path / name / DATABASE).symlink_to(outside / "other")
    assert root.remove(name) is True
    assert (outside / "other").read_text() == "keep me too"


def test_removal_leaves_unexpected_content_and_says_so(tmp_path):
    root = tmpfs_root(tmp_path)
    name = root.create()
    (root.path / name / DATABASE).write_bytes(b"x")
    (root.path / name / "unexpected.txt").write_text("not ours")
    (root.path / name / f"{DATABASE}-journal").mkdir()
    assert root.remove(name) is False
    # The database went; the stranger and the folder where a journal file should be stayed.
    assert sorted(p.name for p in (root.path / name).iterdir()) == [
        "unexpected.txt",
        f"{DATABASE}-journal",
    ]


def test_stale_lists_only_workspace_names(tmp_path):
    root = tmpfs_root(tmp_path)
    mine = sorted([root.create(), root.create()])
    (root.path / "lost+found").mkdir()
    (root.path / "ws-not-ours").mkdir()
    (root.path / ("ws-" + "f" * 32 + ".bak")).mkdir()
    (root.path / "notes.txt").write_text("x")
    assert root.stale() == mine
