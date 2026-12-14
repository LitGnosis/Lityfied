"""Standalone migration-free automation launcher. Do not call app.startup."""
import os
import sys
from tools.worker_schema_preflight import verify_database

# Validation-only is the default; no worker is imported in that mode. Replacing
# the image ENTRYPOINT is mandatory: a Render dockerCommand override alone does
# not remove a baked app.startup entrypoint.
def load_worker():
    from app.worker import run
    return run

def launch(args, env, *, preflight=verify_database, worker_factory=load_worker, out=print):
    args=tuple(args)
    if args not in ((), ("--validate-only",), ("--run",)):
        out("FAIL CLOSED: unsupported automation startup mode")
        return 2
    process=args == ("--run",)
    if process and env.get("LITYFIED_AUTOMATION_PROCESSING") != "reviewed-and-authorized":
        out("FAIL CLOSED: automation processing is not authorized")
        return 2
    dsn=env.get("DATABASE_URL")
    if not dsn:
        out("FAIL CLOSED: database binding is missing")
        return 1
    try:
        preflight(dsn)
    except Exception:
        out("FAIL CLOSED: automation schema not verified")
        return 1
    if not process:
        out("PASS: automation schema verified; no migrations or processing")
        return 0
    try:
        run=worker_factory()
        out("PASS: separately authorized automation process starting")
        run()
    except Exception:
        out("FAIL CLOSED: automation process failed")
        return 1
    return 0

if __name__ == "__main__":
    raise SystemExit(launch(sys.argv[1:], os.environ))
