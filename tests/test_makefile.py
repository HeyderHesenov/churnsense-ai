"""The Makefile without a .venv: what needs one says so first, and the rest still works.

A new git worktree has nothing installed. A target that started there used to fail far from
the cause, in the middle of a test run; now make stops before it runs anything.
"""

from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
MAKEFILE = (ROOT / "Makefile").read_text(encoding="utf-8")
TARGETS = re.search(r"^\.PHONY: (.+)$", MAKEFILE, re.MULTILINE)[1].split()
#: These install, clean, or belong to the front end alone. ``worktree`` is run below.
NEED_NONE = {
    *("help", "check-python", "setup", "setup-runtime", "clean", "worktree"),
    *("frontend", "frontend-install", "frontend-test"),
}

pytestmark = pytest.mark.skipif(shutil.which("make") is None, reason="make is not installed")


@pytest.fixture
def bare(tmp_path: Path) -> Path:
    """A folder with the Makefile and nothing installed."""
    (tmp_path / "Makefile").write_text(MAKEFILE, encoding="utf-8")
    (tmp_path / "frontend").mkdir()
    (tmp_path / "frontend" / "package-lock.json").write_text("{}", encoding="utf-8")
    return tmp_path


def _make(folder: Path, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["make", "--no-print-directory", *args],
        cwd=folder,
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )


@pytest.mark.parametrize("target", sorted(set(TARGETS) - NEED_NONE))
def test_a_target_that_needs_the_environment_says_so_first(bare, target):
    ran = _make(bare, "-n", target)
    assert ran.returncode != 0
    assert ran.stdout == "", "something would have run before the message"
    assert "No .venv in this folder: run make setup first" in ran.stderr.splitlines()[0]


@pytest.mark.parametrize("target", sorted(NEED_NONE - {"worktree"}))
def test_a_target_that_needs_none_still_works(bare, target):
    ran = _make(bare, "-n", target)
    assert ran.returncode == 0, ran.stderr


def test_a_new_worktree_is_named_before_anything_is_made(bare):
    ran = _make(bare, "worktree", "PYTHON=true")
    assert ran.returncode != 0 and "make worktree BRANCH=" in ran.stdout
