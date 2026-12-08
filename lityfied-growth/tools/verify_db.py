"""Run inside Render API Shell, only on isolated Stripe test stack."""
import os, uuid, threading
from concurrent.futures import ThreadPoolExecutor
from fastapi import HTTPException
from app.core import db, db_pool
from app.billing import debit, balance
assert os.getenv('STRIPE_LIVE_MODE','').lower()=='false', 'Refusing non-test database'
wid=uuid.uuid4()
with db() as c:
    c.execute('INSERT INTO workspaces(id,name,owner_email) VALUES(%s,%s,%s)',(wid,'isolated concurrency QA','qa@example.invalid'))
    c.execute('INSERT INTO credit_ledger(workspace_id,reference,delta) VALUES(%s,%s,%s)',(wid,'qa:grant',5))
try:
    gate=threading.Barrier(16)
    def spend(i):
        gate.wait(timeout=20)
        try:
            with db() as c: debit(c,wid,f'qa:debit:{i}',1)
            return 200
        except HTTPException as e: return e.status_code
    with ThreadPoolExecutor(max_workers=16) as p: results=list(p.map(spend,range(16)))
    assert results.count(200)==5 and results.count(402)==11,results
    with db() as c:
        assert balance(c,wid)==0
        assert c.execute('SELECT count(*) AS n FROM credit_ledger WHERE workspace_id=%s AND delta<0',(wid,)).fetchone()['n']==5
    # Replay a successful debit after depletion: no second charge.
    winner=results.index(200)
    with db() as c: debit(c,wid,f'qa:debit:{winner}',1); assert balance(c,wid)==0
    stats=db_pool().get_stats()
    assert stats['pool_size']<=8 and stats['pool_max']==8,stats
    print('PASS: 5 debits, 11 insufficient-funds responses, replay safe, balance 0')
    print('Pool statistics (this process only):',stats)
finally:
    with db() as c:
        c.execute('DELETE FROM credit_ledger WHERE workspace_id=%s',(wid,))
        c.execute('DELETE FROM workspaces WHERE id=%s',(wid,))
