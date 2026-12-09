"""Invite-only prepayment pilot. No Stripe calls or subscription mutation.
Credits are granted once to verified invited accounts, with existing job caps.
"""
from app.core import env,flag
from app import billing

def mode():
    return env('PREPAYMENT_MODE','true').lower()=='true' and not flag('PAID_CHECKOUT_ENABLED')

def invites():
    return {v.strip().casefold() for v in env('PREPAYMENT_INVITE_EMAILS').split(',') if v.strip()}

def invited(w):
    return mode() and not w['billing_hold'] and str(w['owner_email']).casefold() in invites()

def can_generate(w):
    return billing.active(w) or invited(w)

def grant(c,w):
    if not invited(w):return
    n=max(0,min(10,int(env('PREPAYMENT_INVITE_CREDITS','10'))))
    if not n:return
    c.execute("INSERT INTO cinema_credit_ledger(workspace_id,reference,delta) VALUES(%s,'prepayment-invite:v1',%s) ON CONFLICT DO NOTHING",(w['id'],n))
