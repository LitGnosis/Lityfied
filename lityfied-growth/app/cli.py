import argparse,secrets
from pathlib import Path
from app.core import db,digest,secret

p=argparse.ArgumentParser(); sub=p.add_subparsers(dest='command',required=True)
sub.add_parser('migrate'); w=sub.add_parser('workspace'); w.add_argument('name'); w.add_argument('email'); w.add_argument('--postal-address',default='')
a=p.parse_args()
if a.command=='migrate':
    with db() as c:
        c.execute('SELECT pg_advisory_xact_lock(812534911)')
        c.execute('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
        for path in sorted(Path('sql').glob('*.sql')):
            if not c.execute('SELECT 1 FROM schema_migrations WHERE name=%s',(path.name,)).fetchone():
                c.execute(path.read_text())
                c.execute('INSERT INTO schema_migrations(name) VALUES(%s)',(path.name,))
else:
    secret('TOKEN_PEPPER'); key=secrets.token_urlsafe(40)
    with db() as c:
        w=c.execute('INSERT INTO workspaces(name,owner_email,postal_address) VALUES(%s,%s,%s) RETURNING id',(a.name,a.email,a.postal_address)).fetchone()
        c.execute('INSERT INTO api_keys(workspace_id,digest) VALUES(%s,%s)',(w['id'],digest(key)))
    print('Workspace:',w['id']); print('API key (shown once):',key)
