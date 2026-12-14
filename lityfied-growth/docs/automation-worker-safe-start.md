# Migration-free automation start path (staging review only)

From `lityfied-growth`, the safe default is `python -m tools.automation_worker_start` (equivalent to `--validate-only`). Supply an existing approved read-only DSN privately. The process exits after the read-only schema verdict and does not import the worker.

The normal processing path requires **both** `--run` and `LITYFIED_AUTOMATION_PROCESSING=reviewed-and-authorized`. Schema preflight completes before importing `app.worker.run`; do not call `python -m app.worker` or `app.startup`. Do not set the opt-in under a no-write or no-provider policy: normal processing writes job lease and campaign state and can dispatch email, SMS, webhooks, publishing and AI work. The startup check is a point-in-time schema check, not a continuing lock or a job/provider authorization check.

Use a reviewed image with **this module as its actual image entrypoint** if ever approved. The existing image's `app.startup` entrypoint runs migrations before the Render Docker Command, so changing only Docker Command is not safe. The separate audit Dockerfile intentionally never starts processing. Do not point either to unverified database bindings, use existing broad owner credentials, restart a production worker, or change live settings based on this branch alone.

Local test: `python -m unittest discover -s tests -p test_automation_worker_start.py`.
