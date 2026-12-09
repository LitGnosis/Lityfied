"""Fail-closed reservation budget across all Render-originated GPU submissions.
Conservative per-job reservations are retained even if the HTTP outcome is unknown.
This is not a provider invoice cap; the operator must bound runtime and account spend.
"""
from datetime import datetime, timezone
from uuid import uuid4
from app.core import db, env
KINDS=('image','image_edit','speech','video','music','lip_sync')
class BudgetUnavailable(RuntimeError): pass
def limits():
    def positive(key,maximum):
        try:n=int(env(key,'0'))
        except ValueError:raise BudgetUnavailable('Invalid GPU budget setting') from None
        if not 0<n<=maximum:raise BudgetUnavailable('GPU budget is not configured')
        return n
    daily=positive('RUNPOD_DAILY_CAP_CENTS',1000000)
    monthly=positive('RUNPOD_MONTHLY_CAP_CENTS',10000000)
    costs={k:positive('RUNPOD_MAX_'+k.upper()+'_CENTS',1000000) for k in KINDS}
    if monthly<daily or any(n>daily for n in costs.values()):raise BudgetUnavailable('Inconsistent GPU budget limits')
    return daily,monthly,costs
def ready():
    try:limits();return True
    except BudgetUnavailable:return False
def reserve(kind):
    daily,monthly,costs=limits()
    if kind not in costs:raise BudgetUnavailable('Unsupported GPU reservation kind')
    n=costs[kind];now=datetime.now(timezone.utc)
    day=now.replace(hour=0,minute=0,second=0,microsecond=0)
    month=day.replace(day=1)
    with db() as c:
        c.execute('SELECT pg_advisory_xact_lock(761725370)')
        totals=c.execute("SELECT COALESCE(sum(reserved_cents) FILTER (WHERE created_at >= %s),0) AS daily, COALESCE(sum(reserved_cents),0) AS monthly FROM runpod_budget_reservations WHERE created_at >= %s",(day,month)).fetchone()
        if totals['daily']+n>daily or totals['monthly']+n>monthly:raise BudgetUnavailable('GPU reservation budget reached')
        c.execute('INSERT INTO runpod_budget_reservations(id,kind,reserved_cents) VALUES(%s,%s,%s)',(uuid4(),kind,n))
