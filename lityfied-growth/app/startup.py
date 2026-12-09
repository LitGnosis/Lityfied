"""Run the existing legacy SQL and Alembic migrations before each service starts.
The outer session lock serializes the two commands across all containers; each
migration command also retains its own existing transactional lock.
"""
import os,sys,time,subprocess
import psycopg

def migrate():
    url=os.environ.get('DATABASE_URL')
    if not url:raise RuntimeError('DATABASE_URL is required')
    deadline=time.monotonic()+300
    while True:
        try:
            with psycopg.connect(url,autocommit=True,connect_timeout=10) as conn:
                while not conn.execute('SELECT pg_try_advisory_lock(812534912)').fetchone()[0]:
                    if time.monotonic()>=deadline:raise RuntimeError('Startup migration lock timed out')
                    time.sleep(2)
                try:
                    subprocess.run([sys.executable,'-m','app.cli','migrate'],check=True,timeout=300)
                    subprocess.run([sys.executable,'-m','alembic','-c','alembic.ini','upgrade','head'],check=True,timeout=300)
                finally:
                    conn.execute('SELECT pg_advisory_unlock(812534912)')
                return
        except psycopg.OperationalError:
            if time.monotonic()>=deadline:raise
            time.sleep(3)

def main():
    args=sys.argv[1:]
    if not args:raise SystemExit('Startup command required')
    migrate()
    print('Database migrations complete',flush=True)
    if args==['--migrate-only']:return
    os.execvp(args[0],args)

if __name__=='__main__':main()
