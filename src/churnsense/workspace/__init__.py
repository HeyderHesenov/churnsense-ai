"""ChurnSense V2: the B2B SaaS workspace domain, kept apart from the V1 telecom demo.

Nothing here imports the telecom contract (``churnsense.data.schema``), the book,
the model or the evaluation code, and nothing in V1 depends on this package
beyond ``churnsense.api.main`` calling ``api.install``, which serves no route
unless the local preview is switched on (``docs/V2_DATA_HUB_PREVIEW.md``).

M1 is the Data Hub import preview: a CSV of account snapshots is mapped to the
canonical contract (``contract``), validated (``validate``) and summarised.
Nothing is stored - no database, no file, no cache - and nothing is committed.

M2 is Customer Intelligence and the Retention Workbench (``workbench_api``),
behind the same switch: a deterministic synthetic dataset (``synthetic``),
assessed by transparent rules (``risk``) - not a model, and no probability - and
reported with per-currency exact MRR (``portfolio``). It reads nothing the
preview was sent; the preview keeps nothing (``docs/V2_RETENTION_WORKBENCH.md``).

M3 is the Retention Action Center: a fixed playbook catalog keyed to M2's
indicator codes, the lifecycle of a retention task with human approval before
work starts, and its typed contracts (``action_*``), which stay pure - no clock,
no storage, no identity (``docs/V2_RETENTION_ACTION_CENTER.md``).

M4 is the Measure step: recorded account outcomes, exact per-currency logo
retention, GRR and NRR, the link of a completed task to a later outcome (in time,
not as a cause), and two-arm experiments with a descriptive analysis only
(``outcome_schemas``, ``retention_metrics``, ``experiment_*``), pure as M3's
(``docs/V2_RETENTION_IMPACT_EXPERIMENTS.md``).

The local workflow preview (``workflow``, ``workflow_api``, ``workflow_store``)
makes M3 and M4 operational on one machine: routes behind a switch of their own
(``CHURNSENSE_V2_WORKFLOW_PREVIEW=1``) on top of the preview's, a fixed fictional
reviewer instead of authentication, a simulated date on the synthetic timeline,
and a local SQLite file. Never in a public demo, never with real customer data.
"""
