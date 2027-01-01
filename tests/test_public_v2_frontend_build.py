"""The public V2 demo's front-end build profile, beside the two that were there before it.

Three builds, each into its own folder and each with its own words:

- ``npm run build`` (``frontend/dist``): the dashboard only, served by every deployment
  today - no V2 page, request or sentence of either V2 profile;
- ``npm run build:v2-preview`` (``build/v2-preview``): the local preview, as it was - its
  own words, and nothing of the public demo's session or copy;
- ``npm run build:public-v2`` (``build/public-v2``): the public synthetic demo - its pages,
  its anonymous session and its words, and nothing that is true of the local preview only.

Vite refuses the public switch into any folder but its own, and both switches together;
no file that is deployed or run by default sets the public switch. The tests that read a
build skip without it, and those that run Vite without the installed front end, except in
CI's browser job, which requires both (``CHURNSENSE_REQUIRE_FRONTEND_BUILD=1``).
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

from churnsense.config import PROJECT_ROOT
from churnsense.workspace.public_sessions import Limits

FRONTEND = PROJECT_ROOT / "frontend"
VITE = FRONTEND / "node_modules" / "vite" / "bin" / "vite.js"
DIST = FRONTEND / "dist"
PREVIEW = PROJECT_ROOT / "build" / "v2-preview"
PUBLIC = PROJECT_ROOT / "build" / "public-v2"
PREVIEW_FLAG = "VITE_CHURNSENSE_V2_PREVIEW"
PUBLIC_FLAG = "VITE_CHURNSENSE_V2_PUBLIC"
#: The V2.5 releases a build opens: none unless it is named (frontend/src/app/releaseList.ts).
RELEASES_FLAG = "VITE_CHURNSENSE_V25_RELEASES"
REQUIRED = os.environ.get("CHURNSENSE_REQUIRE_FRONTEND_BUILD") == "1"

#: In every V2 build: the Workbench's and the workflow's requests.
V2_REQUESTS = ("/v2/portfolio/summary", "/v2/imports/preview", "/v2/workflow")
#: The public demo's own: its session and what it says about itself.
PUBLIC_ONLY = (
    "/v2/session",
    "How this demo works",
    "Retention workspace demo",
    "Start a new demo session",
    "Your demo workspace is full.",
    "Demo reviewer",
    "temporary SQLite database on memory-backed storage",
)
#: True of the local preview only: never in the public demo's build.
LOCAL_ONLY = (
    "Local preview",
    "Retention workspace preview",
    "Local demo reviewer",
    "Local workflow",
    "runs only on this machine",
    "SQLite file on this machine",
    "make v2-preview",
    "CHURNSENSE_V2_DATA_HUB_PREVIEW",
    "About this preview",
    "V2 Prototype · local only",
)
#: The pages of a V2 build, by the name of their chunk.
V2_PAGES = {
    "Workspace",
    "HomePage",
    "DataHubPage",
    "PortfolioPage",
    "AccountsPage",
    "AccountPage",
    "ActionsPage",
    "MeasurePage",
    "TaskPage",
}
#: The pages of the generated history. The bundler writes their chunks into every build, as it does
#: with each page of a release; only a build that opens release 2 has something that loads them.
HISTORY_PAGES = ("CohortsPage-", "DataFilesPage-", "`/v2/cohorts`")


def _chunks(folder: Path) -> list[Path]:
    return sorted((folder / "assets").glob("*.js"))


def _holding(folder: Path, markers: tuple[str, ...]) -> set[str]:
    texts = [chunk.read_text(errors="ignore") for chunk in _chunks(folder)]
    return {marker for marker in markers if any(marker in text for text in texts)}


def _built(folder: Path, how: str) -> pytest.MarkDecorator:
    return pytest.mark.skipif(
        not REQUIRED and not (folder / "index.html").is_file(),
        reason=f"not built ({how})",
    )


needs_vite = pytest.mark.skipif(
    not REQUIRED and not (VITE.is_file() and shutil.which("node")),
    reason="the front end is not installed (make frontend-install)",
)


# --- the three builds ---------------------------------------------------------------------------


@_built(DIST, "npm run build")
def test_the_default_build_is_the_dashboard_only():
    assert _chunks(DIST), "frontend/dist/assets holds no chunk"
    assert _holding(DIST, V2_REQUESTS + PUBLIC_ONLY + LOCAL_ONLY) == set()


@_built(PREVIEW, "npm run build:v2-preview")
def test_the_local_preview_build_is_the_local_preview_only():
    names = {chunk.name.split("-")[0] for chunk in _chunks(PREVIEW)}
    assert names >= V2_PAGES
    assert _holding(PREVIEW, V2_REQUESTS) == set(V2_REQUESTS)
    assert _holding(PREVIEW, LOCAL_ONLY) == set(LOCAL_ONLY)
    # Nothing of the public demo: no session, no public words.
    assert _holding(PREVIEW, PUBLIC_ONLY) == set()


@_built(PUBLIC, "npm run build:public-v2")
def test_the_public_build_is_the_public_demo_only():
    names = {chunk.name.split("-")[0] for chunk in _chunks(PUBLIC)}
    assert names >= V2_PAGES
    # The pages of a closed release are loaded by nothing, and have no address (CI's build opens
    # none).
    opens = 'name="churnsense:releases"' in (PUBLIC / "index.html").read_text()
    assert opens or _holding(PUBLIC, HISTORY_PAGES) == set()
    assert not (REQUIRED and opens)
    assert _holding(PUBLIC, V2_REQUESTS) == set(V2_REQUESTS)
    assert _holding(PUBLIC, PUBLIC_ONLY) == set(PUBLIC_ONLY)
    assert _holding(PUBLIC, LOCAL_ONLY) == set()
    # No word of the session's token or cookie in the page's code: the browser holds it.
    assert _holding(PUBLIC, ("__Host-churnsense-v2", "localStorage.setItem(`session")) == set()


def test_the_public_build_folder_is_ignored_and_outside_the_image():
    ignored = subprocess.run(
        ["git", "check-ignore", "-q", "build/public-v2/index.html"],
        cwd=PROJECT_ROOT,
        check=False,
    )
    assert ignored.returncode == 0
    rules = (PROJECT_ROOT / ".dockerignore").read_text().splitlines()
    assert "*" in rules and not [rule for rule in rules if rule.startswith("!build")]


def test_the_page_about_the_demo_states_the_servers_own_session_limits():
    """The page starts no session to ask for them, so it says them in its words."""
    limits = Limits()
    copy = (FRONTEND / "src" / "v2" / "public" / "copy.ts").read_text(encoding="utf-8")
    assert f"export const IDLE_MINUTES = {limits.idle_seconds / 60:g};" in copy
    assert limits.absolute_seconds == 4 * 60 * 60
    assert "after {0} minutes without use, after four hours at most" in copy


# --- the switch, and who sets it ----------------------------------------------------------------


def test_only_the_public_build_script_sets_the_public_switch():
    scripts = json.loads((FRONTEND / "package.json").read_text())["scripts"]
    assert scripts["build"] == "vite build" and scripts["dev"] == "vite"
    assert [name for name, line in scripts.items() if PUBLIC_FLAG in line] == ["build:public-v2"]
    assert scripts["build:public-v2"] == f"{PUBLIC_FLAG}=1 vite build --outDir ../build/public-v2"
    assert PREVIEW_FLAG not in scripts["build:public-v2"]


def test_no_deployed_or_default_file_sets_the_public_switch():
    files = [
        PROJECT_ROOT / "Dockerfile",
        PROJECT_ROOT / "Makefile",
        PROJECT_ROOT / ".env.example",
        *(p for p in (PROJECT_ROOT / "deploy").rglob("*") if p.is_file()),
        *(PROJECT_ROOT / "configs").glob("*"),
        *(PROJECT_ROOT / ".github" / "workflows").glob("*"),
    ]
    assert [str(f) for f in files if f.is_file() and PUBLIC_FLAG in f.read_text()] == []


def test_no_build_script_or_deployed_file_opens_a_v25_release():
    """A release is opened on purpose, in a change of its own: never by a default."""
    files = [
        FRONTEND / "package.json",
        PROJECT_ROOT / "Dockerfile",
        PROJECT_ROOT / "Makefile",
        PROJECT_ROOT / ".env.example",
        *(p for p in (PROJECT_ROOT / "deploy").rglob("*") if p.is_file()),
        *(PROJECT_ROOT / "configs").glob("*"),
    ]
    assert [str(f) for f in files if f.is_file() and RELEASES_FLAG in f.read_text()] == []


def _vite_build(out: Path, **flags: str) -> subprocess.CompletedProcess[str]:
    environ = {
        name: value
        for name, value in os.environ.items()
        if name not in (PREVIEW_FLAG, PUBLIC_FLAG, RELEASES_FLAG)
    }
    environ.update(flags)
    return subprocess.run(
        ["node", str(VITE), "build", "--outDir", str(out)],
        cwd=FRONTEND,
        env=environ,
        capture_output=True,
        text=True,
        check=False,
        timeout=300,
    )


@needs_vite
def test_the_public_switch_is_refused_anywhere_but_its_own_folder(tmp_path):
    out = tmp_path / "out"
    refused = _vite_build(out, **{PUBLIC_FLAG: "1"})
    assert refused.returncode != 0
    assert "npm run build:public-v2" in refused.stderr
    assert not out.exists()


@needs_vite
def test_an_inherited_public_switch_never_reaches_the_default_build(tmp_path):
    """``npm run build`` with the switch left in the shell is refused, not built as V2."""
    out = DIST
    before = {p.name for p in _chunks(out)} if out.is_dir() else None
    refused = subprocess.run(
        ["node", str(VITE), "build"],
        cwd=FRONTEND,
        env={**os.environ, PUBLIC_FLAG: "1"},
        capture_output=True,
        text=True,
        check=False,
        timeout=300,
    )
    assert refused.returncode != 0
    assert "npm run build:public-v2" in refused.stderr
    assert ({p.name for p in _chunks(out)} if out.is_dir() else None) == before


@needs_vite
def test_both_switches_together_are_refused(tmp_path):
    for out in (tmp_path / "out", PREVIEW, PUBLIC):
        refused = _vite_build(out, **{PREVIEW_FLAG: "1", PUBLIC_FLAG: "1"})
        assert refused.returncode != 0
        assert PREVIEW_FLAG in refused.stderr and PUBLIC_FLAG in refused.stderr
    assert not (tmp_path / "out").exists()


@_built(PUBLIC, "npm run build:public-v2")
@needs_vite
def test_the_default_profile_is_refused_in_the_public_folder():
    before = (PUBLIC / "index.html").read_bytes()
    refused = _vite_build(PUBLIC)
    assert refused.returncode != 0 and "build/public-v2" in refused.stderr
    assert (PUBLIC / "index.html").read_bytes() == before


@needs_vite
def test_a_wrong_list_of_releases_is_refused_before_anything_is_written(tmp_path):
    out = tmp_path / "out"
    refused = _vite_build(out, **{RELEASES_FLAG: "yes"})
    assert refused.returncode != 0
    assert f"{RELEASES_FLAG}=yes" in refused.stderr
    assert not out.exists()


@needs_vite
def test_any_other_value_of_the_public_switch_builds_the_dashboard_only(tmp_path):
    out = tmp_path / "out"
    built = _vite_build(out, **{PUBLIC_FLAG: "true"})
    assert built.returncode == 0, built.stderr
    assert _chunks(out), "the build wrote no chunk"
    assert _holding(out, V2_REQUESTS + PUBLIC_ONLY + LOCAL_ONLY) == set()


# --- the image's bundle check, on the real builds --------------------------------------------


def _image_of(tmp_path: Path, dist: Path, public: Path) -> Path:
    """An image's ``frontend`` folder made of two builds, as the Dockerfile copies them."""
    root = tmp_path / "app"
    shutil.copytree(dist, root / "frontend" / "dist")
    shutil.copytree(public, root / "frontend" / "public-v2")
    return root


def _bundle_problems(root: Path) -> list[str]:
    from scripts import verify_deploy_bundle as bundle

    problems = bundle.Problems()
    bundle.check_bundles(root, problems, [])
    for path in sorted((root / "frontend").rglob("*")):
        if path.is_file() and not bundle._bundle_file(path.relative_to(root / "frontend").parts):
            problems.add(f"not a served file: {path.relative_to(root)}")
    return list(problems)


@_built(DIST, "npm run build")
@_built(PUBLIC, "npm run build:public-v2")
def test_the_image_check_passes_the_real_default_and_public_builds(tmp_path):
    assert _bundle_problems(_image_of(tmp_path, DIST, PUBLIC)) == []


@_built(DIST, "npm run build")
@_built(PREVIEW, "npm run build:v2-preview")
def test_the_image_check_refuses_the_local_preview_build_as_the_public_one(tmp_path):
    assert sorted(_bundle_problems(_image_of(tmp_path, DIST, PREVIEW))) == [
        "frontend/public-v2 holds the local V2 Preview's words: it is not the public V2 build",
        "frontend/public-v2 is not the public V2 build: it has no session",
    ]


@_built(DIST, "npm run build")
@_built(PUBLIC, "npm run build:public-v2")
def test_the_image_check_refuses_the_builds_swapped_or_doubled(tmp_path):
    assert sorted(_bundle_problems(_image_of(tmp_path / "swapped", PUBLIC, DIST))) == [
        "frontend/dist makes V2 requests: it is not the default build",
        "frontend/public-v2 is not the public V2 build: it has no session",
    ]
    assert _bundle_problems(_image_of(tmp_path / "default-twice", DIST, DIST)) == [
        "frontend/public-v2 is not the public V2 build: it has no session"
    ]
