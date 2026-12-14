"""Read-only PostgreSQL structural preflight; never import this from startup."""
import os
import re
import sys

ACTIVE = frozenset(("queued", "submitting", "submitted", "uncertain"))

INDEX_SQL = """
SELECT i.indisunique, i.indisvalid, i.indisready, i.indislive,
       i.indnkeyatts, i.indnatts, a.attname,
       pg_catalog.pg_get_expr(i.indpred, i.indrelid, true)
FROM pg_catalog.pg_index i
JOIN pg_catalog.pg_class t ON t.oid=i.indrelid
JOIN pg_catalog.pg_namespace ns ON ns.oid=t.relnamespace
JOIN pg_catalog.pg_class x ON x.oid=i.indexrelid
LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attnum=i.indkey[0]
WHERE ns.nspname='public' AND t.relname='advanced_media_jobs'
  AND x.relname='advanced_media_one_active'
"""
FK_SQL = """
SELECT tn.nspname, target.relname, c.convalidated, 
       c.conkey=ARRAY[src.attnum], c.confkey=ARRAY[dst.attnum]
FROM pg_catalog.pg_constraint c
JOIN pg_catalog.pg_class s ON s.oid=c.conrelid
JOIN pg_catalog.pg_namespace sn ON sn.oid=s.relnamespace
JOIN pg_catalog.pg_class target ON target.oid=c.confrelid
JOIN pg_catalog.pg_namespace tn ON tn.oid=target.relnamespace
JOIN pg_catalog.pg_attribute src ON src.attrelid=s.oid AND src.attname='workspace_id' AND NOT src.attisdropped
JOIN pg_catalog.pg_attribute dst ON dst.attrelid=target.oid AND dst.attname='id' AND NOT dst.attisdropped
WHERE sn.nspname='public' AND s.relname='advanced_media_jobs' AND c.contype='f'
"""
def matches_active_predicate(predicate):
    # PostgreSQL deparses IN over text literals as = ANY (ARRAY[...]::text[]).
    # Fail closed for expressions that happen to mention the same tokens.
    if not isinstance(predicate, str):
        return False
    match = re.fullmatch(r"\(*\s*state\s*=\s*ANY\s*\(\s*ARRAY\[([^\]]+)\](?:::text\[\])?\s*\)\s*\)*", predicate.strip())
    if not match:
        return False
    entries = [re.fullmatch(r"\s*'([a-z_]+)'(?:::text)?\s*", x) for x in match[1].split(",")]
    return len(entries) == len(ACTIVE) and all(entries) and {x[1] for x in entries} == ACTIVE

def verify_metadata(indexes, foreign_keys):
    if len(indexes) != 1:
        raise RuntimeError("advanced-media active index absent or ambiguous")
    unique, valid, ready, live, keys, cols, name, predicate = indexes[0]
    if not (unique and valid and ready and live and keys == cols == 1 and name == "workspace_id" and matches_active_predicate(predicate)):
        raise RuntimeError("advanced-media active index contract mismatch")
    if ("public", "workspaces", True, True, True) not in [tuple(x) for x in foreign_keys]:
        raise RuntimeError("advanced-media foreign key contract mismatch")

def verify_database(raw):
    import sqlalchemy as sa
    from sqlalchemy.engine import make_url
    from sqlalchemy.pool import NullPool
    from migrations.guard import check_legacy, HEAD
    url = make_url(raw)
    if url.drivername not in ("postgres", "postgresql", "postgresql+psycopg"):
        raise RuntimeError("PostgreSQL required")
    engine = sa.create_engine(url.set(drivername="postgresql+psycopg"), poolclass=NullPool,
                              hide_parameters=True, connect_args={"connect_timeout": 10, "options": "-c default_transaction_read_only=on"})
    try:
        with engine.begin() as conn:
            conn.exec_driver_sql("SET TRANSACTION READ ONLY")
            if conn.exec_driver_sql("SHOW transaction_read_only").scalar_one() != "on":
                raise RuntimeError("Read-only transaction required")
            conn.exec_driver_sql("SET LOCAL statement_timeout='10s'")
            if check_legacy(conn) != HEAD:
                raise RuntimeError("Expected known Alembic head")
            rows = conn.exec_driver_sql("SELECT name FROM public.schema_migrations").scalars().all()
            if not all("999_20261209_" + suffix + ".sql" in rows for suffix in ("advanced_media", "gpu_budget", "launch_admin")):
                raise RuntimeError("Expected reviewed legacy migration suffix")
            verify_metadata(conn.exec_driver_sql(INDEX_SQL).fetchall(), conn.exec_driver_sql(FK_SQL).fetchall())
    finally:
        engine.dispose()

def main():
    try:
        verify_database(os.environ["DATABASE_URL"])
    except Exception:
        print("FAIL CLOSED: worker schema not verified", file=sys.stderr)
        return 1
    print("PASS: target metadata matches worker schema contract (read only)")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
