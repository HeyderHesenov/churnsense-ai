"""No user-visible string claims a cause.

Attributions say what moved *the model's estimate*; associations say what went
together in one historical snapshot. Neither licenses "causes", "drives" or
"will prevent". The SHAP narrative has its own test (test_explainability.py);
this one covers everything else a person reads: the API's OpenAPI text, its
fixed messages and caveats, and - once built - the front end's own bundle.
"""

# Azerbaijani (ı) and Russian (Cyrillic) words are meant here, not look-alikes of Latin letters.
# ruff: noqa: RUF001, RUF003

from __future__ import annotations

import ast
import json
import os
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]

#: Phrases that assert causation or certainty. Word-bounded and case-blind.
CAUSAL = re.compile(
    r"\b(causes|caused by|causing|drives?|driven by|driving|will prevent|prevents?|leads? to|"
    r"guarantees?|guaranteed)\b",
    re.IGNORECASE,
)

#: The same rule in the interface's Azerbaijani and Russian (frontend/src/test/wording.ts):
#: verbs and phrases that make one thing the cause of another, or promise an outcome. A noun
#: that names the idea to deny it ("səbəb iddiası deyil", "не утверждение о причине") is not.
CAUSAL_AZ = re.compile(
    r"(səbəb ol(ur|ub|an|acaq|du)|səbəbindən|səbəbiylə|nəticəsində|gətirib çıxar|zəmanət|"
    r"qarşısını al(ır|acaq))",
    re.IGNORECASE,
)
CAUSAL_RU = re.compile(
    r"(вызыва(ет|ют|ло|л)|вызвал|привод(ит|ят) к|привел[аио]? к|привёл к|из-за|"
    r"является причиной|являются причиной|гарантир|предотвра)",
    re.IGNORECASE,
)


def _offending(text: str) -> list[str]:
    return sorted({m.group(0).lower() for m in CAUSAL.finditer(text)})


def _offending_translated(text: str) -> list[str]:
    found = [*CAUSAL_AZ.finditer(text), *CAUSAL_RU.finditer(text)]
    return sorted({m.group(0).lower() for m in found})


def _unescaped(code: str) -> str:
    """A bundle's text with any ``\\uXXXX`` escape written as its letter."""
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), code)


def _string_literals(path: Path) -> list[str]:
    """The string literals in ``path`` that are not docstrings: messages, details, captions."""
    tree = ast.parse(path.read_text(encoding="utf-8"))
    docstrings = {
        id(node.body[0].value)
        for node in ast.walk(tree)
        if isinstance(node, ast.Module | ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef)
        and node.body
        and isinstance(node.body[0], ast.Expr)
        and isinstance(node.body[0].value, ast.Constant)
    }
    return [
        node.value
        for node in ast.walk(tree)
        if isinstance(node, ast.Constant)
        and isinstance(node.value, str)
        and id(node) not in docstrings
    ]


def test_the_translated_patterns_catch_what_they_are_for():
    assert _offending_translated("Müqavilə itkiyə səbəb olur") == ["səbəb olur"]
    assert _offending_translated("Срок приводит к оттоку из-за цены") == ["из-за", "приводит к"]
    assert _offending_translated("Ehtimal oxşarlıqdır, səbəb iddiası deyil.") == []
    assert _offending_translated("а не утверждение о причине") == []


def test_the_patterns_catch_what_they_are_for():
    assert _offending("Tenure drives churn and guarantees retention") == ["drives", "guarantees"]
    assert _offending("Which attributes drive the output, and what leads to churn") == [
        "drive",
        "leads to",
    ]
    assert _offending("Contracts prevent churn") == ["prevent"]
    # A cause is named only to say none is identified; "preventDefault" is code, not a claim.
    assert not _offending("Tenure raises the estimate; nothing here identifies a cause")
    assert not _offending("event.preventDefault()")


def test_the_openapi_text_makes_no_causal_claim():
    from churnsense.api.main import app

    assert not _offending(json.dumps(app.openapi()))


@pytest.mark.parametrize(
    "path",
    [
        *sorted((ROOT / "src" / "churnsense" / "api").glob("*.py")),
        ROOT / "src" / "churnsense" / "book.py",
        # V2: the Data Hub preview's and the Retention Workbench's messages and notes.
        *sorted((ROOT / "src" / "churnsense" / "workspace").glob("*.py")),
    ],
    ids=lambda p: p.name,
)
def test_no_message_or_caption_the_api_sends_makes_a_causal_claim(path: Path):
    text = "\n".join(_string_literals(path))
    assert not _offending(text), path.name


def test_the_fixed_caveats_make_no_causal_claim():
    from churnsense.api.main import LIMITATIONS
    from churnsense.book import WITHHELD_REASONS
    from churnsense.data.schema import model_input_columns
    from churnsense.evaluation.threshold import DISCLAIMER
    from churnsense.explainability.shap_explain import CAVEAT
    from churnsense.models.predict import upload_rules

    fixed = [
        *LIMITATIONS,
        *WITHHELD_REASONS.values(),
        DISCLAIMER,
        CAVEAT,
        *upload_rules(model_input_columns()),
        *upload_rules(model_input_columns(include_total_charges=False)),
    ]
    for text in fixed:
        assert not _offending(text), text


def _bundle_files() -> list[Path]:
    """The built front end's own code: every chunk but the third-party vendor one."""
    assets = ROOT / "frontend" / "dist" / "assets"
    return [p for p in sorted(assets.glob("*.js")) if not p.name.startswith("vendor")]


#: Set where a build has just been made (CI's e2e job): a missing bundle is
#: then a failure, never a quiet skip.
_BUILD_REQUIRED = os.environ.get("CHURNSENSE_REQUIRE_FRONTEND_BUILD") == "1"


@pytest.mark.skipif(
    not _BUILD_REQUIRED and not _bundle_files(),
    reason="the front end is not built (make frontend)",
)
def test_the_built_front_end_makes_no_causal_claim():
    files = _bundle_files()
    assert files, "frontend/dist/assets holds none of the app's own chunks"
    offenders = {p.name: found for p in files if (found := _offending(p.read_text()))}
    assert not offenders, offenders


@pytest.mark.skipif(
    not _BUILD_REQUIRED and not _bundle_files(),
    reason="the front end is not built (make frontend)",
)
def test_the_built_front_end_makes_no_causal_claim_in_azerbaijani_or_russian():
    files = _bundle_files()
    assert files, "frontend/dist/assets holds none of the app's own chunks"
    texts = {p.name: _unescaped(p.read_text()) for p in files}
    # The dictionaries are in the bundle, so the scan below reads them.
    assert any("Обзор для руководства" in text for text in texts.values())
    assert any("Rəhbərlik icmalı" in text for text in texts.values())
    offenders = {
        name: found for name, text in texts.items() if (found := _offending_translated(text))
    }
    assert not offenders, offenders
