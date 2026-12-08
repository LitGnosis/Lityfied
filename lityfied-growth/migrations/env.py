"""Online-only additive migration environment. No database credentials are logged."""
import os,sys
from pathlib import Path
import sqlalchemy as sa
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool
from alembic import context
sys.path.insert(0,str(Path(__file__).resolve().parent))
from guard import check_legacy,VERSION_TABLE
def run():
    if context.is_offline_mode():raise RuntimeError('Online baseline validation required')
    command=getattr(context.config.cmd_opts,'cmd',None)
    if command is not None and command[0].__name__ not in ('upgrade','current'):raise RuntimeError('Only upgrade and current supported')
    raw=os.environ.get('DATABASE_URL')
    if not raw:raise RuntimeError('DATABASE_URL required')
    url=make_url(raw)
    if url.drivername not in ('postgres','postgresql','postgresql+psycopg'):raise RuntimeError('PostgreSQL required')
    engine=sa.create_engine(url.set(drivername='postgresql+psycopg'),poolclass=NullPool,hide_parameters=True,connect_args={'connect_timeout':10})
    try:
        with engine.begin() as conn:
            conn.execute(sa.text("SELECT set_config('lock_timeout','5s',true)"))
            conn.execute(sa.text("SELECT set_config('statement_timeout','60s',true)"))
            if not conn.execute(sa.text('SELECT pg_try_advisory_xact_lock(812534911)')).scalar_one():raise RuntimeError('Migration lock held')
            check_legacy(conn)
            context.configure(connection=conn,version_table=VERSION_TABLE,version_table_schema='public',transactional_ddl=True,transaction_per_migration=False,target_metadata=None)
            with context.begin_transaction():context.run_migrations()
            check_legacy(conn)
    finally:engine.dispose()
run()
