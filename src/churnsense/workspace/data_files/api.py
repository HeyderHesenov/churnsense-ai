"""``POST /api/v2/imports/files``: the seven files checked together, kept nowhere.

It follows the one-file check next door (``churnsense.workspace.api``): the same guards, the same
parser that never touches the disk, the upload body limit, the ``batch`` budget and one of the
service's batch slots, taken once the body has arrived. The files come in one request, each in the
form field of its name, and are gone when the response is sent. Whoever changes a mapping or a
choice sends the files again: the server remembers nothing. A log line holds counts alone - no
value, no name of a file as it was sent, no name of a column.

``GET /api/v2/imports/example`` is the same answer for the seven example files. They are too large
for a request (79 MB), so their answers, one for every choice, are worked out when the site's data
file is built (``churnsense.saas_site.example``) and only read here. ``.../example/files`` is a
small part of them, to download and send back. Both exist only where the generated history is shown.
"""

from __future__ import annotations

import logging
from typing import Annotated, Any, Final, cast, get_args

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import FormData, UploadFile
from starlette.formparsers import MultiPartException

from churnsense.api import middleware
from churnsense.api.schemas import ErrorResponse
from churnsense.api.state import batch_slot
from churnsense.config import Config, load_config
from churnsense.exceptions import SchemaValidationError
from churnsense.workspace.api import FIELD_BYTES, PREFIX, InMemoryParser, _local_only
from churnsense.workspace.data_files import columns, contracts
from churnsense.workspace.data_files import schemas as out
from churnsense.workspace.data_files.checks import Checker
from churnsense.workspace.workbench_api import history

logger = logging.getLogger(__name__)

FILES_PATH: Final = f"{PREFIX}/imports/files"
EXAMPLE_PATH: Final = f"{PREFIX}/imports/example"
SAMPLE_PATH: Final = f"{PREFIX}/imports/example/files"
#: Data rows the files may have together. Five megabytes of ordinary rows are about 95,000; the
#: limit is for files made of very short ones (docs/V2_DATA_HUB_PREVIEW.md has the measurements).
MAX_ROWS: Final = 150_000

_MAPPINGS: Final = {f"mapping.{name}": name for name in contracts.FILES}
_STATUS: Final = "status_mapping.invoices"
_CHOICES: Final[dict[str, tuple[str, ...]]] = {
    "date_order": get_args(out.DateOrder),
    "negative_amounts": get_args(out.NegativeAmounts),
}
_TEXTS: Final = frozenset({*_MAPPINGS, _STATUS, *_CHOICES})
_FIELDS: Final = _TEXTS | set(contracts.FILES)
_FORM_RULE: Final = (
    f"send each file in the form field of its name ({', '.join(contracts.FILES)}), once, and at "
    f"most the text fields 'mapping.<file>', '{_STATUS}', 'date_order' and 'negative_amounts', "
    f"each under {FIELD_BYTES // 1024} KB"
)


async def _form(request: Request, cfg: Config) -> tuple[dict[str, bytes], dict[str, str]]:
    """The files' bytes and the text fields, read in memory and checked."""
    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise SchemaValidationError("send the files as multipart/form-data")
    limit = cfg.api.max_upload_bytes
    spool = limit + middleware.MULTIPART_OVERHEAD_BYTES
    form: FormData | None = None
    try:
        try:
            parser = InMemoryParser(
                request, spool, max_files=len(contracts.FILES), max_fields=len(_TEXTS)
            )
            form = await parser.parse()
        except (MultiPartException, ValueError):
            # As the one-file check does: the parser's own text is not repeated.
            raise SchemaValidationError(f"the form could not be read: {_FORM_RULE}") from None
        sent = [name for name, _ in form.multi_items()]
        if len(set(sent)) != len(sent) or set(sent) - _FIELDS:
            raise SchemaValidationError(f"a form field is unknown or sent twice: {_FORM_RULE}")
        files: dict[str, bytes] = {}
        texts: dict[str, str] = {}
        for name, value in form.multi_items():
            if isinstance(value, UploadFile) != (name in contracts.FILES):
                raise SchemaValidationError(f"a form field is of the wrong kind: {_FORM_RULE}")
            if isinstance(value, UploadFile):
                files[name] = await value.read(limit + 1)
            else:
                texts[name] = value
        if sum(map(len, files.values())) > limit:
            raise HTTPException(
                status_code=413,
                detail=f"The files exceed the {limit / 1_048_576:.0f} MB limit together.",
            )
        for name, allowed in _CHOICES.items():
            if name in texts and texts[name] not in allowed:
                raise SchemaValidationError(f"'{name}' must be one of {list(allowed)}")
        return files, texts
    finally:
        if form is not None:
            await form.close()


def check_files(
    files: dict[str, bytes], texts: dict[str, str], *, max_columns: int, max_rows: int = MAX_ROWS
) -> out.FilesCheckResponse:
    """Every file read, then all of them judged together."""
    if absent := [name for name in contracts.REQUIRED_FILES if name not in files]:
        raise SchemaValidationError(
            "two files are required", [f"{name}.csv is missing" for name in absent]
        )
    found: list[columns.DataFile | columns.Unread] = []
    left = max_rows
    for name in contracts.FILES:
        if name not in files:
            continue
        one = columns.read(
            name,
            files[name],
            max_columns=max_columns,
            max_rows=max_rows,
            mapping_text=texts.get(f"mapping.{name}"),
            status_mapping_text=texts.get(_STATUS) if name == "invoices" else None,
        )
        found.append(one)
        if isinstance(one, columns.DataFile):
            left -= one.rows
            if left < 0:
                raise SchemaValidationError(
                    "too many rows", [f"the files have more than {max_rows:,} data rows together"]
                )
    answer = Checker(found).answer(
        cast(Any, texts.get("date_order")), cast(Any, texts.get("negative_amounts"))
    )
    logger.info(
        "v2 files check: files=%d rows=%d problems=%s",
        len(found),
        sum(report.rows for report in answer.files),
        answer.result.problems if answer.result else None,
    )
    return answer


def _in_slot(files: dict[str, bytes], texts: dict[str, str], cfg: Config) -> Response:
    with batch_slot():
        answer = check_files(files, texts, max_columns=cfg.api.max_upload_columns)
        return Response(answer.model_dump_json(), media_type="application/json")


#: With no guard of its own, as ``churnsense.workspace.api.routes``.
routes = APIRouter()
#: The example's: installed only where the generated history is shown.
example_routes = APIRouter()
#: The example's reads spend the ``query`` budget, as the other reads of the history do.
QUERY_PATHS: Final = frozenset({EXAMPLE_PATH, SAMPLE_PATH})

_TEXT = {"type": "string"}
_FORM_SCHEMA = {
    "requestBody": {
        "required": True,
        "content": {
            "multipart/form-data": {
                "schema": {
                    "type": "object",
                    "required": list(contracts.REQUIRED_FILES),
                    "properties": {
                        **{
                            name: {
                                "type": "string",
                                "format": "binary",
                                "description": f"{name}.csv, UTF-8, one header row. Fields: "
                                f"{', '.join(f.name for f in contracts.CONTRACTS[name])}.",
                            }
                            for name in contracts.FILES
                        },
                        **{
                            name: {
                                **_TEXT,
                                "description": 'JSON object {"source column": "field"} for '
                                f"{file}.csv. When sent, it is complete and the only mapping used.",
                            }
                            for name, file in _MAPPINGS.items()
                        },
                        _STATUS: {
                            **_TEXT,
                            "description": 'JSON object {"source status value": "status"}.',
                        },
                        **{
                            name: {**_TEXT, "enum": list(allowed)}
                            for name, allowed in _CHOICES.items()
                        },
                    },
                }
            }
        },
    }
}


@routes.post(
    "/imports/files",
    response_model=out.FilesCheckResponse,
    responses={status: {"model": ErrorResponse} for status in (400, 403, 404, 413, 422, 429, 500)},
    openapi_extra=_FORM_SCHEMA,
)
async def check_data_files(request: Request) -> Response:
    """Check up to seven files together: each of them, and how they fit.

    Stateless: nothing is stored, logged or committed. A file that cannot be read is told as such
    among the others (``files[].unreadable``); a request that cannot be is a 422.
    """
    cfg = load_config()
    files, texts = await _form(request, cfg)
    return await run_in_threadpool(_in_slot, files, texts, cfg)


@example_routes.get(
    "/imports/example",
    response_model=out.FilesCheckResponse,
    responses={status: {"model": ErrorResponse} for status in (403, 404, 422, 429)},
)
def example_files(
    shown: Annotated[Any, Depends(history)],
    date_order: Annotated[out.DateOrder | None, Query()] = None,
    negative_amounts: Annotated[out.NegativeAmounts | None, Query()] = None,
) -> Response:
    """The result for the seven example files, worked out when the site was built."""
    return shown.files_example(date_order, negative_amounts)


@example_routes.get(
    "/imports/example/files",
    response_class=Response,
    responses={
        200: {"content": {"application/zip": {"schema": {"type": "string", "format": "binary"}}}},
        **{status: {"model": ErrorResponse} for status in (403, 404, 429)},
    },
)
def example_files_to_try(shown: Annotated[Any, Depends(history)]) -> Response:
    """A small part of the example files, as seven CSVs in one ZIP: to unpack and check."""
    return shown.files_to_try()


#: The local preview's: a local deployment only, on every request.
router = APIRouter(tags=["v2 data hub preview"], dependencies=[Depends(_local_only)])
router.include_router(routes)
example_router = APIRouter(tags=router.tags, dependencies=router.dependencies)
example_router.include_router(example_routes)
