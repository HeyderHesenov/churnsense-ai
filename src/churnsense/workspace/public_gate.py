"""The public synthetic V2 gate: whether this service shows the V2 workspace to the public.

**One decision, read from the configuration alone.** The gate is open only when the
configuration states all three of:

* ``deployment.v2: public_synthetic``,
* ``deployment.mode: public_demo``, and
* ``deployment.customer_records: synthetic``.

``churnsense.config.Deployment`` already refuses to load ``public_synthetic`` beside
any other mode or records; ``enabled`` checks all three again, so a configuration
built some other way still fails closed. No environment variable is read: the local
preview's switches (``CHURNSENSE_V2_DATA_HUB_PREVIEW``,
``CHURNSENSE_V2_WORKFLOW_PREVIEW``) neither open this gate nor are opened by it.

**Not the local preview's gate.** That one (``churnsense.workspace.api``) needs its
environment switch and ``deployment.mode: local``, and is never on in a public demo;
this one is never on in a local deployment. One process can have at most one of the
two open, and neither changes the other's routes.

**What the open gate serves** (``churnsense.workspace.public_api``):

1. The V2 page addresses (``churnsense.api.spa.V2_PAGES``), and the public build's own
   address of the dashboard's overview (``churnsense.api.spa.PUBLIC_V2_DASHBOARD_PAGES``).
2. ``POST``/``DELETE /api/v2/session``: they create and revoke the caller's anonymous
   session.
3. ``/api/v2/workflow/*``: every workflow route requires a usable session and holds a
   lease on that visitor's own workspace for the route's work.
4. ``GET /api/v2/portfolio/summary``, ``/api/v2/accounts`` and
   ``/api/v2/accounts/{account_id}``: stateless reads of the synthetic book, generated
   per request; no session is needed and no workspace is touched.
5. ``POST /api/v2/imports/preview`` and ``POST /api/v2/imports/files``: validation-only
   checks of one CSV and of up to seven together, read in memory and then discarded -
   nothing is stored or imported; no session is needed and no workspace is made.
6. ``GET /api/v2/imports/example`` and ``.../example/files``, only where the generated
   history is shown: what that check says of the seven example files, and a small part of
   them to download. Both are read from the site's file.

Every one of these routes calls ``require`` on every request, so a route mounted by hand
still answers 404 while the gate is shut.
"""

from __future__ import annotations

from typing import Final

from fastapi import HTTPException

from churnsense.config import Config, load_config

#: The ``deployment.v2`` value that opens the gate.
PUBLIC_SYNTHETIC: Final = "public_synthetic"


def enabled(cfg: Config | None = None) -> bool:
    """Whether the public synthetic V2 gate is open under ``cfg`` (the loaded configuration)."""
    deployment = (cfg or load_config()).deployment
    return (
        deployment.v2 == PUBLIC_SYNTHETIC
        and deployment.mode == "public_demo"
        and deployment.customer_records == "synthetic"
    )


def require() -> None:
    """Refuse a request with 404 unless the gate is open, however its route was mounted."""
    if not enabled():
        raise HTTPException(status_code=404, detail="Not Found")
