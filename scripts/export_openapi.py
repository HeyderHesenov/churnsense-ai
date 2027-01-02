"""Print the API's OpenAPI schema as stable JSON.

The front end's TypeScript types are generated from this output
(`npm run openapi` in frontend/), and CI regenerates them and fails if the
committed file differs - so the browser's idea of every response shape is the
server's, never a hand-written copy.

With ``--v2-history`` the schema has the addresses that only the generated history has as
well (the cohorts, an account's 52 weeks, the forecast). It says what they answer, not with which data:
the history's file is neither needed nor opened.
"""

from __future__ import annotations

import json
import sys

from churnsense.workspace import accounts


def main(argv: list[str]) -> int:
    if argv == ["--v2-history"]:
        accounts.history_shown = lambda: True
        accounts.forecast_shown = lambda: True
        accounts.chosen = lambda: accounts.of(accounts.GENERATED)
    elif argv:
        raise SystemExit("usage: export_openapi.py [--v2-history]")
    from churnsense.api.main import app  # what it serves is decided as it is imported

    json.dump(app.openapi(), sys.stdout, indent=2, sort_keys=True)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
