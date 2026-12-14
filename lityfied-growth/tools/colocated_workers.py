"""Opt-in shared media/automation process supervisor; never runs migrations."""
import os
import signal
import subprocess
import sys
import time
from urllib.parse import urlsplit

AUTH = 'reviewed-and-authorized'
# No AI, SMS, marketing, or social-publishing jobs on the no-new-cost lane.
ALLOWED = frozenset(('webhook', 'render_webhook', 'owner_email', 'reply_email', 'render_email'))


def plan(env):
    if env.get('LITYFIED_COLOCATED_WORKERS') != AUTH:
        raise ValueError('co-location not authorized')
    if env.get('LITYFIED_AUTOMATION_PROCESSING') != AUTH:
        raise ValueError('automation processing not authorized')
    read, write = env.get('LITYFIED_PREFLIGHT_DATABASE_URL'), env.get('DATABASE_URL')
    if not read or not write:
        raise ValueError('database binding missing')
    def target(dsn):
        p = urlsplit(dsn)
        if p.scheme not in ('postgres', 'postgresql', 'postgresql+psycopg') or not p.hostname or not p.path.strip('/'):
            raise ValueError('invalid database binding')
        return p.hostname, p.port or 5432, p.path
    if target(read) != target(write):
        raise ValueError('preflight and runtime database targets differ')
    kinds = tuple(sorted(set(env.get('LITYFIED_AUTOMATION_JOB_KINDS', '').split(','))))
    if not kinds or not set(kinds) <= ALLOWED:
        raise ValueError('unapproved automation job kinds')
    return read, kinds


def automation_child():
    _, kinds = plan(os.environ)
    from app import worker
    if not set(kinds) <= set(worker.KINDS):
        raise RuntimeError('unsupported job kind')
    worker.KINDS = kinds
    worker.run()


def stop_children(children, timeout=15):
    # Each child has its own process group, including any ffmpeg subprocesses.
    for child in children:
        try:
            os.killpg(child.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline and any(c.poll() is None for c in children):
        time.sleep(0.1)
    for child in children:
        # Also clean up descendants left behind after a leader exits.
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.wait()


def supervise(env, *, preflight, spawn=subprocess.Popen):
    children = []
    stopping = False
    def request_stop(*_):
        nonlocal stopping
        stopping = True
    old = {s: signal.signal(s, request_stop) for s in (signal.SIGTERM, signal.SIGINT)}
    try:
        read, _ = plan(env)
        preflight(read)
        # Both workers are direct run() invocations, not their migration entrypoints.
        commands = ([sys.executable, '-c', 'from app.media_worker import run; run()'],
                    [sys.executable, '-m', 'tools.colocated_workers', '--automation-child'])
        runtime_env = dict(env)
        runtime_env.pop('LITYFIED_PREFLIGHT_DATABASE_URL', None)
        # The automation child rechecks both authorization gates and the allowlist;
        # keep its read-only binding for plan(), but never print the value.
        for i, command in enumerate(commands):
            if stopping:
                return 0
            child_env = runtime_env if i == 0 else dict(env)
            children.append(spawn(command, env=child_env, start_new_session=True))
        print('PASS: shared worker processes launched; job completion not yet verified', flush=True)
        while not stopping:
            if any(c.poll() is not None for c in children):
                return 1
            time.sleep(0.5)
        return 0
    except Exception:
        print('FAIL CLOSED: shared worker startup failed', file=sys.stderr, flush=True)
        return 1
    finally:
        stop_children(children)
        for sig, handler in old.items():
            signal.signal(sig, handler)


def main():
    if sys.argv[1:] == ['--automation-child']:
        try:
            automation_child()
        except Exception:
            print('FAIL CLOSED: automation child failed', file=sys.stderr)
            return 1
        return 1  # A worker loop is not expected to return.
    if sys.argv[1:]:
        return 2
    from tools.worker_schema_preflight import verify_database
    return supervise(os.environ, preflight=verify_database)


if __name__ == '__main__':
    raise SystemExit(main())
