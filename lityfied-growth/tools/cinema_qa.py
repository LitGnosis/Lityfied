"""Owner-only shell tool. Grants at most one 15-second QA render per disposable workspace."""
import argparse
from uuid import UUID
from app.core import db,env
from app.billing import balance
p=argparse.ArgumentParser()
p.add_argument('workspace',type=UUID)
p.add_argument('--confirm-paid-provider-cost',action='store_true',required=True)
a=p.parse_args()
if env('FILM_SALES_ENABLED').lower()=='true': p.error('Run QA only while public film sales are off')
with db() as c:
    w=c.execute('SELECT id,name,billing_hold FROM workspaces WHERE id=%s FOR UPDATE',(a.workspace,)).fetchone()
    if not w or w['billing_hold'] or not w['name'].startswith('Lityfied Cinema QA'): p.error('Use a dedicated workspace named Lityfied Cinema QA')
    c.execute('INSERT INTO cinema_credit_ledger(workspace_id,reference,delta) VALUES(%s,%s,3) ON CONFLICT DO NOTHING',(a.workspace,'owner-qa-15s-v1'))
    print('Cinema credits:',balance(c,a.workspace,True))
