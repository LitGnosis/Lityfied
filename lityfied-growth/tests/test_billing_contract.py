from datetime import datetime,timedelta,timezone
from unittest.mock import Mock
import pytest
from fastapi import HTTPException
from app import billing


def test_active_requires_paid_unexpired_and_no_hold():
    w={'billing_hold':False,'billing_status':'active','paid_until':datetime.now(timezone.utc)+timedelta(days=1)}
    assert billing.active(w)
    for patch in ({'billing_hold':True},{'billing_status':'past_due'},{'paid_until':None},{'paid_until':datetime.now(timezone.utc)-timedelta(seconds=1)}):
        assert not billing.active(w|patch)


def test_server_catalog_and_price_validation(monkeypatch):
    monkeypatch.setenv('STRIPE_CREDITS_100_PRICE_ID','price_test')
    mock=Mock(return_value={'active':True,'currency':'usd','unit_amount':1000,'type':'one_time'})
    monkeypatch.setattr(billing,'stripe_call',mock)
    assert billing.price_for('credits_100')==('payment',1000,100,'price_test')
    mock.return_value['unit_amount']=1
    with pytest.raises(HTTPException) as exc: billing.price_for('credits_100')
    assert exc.value.status_code==503


def test_debit_replay_and_insufficient_credits():
    c=Mock(); c.execute.return_value.fetchone.side_effect=[{'billing_hold':False},{'delta':-1}]
    billing.debit(c,'workspace','campaign:test',1)
    assert c.execute.call_count==2
    c=Mock(); c.execute.return_value.fetchone.side_effect=[{'billing_hold':False},None,{'balance':0}]
    with pytest.raises(HTTPException) as exc: billing.debit(c,'workspace','campaign:test',1)
    assert exc.value.status_code==402


def test_invalid_signature(monkeypatch):
    monkeypatch.setenv('STRIPE_WEBHOOK_SECRET','whsec_test')
    with pytest.raises(HTTPException) as exc: billing.webhook(b'{}','not-a-signature')
    assert exc.value.status_code==400

def test_membership_price_and_closed_sales(monkeypatch):
    assert billing.CATALOG['monthly'][:3]==('subscription',2000,0)
    monkeypatch.setenv('MEMBERSHIP_SALES_ENABLED','false')
    with pytest.raises(HTTPException) as exc:billing.checkout({},None,'monthly')
    assert exc.value.status_code==503
