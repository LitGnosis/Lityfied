"""Redis wake-up queue; PostgreSQL owns durable job records and retries."""
import time
import redis
from app.core import env

def connection():
    return redis.Redis.from_url(env('REDIS_URL'),socket_connect_timeout=0.25,socket_timeout=3) if env('REDIS_URL') else None

def wake(queue):
    try:
        r=connection()
        if r:
            # Coalesce notifications: the database determines which jobs exist.
            try:
                with r.pipeline() as p:
                    p.lpush('lityfied:wake:'+queue,'1').ltrim('lityfied:wake:'+queue,0,31).execute()
            finally: r.close()
    except redis.RedisError: pass

def wait(queue):
    try:
        r=connection()
        if r:
            try: r.brpop('lityfied:wake:'+queue,timeout=2)
            finally: r.close()
            return
    except redis.RedisError: pass
    time.sleep(1)
