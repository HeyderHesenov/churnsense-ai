"""``POST /api/v2/imports/preview`` - a validation-only preview of a CSV, kept nowhere.

**Two guards, one route.** ``routes`` holds the preview with no guard of its own, and is
never included in an application as it is. ``router`` is the local preview's (below);
``churnsense.workspace.public_api`` includes ``routes`` behind the public synthetic V2
gate instead (``public_gate.require``, on every request), where it needs no demo session
and makes no workspace. Either way the route is the same: it reads, checks and answers,
and stores, imports or remembers nothing. It is meant for synthetic or test files; it
cannot tell whether a file holds real customer data, and does not try.

**The local preview.** The same gate serves the Retention Workbench's reads (``workbench_api``): ``install``
adds them with the preview, or adds neither. The M3/M4 workflow preview
(``workflow_api``) needs this gate **and** its own switch,
``CHURNSENSE_V2_WORKFLOW_PREVIEW=1``; without it nothing under ``/api/v2/workflow``
exists.

**Locally: off unless switched on, and never in a public demo.** ``install`` adds the
local route only when both hold:

* the environment sets ``CHURNSENSE_V2_DATA_HUB_PREVIEW=1`` (exactly ``1``), and
* the configuration's ``deployment.mode`` is ``local``.

Anything else - the variable unset, any other value, or ``public_demo`` with
the variable set - leaves the route out of the application altogether: it is
not routed, not in the OpenAPI schema and not in ``/docs``. The variable set
in a public demo is logged as an error and changes nothing else; the service
starts as it always has. The local router checks the mode again on every request, so
mounting it by hand cannot serve it in a public demo either.

Every request still passes the service's own layers first
(``churnsense.api.middleware``): the peer check (loopback, or the trusted proxy of a
deployment), the allowed hosts and origins, the upload body limit and the batch budget -
both of which the installing application registers for this path, locally or in public -
and then one of the service's shared batch slots (``churnsense.api.state.batch_slot``).

**Nothing is written.** Starlette spools an uploaded file over 1 MB to a
temporary file on disk, so the form is parsed here by a parser whose spool
never rolls over before the body limit: the upload stays in memory, for this
request only, and is gone when the response is sent.
"""

from __future__ import annotations

import logging
import os
from collections.abc import Mapping
from typing import Final

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import FormData, UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from churnsense.api import middleware
from churnsense.api.schemas import ErrorResponse
from churnsense.api.state import batch_slot
from churnsense.config import Config, load_config
from churnsense.exceptions import SchemaValidationError
from churnsense.workspace import schemas as out
from churnsense.workspace.preview import Limits, build_preview

logger = logging.getLogger(__name__)

#: The environment variable that switches the preview on, in a local deployment only.
FLAG: Final = "CHURNSENSE_V2_DATA_HUB_PREVIEW"
PREFIX: Final = "/api/v2"
PREVIEW_PATH: Final = f"{PREFIX}/imports/preview"
#: The form's fields: the file, and two optional JSON objects.
FORM_FIELDS: Final = frozenset({"file", "mapping", "status_mapping"})
#: The largest mapping or status mapping a form field may hold.
FIELD_BYTES: Final = 64 * 1024


def preview_enabled(environ: Mapping[str, str] | None = None, cfg: Config | None = None) -> bool:
    """Whether this process serves the preview: the flag is exactly ``1`` and the mode is local."""
    value = (os.environ if environ is None else environ).get(FLAG)
    if value is None or value == "":
        return False
    if value != "1":
        logger.error("%s must be exactly 1 to enable the V2 Data Hub preview; it stays off", FLAG)
        return False
    mode = (cfg or load_config()).deployment.mode
    if mode != "local":
        logger.error(
            "%s is set but deployment.mode is %s: the V2 Data Hub preview is served only in "
            "a local deployment, so it stays off",
            FLAG,
            mode,
        )
        return False
    return True


def _local_only() -> None:
    """Refuse the route wherever the deployment is not local, however it was mounted."""
    if load_config().deployment.mode != "local":
        raise HTTPException(status_code=404, detail="Not Found")


class InMemoryParser(MultiPartParser):
    """Starlette's multipart parser with a spool that never reaches the disk.

    ``BodySizeLimit`` refuses any body over the upload limit before it is read,
    so a spool as large as that limit is never rolled over to a file.
    """

    def __init__(
        self, request: Request, spool_bytes: int, *, max_files: int, max_fields: int
    ) -> None:
        super().__init__(
            request.headers,
            request.stream(),
            max_files=max_files,
            max_fields=max_fields,
            max_part_size=FIELD_BYTES,
        )
        self.spool_max_size = spool_bytes


async def _form(request: Request, cfg: Config) -> tuple[bytes, str | None, str | None]:
    """The upload's bytes and its two optional fields, read in memory and checked."""
    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise SchemaValidationError("send the file as multipart/form-data in a field named 'file'")
    spool = cfg.api.max_upload_bytes + middleware.MULTIPART_OVERHEAD_BYTES
    form: FormData | None = None
    try:
        try:
            parser = InMemoryParser(request, spool, max_files=1, max_fields=len(FORM_FIELDS) - 1)
            form = await parser.parse()
        except (MultiPartException, ValueError):
            # A malformed body (python-multipart's errors are ValueErrors) or a breach of
            # the parser's limits. Their own text is not repeated.
            raise SchemaValidationError(
                "the form could not be read: send one file in 'file' and at most the "
                f"fields 'mapping' and 'status_mapping', each under {FIELD_BYTES // 1024} KB"
            ) from None
        if unknown := sorted(set(form.keys()) - FORM_FIELDS):
            raise SchemaValidationError(
                f"unexpected form field(s): {len(unknown)}; the form takes 'file', 'mapping' "
                "and 'status_mapping' only"
            )
        file = form.get("file")
        if not isinstance(file, UploadFile):
            raise SchemaValidationError("send the CSV as a file in a form field named 'file'")
        payload = await file.read(cfg.api.max_upload_bytes + 1)
        if len(payload) > cfg.api.max_upload_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds the {cfg.api.max_upload_bytes / 1_048_576:.0f} MB limit.",
            )
        fields = {}
        for name in ("mapping", "status_mapping"):
            value = form.get(name)
            if value is not None and not isinstance(value, str):
                raise SchemaValidationError(f"'{name}' must be a text field holding a JSON object")
            fields[name] = value
        return payload, fields["mapping"], fields["status_mapping"]
    finally:
        if form is not None:
            await form.close()


def _preview_in_slot(
    payload: bytes, cfg: Config, mapping: str | None, statuses: str | None
) -> out.ImportPreviewResponse:
    """The preview, computed while holding one of the service's batch slots."""
    with batch_slot():
        return build_preview(
            payload,
            Limits(max_columns=cfg.api.max_upload_columns, max_rows=cfg.api.max_batch_rows),
            mapping,
            statuses,
        )


#: The preview, with no guard of its own: never included in an application as it is.
#: ``router`` includes it for the local preview; ``churnsense.workspace.public_api`` behind
#: the public gate.
routes = APIRouter()

_FORM_SCHEMA = {
    "requestBody": {
        "required": True,
        "content": {
            "multipart/form-data": {
                "schema": {
                    "type": "object",
                    "required": ["file"],
                    "properties": {
                        "file": {
                            "type": "string",
                            "format": "binary",
                            "description": "CSV of account snapshots, UTF-8, one header row.",
                        },
                        "mapping": {
                            "type": "string",
                            "description": 'JSON object {"source column": "canonical field"}. '
                            "When sent, it is complete and the only mapping used.",
                        },
                        "status_mapping": {
                            "type": "string",
                            "description": 'JSON object {"source status value": "canonical '
                            'status"}.',
                        },
                    },
                }
            }
        },
    }
}


@routes.post(
    "/imports/preview",
    response_model=out.ImportPreviewResponse,
    responses={status: {"model": ErrorResponse} for status in (400, 403, 404, 413, 422, 429, 500)},
    openapi_extra=_FORM_SCHEMA,
)
async def import_preview(request: Request) -> out.ImportPreviewResponse:
    """Map and validate a CSV of account snapshots, and report what it would import.

    Stateless: nothing is stored, logged or committed. A file or a mapping that
    cannot be read at all is a 422 with every reason; a readable file gets a
    preview, its invalid rows rejected with their reasons.
    """
    cfg = load_config()
    payload, mapping, statuses = await _form(request, cfg)
    # The slot is taken after the body has arrived, as V1's batch scoring takes it.
    return await run_in_threadpool(_preview_in_slot, payload, cfg, mapping, statuses)


#: The local preview's route: a local deployment only (``_local_only``, on every request).
router = APIRouter(tags=["v2 data hub preview"], dependencies=[Depends(_local_only)])
router.include_router(routes)


def install(
    app: FastAPI, environ: Mapping[str, str] | None = None, cfg: Config | None = None
) -> bool:
    """Add the preview and the Workbench to ``app`` if ``preview_enabled``; whether they were.

    ``environ`` and ``cfg`` default to the process's environment and configuration.
    """
    if not preview_enabled(environ, cfg):
        return False
    # Imported here: workbench_api imports this module's gate, so it cannot be imported above.
    from churnsense.workspace import accounts, forecast_api, workbench_api
    from churnsense.workspace.data_files import api as data_files_api

    accounts.chosen()  # a missing or a foreign file of the history: the preview does not start
    app.include_router(router, prefix=PREFIX)
    app.include_router(data_files_api.router, prefix=PREFIX)
    app.include_router(workbench_api.router, prefix=PREFIX)
    queries = {PREFIX + path for path in workbench_api.QUERY_PATHS}
    if accounts.history_shown():
        app.include_router(workbench_api.history_router, prefix=PREFIX)
        queries |= {PREFIX + path for path in workbench_api.HISTORY_QUERY_PATHS}
        queries |= data_files_api.QUERY_PATHS
        app.include_router(data_files_api.example_router, prefix=PREFIX)
    if accounts.forecast_shown():
        app.include_router(forecast_api.router, prefix=PREFIX)
        queries |= {PREFIX + path for path in forecast_api.QUERY_PATHS}
    middleware.add_local_paths(
        app,
        uploads={PREVIEW_PATH, data_files_api.FILES_PATH},
        queries=queries,
    )
    logger.warning(
        "the V2 Data Hub preview is enabled at %s, with the Retention Workbench under %s: "
        "local only, synthetic or test data only",
        PREVIEW_PATH,
        PREFIX,
    )
    # The M3/M4 workflow has a switch of its own on top of this one (workflow_api.FLAG).
    from churnsense.workspace import workflow_api

    workflow_api.install(app, environ, cfg)
    return True
