"""Opt-in shared media/automation process supervisor; never runs migrations."""
import os
import signal
import subprocess
import sys
import time
from urllib.parse import parse_qsl, unquote, urlsplit

AUTH = 'reviewed-and-authorized'
# No AI, SMS, marketing, or social-publishing jobs on the no-new-cost lane.
ALLOWED = frozenset(('webhook', 'render_webhook', 'owner_email', 'reply_email', 'render_email'))


def approved_kinds(env):
    if env.get('LITYFIED_COLOCATED_WORKERS') != AUTH:
        raise ValueError('co-location not authorized')
    if env.get('LITYFIED_AUTOMATION_PROCESSING') != AUTH:
        raise ValueError('automation processing not authorized')
    kinds = tuple(sorted(set(env.get('LITYFIED_AUTOMATION_JOB_KINDS', '').split(','))))
    if not kinds or not set(kinds) <= ALLOWED:
        raise ValueError('unapproved automation job kinds')
    return kinds


def plan(env):
    kinds = approved_kinds(env)
    read, write = env.get('LITYFIED_PREFLIGHT_DATABASE_URL'), env.get('DATABASE_URL')
    if not read or not write:
        raise ValueError('database binding missing')

    def target(dsn):
        p = urlsplit(dsn)
        if (p.scheme not in ('postgres', 'postgresql', 'postgresql+psycopg') or
            not p.hostname or not p.path.strip('/') or not p.username or p.fragment):
            raise ValueError('invalid database binding')
        args = parse_qsl(p.query, keep_blank_values=True)
        # DSN parameters such as host, port, dbname, service, user, options or
        # search_path can silently change the effective connection target.
        if args and (len(args) != 1 or args[0][0] != 'sslmode' or
                     args[0][1] not in ('disable', 'prefer', 'require', 'verify-ca', 'verify-full')):
            raise ValueError('unexpected database binding parameters')
        return (p.hostname, p.port or 5432, unquote(p.path)), unquote(p.username)

    read_target, read_user = target(read)
    write_target, write_user = target(write)
    if read_target != write_target:
        raise ValueError('preflight and runtime database targets differ')
    if read_user == write_user:
        raise ValueError('preflight requires a separate database identity')
    return read, kinds


def automation_child():
    kinds = approved_kinds(os.environ)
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
        # Both subprocesses receive the normal runtime binding, never the
        # preflight-only credential. The automation child rechecks its gates.
        for command in commands:
            if stopping:
                return 0
            children.append(spawn(command, env=dict(runtime_env), start_new_session=True))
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
