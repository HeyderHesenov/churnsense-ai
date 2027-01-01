"""The seven files' check as the page words it: every sentence the server writes, and every code.

The page shows the server's sentences in the reader's language by looking them up whole
(``frontend/src/v2/pages/dataFiles``), and a row problem by its code. One changed here and not
there would be shown in English to everybody, so the two are held together.
"""

from __future__ import annotations

import ast
import json
import re
from pathlib import Path

import pytest

from churnsense.config import PROJECT_ROOT
from churnsense.workspace.data_files import checks, columns
from tests.data_files_csv import answers

PAGES = PROJECT_ROOT / "frontend" / "src" / "v2" / "pages"
CODES = re.compile(r"^  (\w+):", re.MULTILINE)


def _messages() -> str:
    """Both dictionaries' text, with every quoted source as it reads."""
    text = "".join((PAGES / p / "messages.ts").read_text("utf-8") for p in ("dataHub", "dataFiles"))
    return text.replace("\\'", "'")


@pytest.mark.parametrize(
    "sentence",
    [
        *checks.DEFINITIONS.values(),
        checks.NOTE_KEPT_NOWHERE,
        checks.NOTE_EXAMPLE,
        checks.NOTE_REPEATS,
        checks.NOTE_NO_CORE,
        checks.NOTE_TRIM,
        checks.NOTE_CURRENCY,
    ],
)
def test_the_page_has_every_sentence_the_server_writes(sentence):
    text = _messages()
    assert f"'{sentence}'" in text or json.dumps(sentence, ensure_ascii=False) in text


def _codes(module) -> set[str]:
    """What the module passes as the code of a ``Group`` (second) or a ``Fault`` (first)."""
    found = set()
    for node in ast.walk(ast.parse(Path(module.__file__).read_text("utf-8"))):
        if not (isinstance(node, ast.Call) and isinstance(node.func, ast.Name)):
            continue
        at = {"Group": 1, "Fault": 0}.get(node.func.id)
        if at is not None and isinstance(node.args[at], ast.Constant):
            found.add(node.args[at].value)
    return found


def test_the_page_words_every_problem_by_its_code():
    worded = set()
    for page in ("dataHub", "dataFiles"):
        worded |= set(CODES.findall((PAGES / page / "issues.ts").read_text("utf-8")))
    codes = _codes(checks) | _codes(columns)
    assert {"orphan_account", "invalid_date"} <= codes  # the reader above finds them
    assert codes - worded == set()


def test_the_page_is_tested_with_what_the_server_answers_now():
    kept = PAGES.parent / "test" / "dataFiles.fixtures.json"
    assert json.loads(kept.read_text("utf-8")) == answers(), answers.__doc__
