import os, hashlib, hmac, secrets, time
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
from urllib.parse import urlsplit
from psycopg_pool import ConnectionPool
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from fastapi import HTTPException


def env(key, default=''):
    return os.getenv(key, default)


def flag(key):
    return env(key).lower() == 'true'


def secret(key):
    value = env(key)
    if len(value) < 32:
        raise RuntimeError(f'{key} must be at least 32 characters')
    return value


def digest(value, key='TOKEN_PEPPER'):
    return hmac.new(secret(key).encode(), value.encode(), hashlib.sha256).hexdigest()

from threading import Lock
pool = None
pool_lock = Lock()

def db_pool():
    global pool
    with pool_lock:
        if pool is None:
            candidate = ConnectionPool(env('DATABASE_URL'), min_size=1, max_size=8, kwargs={'row_factory':dict_row}, open=False)
            try:
                candidate.open(wait=True)
            except Exception:
                candidate.close()
                raise
            pool = candidate
        return pool

@contextmanager
def db():
    with db_pool().connection() as conn:
        yield conn


def enqueue(c, workspace, kind, payload, dedupe, delay=0):
    c.execute('''INSERT INTO jobs(workspace_id,kind,payload,dedupe,run_at)
        VALUES(%s,%s,%s,%s,now()+%s*interval '1 second') ON CONFLICT(dedupe) DO NOTHING''',
        (workspace,kind,Jsonb(payload),dedupe,delay))
    if not delay:
        from app.queue_signal import wake
        wake('automation')


def rate(c, bucket, limit, seconds=60):
    window = int(time.time()) // seconds * seconds
    row = c.execute('''INSERT INTO rate_buckets(bucket,window_start) VALUES(%s,%s)
      ON CONFLICT(bucket,window_start) DO UPDATE SET hits=rate_buckets.hits+1 RETURNING hits''',(bucket,window)).fetchone()
    return row['hits'] <= limit


def allowed_url(url, setting):
    try:
        p = urlsplit(url)
        hosts = {x.strip().lower() for x in env(setting).split(',') if x.strip()}
        if p.scheme != 'https' or p.hostname not in hosts or p.username or p.password or p.port not in (None,443) or p.fragment:
            raise ValueError()
        return url
    except (ValueError, TypeError):
        raise HTTPException(422, 'URL must use an approved HTTPS host')


def ensure_billing(w):
    from app.billing import active
    if w.get('billing_hold') or (flag('BILLING_REQUIRED') and not active(w)):
        raise HTTPException(402,'An active subscription is required for this operation')
