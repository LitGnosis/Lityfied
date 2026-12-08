import os,uuid
from concurrent.futures import ThreadPoolExecutor
import pytest
from fastapi import HTTPException
from app.core import db
from app.billing import debit,balance

@pytest.mark.skipif(os.getenv('RUN_DB_TESTS')!='yes',reason='Requires isolated migrated test database')
def test_concurrent_debits_cannot_overspend():
    wid=uuid.uuid4()
    with db() as c:
        c.execute('INSERT INTO workspaces(id,name,owner_email) VALUES(%s,%s,%s)',(wid,'test','test@example.com'))
        c.execute('INSERT INTO credit_ledger(workspace_id,reference,delta) VALUES(%s,%s,1)',(wid,'test:grant'))
    def spend(i):
        try:
            with db() as c: debit(c,wid,'test:debit:'+str(i),1)
            return 200
        except HTTPException as e: return e.status_code
    try:
        with ThreadPoolExecutor(max_workers=2) as p: assert sorted(p.map(spend,[1,2]))==[200,402]
        with db() as c: assert balance(c,wid)==0
    finally:
        with db() as c:
            c.execute('DELETE FROM credit_ledger WHERE workspace_id=%s',(wid,))
            c.execute('DELETE FROM workspaces WHERE id=%s',(wid,))
