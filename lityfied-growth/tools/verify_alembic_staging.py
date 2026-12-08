"""Run ONLY on a restored, isolated staging copy. Verifies all legacy rows unchanged.
No production connection, provider calls, output of data or destructive downgrade.
"""
import os,sys,subprocess,hashlib,re
from urllib.parse import urlsplit
import psycopg
from psycopg import sql

def safe_url():
    u=os.environ.get('LITYFIED_STAGING_DATABASE_URL','')
    name=urlsplit(u).path.rsplit('/',1)[-1]
    if not u or not re.fullmatch(r'[A-Za-z0-9_]+_(?:staging|test)(?:_[A-Za-z0-9_]+)?',name):raise SystemExit('Explicit restored staging database URL required; name must contain _staging or _test')
    if u==os.environ.get('DATABASE_URL'):raise SystemExit('Do not point staging at the current DATABASE_URL')
    return u

def snapshot(url,columns=None):
    from psycopg.rows import tuple_row
    with psycopg.connect(url,row_factory=tuple_row) as c:
        if columns is None:
            columns={}
            for table,col in c.execute("""SELECT table_name,column_name FROM information_schema.columns
               WHERE table_schema='public' AND table_name NOT LIKE 'leaddesk_%'
               ORDER BY table_name,ordinal_position"""):
                columns.setdefault(table,[]).append(col)
        out={}
        for table,names in columns.items():
            q=sql.SQL('SELECT to_jsonb(x)::text FROM (SELECT {} FROM public.{}) x ORDER BY to_jsonb(x)::text').format(sql.SQL(',').join(map(sql.Identifier,names)),sql.Identifier(table))
            h=hashlib.sha256();n=0
            with c.cursor(name='row_snapshot') as cursor:
                cursor.execute(q)
                for (v,) in cursor:
                    b=v.encode();h.update(len(b).to_bytes(8,'big'));h.update(b);n+=1
            out[table]=(n,h.hexdigest())
        return columns,out
def main():
    url=safe_url()
    if '--restored-staging-only' not in sys.argv:raise SystemExit('Required --restored-staging-only acknowledgement')
    cols,before=snapshot(url)
    if not {'workspaces','leads','pages','webhooks','schema_migrations'}<=set(cols):raise SystemExit('Not a restored Lityfied baseline')
    e=dict(os.environ,DATABASE_URL=url)
    cmd=[sys.executable,'-m','alembic','-c','alembic.ini','upgrade','head']
    subprocess.run(cmd,env=e,check=True)
    if snapshot(url,cols)[1]!=before:raise SystemExit('Legacy rows changed; block production migration')
    subprocess.run(cmd,env=e,check=True)
    if snapshot(url,cols)[1]!=before:raise SystemExit('Repeated upgrade changed legacy rows')
    print('PASS: all original table rows and column values preserved; repeat upgrade idempotent')
if __name__=='__main__':main()
