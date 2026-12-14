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

**What the open gate serves:** the V2 page addresses
(``churnsense.api.spa.V2_PAGES``) and the public V2 API:
``POST``/``DELETE /api/v2/session`` plus ``/api/v2/workflow/*``.
The session endpoints create and revoke the caller's anonymous session.
Every workflow route requires a usable session and holds a lease on that
visitor's own workspace for the route's work. No Data Hub upload or
Workbench read is served yet. The page routes call ``require`` on every
request, so routes mounted by hand still answer 404 while the gate is shut.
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
