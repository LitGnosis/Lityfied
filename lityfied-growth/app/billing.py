"""Stripe Checkout + prepaid ledger. All monetary values controlled server-side."""
import time
from uuid import UUID
from datetime import datetime, timezone
import httpx
import stripe
from fastapi import HTTPException
from app.core import db, env, flag

API_VERSION = '2024-06-20'
EVENTS = {'checkout.session.completed','checkout.session.async_payment_succeeded',
          'checkout.session.async_payment_failed','checkout.session.expired',
          'customer.subscription.created','customer.subscription.updated','customer.subscription.deleted',
          'invoice.paid','invoice.payment_failed','charge.refunded','charge.dispute.created'}
# USD, cents, units. One monthly plan and three prepaid packs; change before creating live prices.
CATALOG = {'monthly':('subscription',2000,0,'STRIPE_MONTHLY_PRICE_ID'),
           'credits_100':('payment',1000,100,'STRIPE_CREDITS_100_PRICE_ID'),
           'credits_500':('payment',4500,500,'STRIPE_CREDITS_500_PRICE_ID'),
           'credits_1000':('payment',8500,1000,'STRIPE_CREDITS_1000_PRICE_ID'),
           'cinema_120':('payment',69900,1440,'STRIPE_CINEMA_120_PRICE_ID'),
           'cinema_clip':('payment',100,1,'STRIPE_CINEMA_CLIP_PRICE_ID')}


def stripe_call(method,path,data=None,key=None):
    token=env('STRIPE_SECRET_KEY')
    if not token: raise HTTPException(503,'Stripe is not configured')
    expected = ('sk_live_', 'rk_live_') if flag('STRIPE_LIVE_MODE') else ('sk_test_', 'rk_test_')
    if not token.startswith(expected):
        raise HTTPException(503,'Stripe key mode mismatch')
    headers={'Authorization':'Bearer '+token,'Stripe-Version':API_VERSION}
    if key: headers['Idempotency-Key']=key
    try:
        r=httpx.request(method,'https://api.stripe.com/v1/'+path,headers=headers,
                        params=data if method=='GET' else None,data=data if method!='GET' else None,timeout=10)
        r.raise_for_status()
        return r.json()
    except httpx.HTTPError:
        raise HTTPException(503,'Stripe request failed; retry with the same request ID') from None


def get_customer(wid):
    with db() as c:
        w=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
        if w['billing_hold']: raise HTTPException(409,'Billing under review')
        if w['stripe_customer']: return w['stripe_customer']
        customer=stripe_call('POST','customers',{'email':w['owner_email'],'metadata[workspace_id]':str(wid)},'lityfied-customer-'+str(wid))['id']
        c.execute('UPDATE workspaces SET stripe_customer=%s WHERE id=%s',(customer,wid))
        return customer


def price_for(sku):
    if sku not in CATALOG: raise HTTPException(422,'Unknown SKU')
    mode,amount,units,var=CATALOG[sku]; pid=env(var)
    if not pid: raise HTTPException(503,'Stripe price not configured')
    key=env('STRIPE_SECRET_KEY')
    if not isinstance(key,str) or not key.startswith(('sk_test_','rk_test_','rkcs_test_','sk_live_','rk_live_')):
        raise HTTPException(503,'Stripe billing mode not configured')
    expected_live=key.startswith(('sk_live_','rk_live_'))
    p=stripe_call('GET','prices/'+pid)
    if not isinstance(p,dict) or p.get('id')!=pid or p.get('object')!='price' or p.get('livemode') is not expected_live:
        raise HTTPException(503,'Stripe price identity or mode does not match')
    recurring=p.get('recurring') if isinstance(p.get('recurring'),dict) else {}
    if (p.get('active') is not True or p.get('currency')!='usd' or type(p.get('unit_amount')) is not int or p.get('unit_amount')!=amount or
        p.get('type')!=('recurring' if mode=='subscription' else 'one_time') or
        (mode=='subscription' and (recurring.get('interval')!='month' or type(recurring.get('interval_count')) is not int or recurring.get('interval_count')!=1 or recurring.get('usage_type')!='licensed'))):
        raise HTTPException(503,'Stripe price does not match the server catalog')
    return mode,amount,units,pid


def checkout(w,request_id,sku='monthly',quantity=1):
    if not flag('PAID_CHECKOUT_ENABLED'):raise HTTPException(503,'Paid checkout is not open')
    from app.core_launch import checkout_ready
    if sku not in ('monthly','cinema_clip') or not checkout_ready():raise HTTPException(503,'Checkout unavailable until core tools pass acceptance')
    if type(quantity) is not int or not 1<=quantity<=10 or (sku!='cinema_clip' and quantity!=1):raise HTTPException(422,'Invalid purchase quantity')
    if sku=='monthly' and not flag('MEMBERSHIP_SALES_ENABLED'):
        raise HTTPException(503,'Membership sales are not open yet')
    if sku=='cinema_120':
        from app.cinema_economics import sale_ready
        sale_ready()
    if sku=='cinema_clip' and not flag('CINEMA_CREDIT_SALES_ENABLED'):raise HTTPException(503,'Credit sales are not open')
    wid=w['id']; mode,amount,units,pid=price_for(sku)
    amount*=quantity;units*=quantity
    customer=get_customer(wid)
    # Persist the purchase identity before calling Stripe; retries reuse exactly the same request.
    with db() as c:
        current=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
        if current['billing_hold']: raise HTTPException(409,'Billing under review')
        order=c.execute('SELECT * FROM billing_orders WHERE id=%s AND workspace_id=%s',(request_id,wid)).fetchone()
        if order:
            if order['sku']!=sku or order['units']!=units or order['amount_cents']!=amount: raise HTTPException(409,'Request ID already used for different purchase')
        else:
            if sku=='cinema_clip':
                if not active(current):raise HTTPException(402,'Active membership required')
                if balance(c,wid,True)+units>10 or c.execute("SELECT 1 FROM billing_orders WHERE workspace_id=%s AND sku='cinema_clip' AND state='open'",(wid,)).fetchone():
                    raise HTTPException(409,'Credit balance limit reached or resume the pending checkout')
            if mode=='subscription':
                # Canonical list prevents duplicate subscriptions even before webhooks arrive.
                subs=stripe_call('GET','subscriptions',{'customer':customer,'status':'all','limit':100})
                if subs['has_more'] or any(s['status'] not in ('canceled','incomplete_expired') for s in subs['data']):
                    raise HTTPException(409,'Manage the existing subscription in the billing portal')
                if c.execute("SELECT 1 FROM billing_orders WHERE workspace_id=%s AND mode='subscription' AND state='open'",(wid,)).fetchone():
                    raise HTTPException(409,'A subscription checkout is pending; reuse its request ID or expire it')
            c.execute('INSERT INTO billing_orders(id,workspace_id,sku,mode,price_id,units,amount_cents) VALUES(%s,%s,%s,%s,%s,%s,%s)',(request_id,wid,sku,mode,pid,units,amount))
    with db() as c:
        current=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
        if current['billing_hold']: raise HTTPException(409,'Billing under review')
        order=c.execute('SELECT * FROM billing_orders WHERE id=%s AND workspace_id=%s FOR UPDATE',(request_id,wid)).fetchone()
        if order['state']!='open': raise HTTPException(409,'Checkout already finalized; use a new request ID')
        if order['session_id']:
            session=stripe_call('GET','checkout/sessions/'+order['session_id'])
            if session['status']!='open': raise HTTPException(409,'Checkout no longer open; await billing reconciliation')
            return {'url':session['url'],'session_id':session['id'],'request_id':str(request_id)}
        if time.time()-order['created_at'].timestamp()>22*3600:
            raise HTTPException(409,'Unresolved checkout is older than safe Stripe retry window; reconcile before retrying')
        base=env('PUBLIC_BASE_URL').rstrip('/')
        params={'mode':order['mode'],'customer':customer,'client_reference_id':str(wid),
                'line_items[0][price]':order['price_id'],'line_items[0][quantity]':str(order['units'] if order['sku']=='cinema_clip' else 1),
                'metadata[order_id]':str(request_id),'metadata[workspace_id]':str(wid),
                'success_url':env('DASHBOARD_RETURN_URL') or base+'/billing/return','cancel_url':env('DASHBOARD_RETURN_URL') or base+'/billing/return'}
        if order['sku']=='monthly':
            params['success_url']=base+'/unified?membership=return'
            params['cancel_url']=base+'/unified?membership=cancel'
        if order['sku']=='cinema_clip':
            params['success_url']=base+'/unified?payment=return'
            params['cancel_url']=base+'/unified?payment=cancel'
        if order['mode']=='subscription': params['subscription_data[metadata][workspace_id]']=str(wid)
        else: params['payment_intent_data[metadata][order_id]']=str(request_id)
        s=stripe_call('POST','checkout/sessions',params,'lityfied-order-'+str(request_id))
        c.execute('UPDATE billing_orders SET session_id=%s WHERE id=%s',(s['id'],request_id))
        return {'url':s['url'],'session_id':s['id'],'request_id':str(request_id)}


def portal(w):
    if not w['stripe_customer']: raise HTTPException(409,'No Stripe customer')
    return stripe_call('POST','billing_portal/sessions',{'customer':w['stripe_customer'],'return_url':env('DASHBOARD_RETURN_URL') or env('PUBLIC_BASE_URL').rstrip('/')+'/billing/return'})['url']


def active(w):
    return bool(not w['billing_hold'] and w['billing_status']=='active' and w['paid_until'] and w['paid_until']>datetime.now(timezone.utc))


def ledger(cinema=False):
    return 'cinema_credit_ledger' if cinema else 'credit_ledger'


def balance(c,wid,cinema=False):
    return c.execute('SELECT COALESCE(sum(delta),0)::bigint AS balance FROM '+ledger(cinema)+' WHERE workspace_id=%s',(wid,)).fetchone()['balance']


def debit(c,wid,reference,units,cinema=False):
    """Call inside same DB transaction as job creation. Only server-calculated units."""
    if not isinstance(units,int) or units<=0: raise ValueError('Invalid debit')
    w=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
    if w['billing_hold']: raise HTTPException(402,'Billing under review')
    old=c.execute('SELECT delta FROM '+ledger(cinema)+' WHERE workspace_id=%s AND reference=%s',(wid,reference)).fetchone()
    if old:
        if old['delta']!=-units: raise HTTPException(409,'Debit reference conflict')
        return
    if balance(c,wid,cinema)<units: raise HTTPException(402,'Insufficient AI credits')
    c.execute('INSERT INTO '+ledger(cinema)+' VALUES(%s,%s,%s,now())',(wid,reference,-units))


def reverse_debit(c,wid,reference,cinema=False):
    # Only call once a provider failure is confirmed; uncertain outcomes remain charged until resolved.
    c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(wid,))
    c.execute('INSERT INTO '+ledger(cinema)+'(workspace_id,reference,delta) SELECT workspace_id,%s,-delta FROM '+ledger(cinema)+' WHERE workspace_id=%s AND reference=%s AND delta<0 ON CONFLICT DO NOTHING',('reversal:'+reference,wid,reference))


def status(w):
    with db() as c:
        current=c.execute('SELECT * FROM workspaces WHERE id=%s',(w['id'],)).fetchone()
        return {'subscription_active':active(current),'subscription_status':current['billing_status'],
                'paid_until':current['paid_until'],'billing_hold':current['billing_hold'],
                'credits':balance(c,w['id']),'cinema_credits':balance(c,w['id'],True)}


def webhook(raw,sig):
    secret=env('STRIPE_WEBHOOK_SECRET')
    if not secret: raise HTTPException(503,'Webhook not configured')
    try: event=stripe.Webhook.construct_event(raw,sig,secret)
    except (ValueError,stripe.SignatureVerificationError): raise HTTPException(400,'Invalid signature')
    if bool(event['livemode'])!=flag('STRIPE_LIVE_MODE'): raise HTTPException(400,'Wrong Stripe mode')
    if event['type'] not in EVENTS: return
    obj=event['data']['object']
    with db() as c:
        c.execute('INSERT INTO billing_inbox(id,event_type,object_id,customer_id) VALUES(%s,%s,%s,%s) ON CONFLICT DO NOTHING',(event['id'],event['type'],obj['id'],obj.get('customer')))
    from app.queue_signal import wake
    wake('billing')


def reconcile_subscription(c,w):
    # Serialize on workspace row before fetching current provider state. Never apply stale event snapshots.
    customer=w['stripe_customer']; subs=stripe_call('GET','subscriptions',{'customer':customer,'status':'all','limit':100})
    candidates=[s for s in subs['data'] if s['status'] not in ('canceled','incomplete_expired')]
    if subs['has_more'] or len(candidates)>1:
        c.execute("UPDATE workspaces SET billing_hold=true,billing_status='review',paid_until=NULL WHERE id=%s",(w['id'],)); return
    if not candidates:
        c.execute("UPDATE workspaces SET billing_status='canceled',paid_until=NULL,stripe_subscription=NULL WHERE id=%s",(w['id'],)); return
    s=stripe_call('GET','subscriptions/'+candidates[0]['id'],{'expand[]':'latest_invoice'})
    items=s['items']['data']; invoice=s.get('latest_invoice'); valid=(s['metadata'].get('workspace_id')==str(w['id']) and len(items)==1 and not s['items']['has_more'] and items[0]['price']['id']==env('STRIPE_MONTHLY_PRICE_ID') and items[0]['quantity']==1)
    paid=valid and s['status']=='active' and isinstance(invoice,dict) and invoice['status']=='paid' and not invoice.get('paid_out_of_band') and invoice['amount_paid']>0
    until=datetime.fromtimestamp(s['current_period_end'],timezone.utc) if paid else None
    c.execute('UPDATE workspaces SET stripe_subscription=%s,billing_status=%s,paid_until=%s WHERE id=%s',(s['id'],s['status'] if valid else 'review',until,w['id']))


def apply_session(c,w,s):
    oid=s['metadata'].get('order_id')
    if not oid: return  # Another application using the same Stripe account.
    order=c.execute('SELECT * FROM billing_orders WHERE id=%s AND workspace_id=%s FOR UPDATE',(UUID(oid),w['id'])).fetchone()
    if not order: raise RuntimeError('Checkout order not found')
    if order['session_id'] not in (None,s['id']) or s['client_reference_id']!=str(w['id']) or s['metadata'].get('workspace_id')!=str(w['id']) or s['customer']!=w['stripe_customer'] or s['mode']!=order['mode']:
        raise RuntimeError('Checkout ownership mismatch')
    c.execute('UPDATE billing_orders SET session_id=%s WHERE id=%s',(s['id'],order['id']))
    if s['status']=='expired':
        c.execute("UPDATE billing_orders SET state='expired' WHERE id=%s AND state='open'",(order['id'],)); return
    if s['status']!='complete': return
    if s['mode']=='subscription':
        reconcile_subscription(c,w)
        # Subscription now exists; subsequent attempts are blocked by canonical Stripe list.
        c.execute("UPDATE billing_orders SET state='paid' WHERE id=%s AND %s='paid'",(order['id'],s['payment_status'])); return
    if s['payment_status']!='paid': return
    lines=stripe_call('GET','checkout/sessions/'+s['id']+'/line_items',{'limit':10})
    line=lines['data'][0] if len(lines['data'])==1 else None
    if not line or lines['has_more'] or line['price']['id']!=order['price_id'] or line['quantity']!=(order['units'] if order['sku']=='cinema_clip' else 1) or s['currency']!='usd' or s['amount_total']!=order['amount_cents']:
        raise RuntimeError('Checkout amount or price mismatch')
    pi=stripe_call('GET','payment_intents/'+s['payment_intent'],{'expand[]':'latest_charge'})
    if pi['status']!='succeeded' or pi['amount_received']!=order['amount_cents'] or pi['customer']!=w['stripe_customer'] or pi['currency']!='usd': raise RuntimeError('Payment not confirmed')
    charge=pi['latest_charge']
    if not isinstance(charge,dict): raise RuntimeError('Charge unavailable')
    c.execute('INSERT INTO '+ledger(order['sku'] in ('cinema_120','cinema_clip'))+'(workspace_id,reference,delta) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',(w['id'],'pack:'+s['id'],order['units']))
    c.execute("UPDATE billing_orders SET state='paid',payment_intent=%s WHERE id=%s",(pi['id'],order['id']))
    if charge['amount_refunded'] or charge['disputed']: apply_charge(c,w,charge)


def apply_charge(c,w,charge):
    order=c.execute('SELECT * FROM billing_orders WHERE workspace_id=%s AND payment_intent=%s',(w['id'],charge['payment_intent'])).fetchone()
    if not order and charge.get('payment_intent'):
        pi=stripe_call('GET','payment_intents/'+charge['payment_intent'])
        oid=pi.get('metadata',{}).get('order_id')
        if oid:
            pending=c.execute('SELECT * FROM billing_orders WHERE workspace_id=%s AND id=%s',(w['id'],UUID(oid))).fetchone()
            if pending:
                # Checkout event will grant net credits after reading current charge.
                if charge['disputed']: c.execute('UPDATE workspaces SET billing_hold=true WHERE id=%s',(w['id'],))
                return
    if order and charge['amount_refunded']:
        # Cumulative proportional reversal; rounding up prevents fractional credit leakage.
        target=min(order['units'],(order['units']*charge['amount_refunded']+order['amount_cents']-1)//order['amount_cents'])
        prefix='refund:'+order['session_id']+':'
        table=ledger(order['sku'] in ('cinema_120','cinema_clip'))
        old=c.execute('SELECT COALESCE(-sum(delta),0)::bigint AS n FROM '+table+' WHERE workspace_id=%s AND left(reference,%s)=%s',(w['id'],len(prefix),prefix)).fetchone()['n']
        if target>old: c.execute('INSERT INTO '+table+'(workspace_id,reference,delta) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',(w['id'],prefix+str(target),old-target))
    if charge['disputed'] or (charge['amount_refunded'] and (not order or order['sku'] in ('cinema_120','cinema_clip'))):
        # Conservative: freeze disputed or subscription-refunded accounts until reviewed.
        c.execute('UPDATE workspaces SET billing_hold=true WHERE id=%s',(w['id'],))


def process_event(c,e):
    typ=e['event_type']; obj=e['object_id']; customer=e['customer_id']
    if typ=='charge.dispute.created':
        dispute=stripe_call('GET','disputes/'+obj); charge=stripe_call('GET','charges/'+dispute['charge']); customer=charge['customer']
    elif typ=='charge.refunded':
        charge=stripe_call('GET','charges/'+obj); customer=charge['customer']
    elif typ.startswith('checkout.session.'):
        session=stripe_call('GET','checkout/sessions/'+obj); customer=session['customer']
    if not customer: return
    w=c.execute('SELECT * FROM workspaces WHERE stripe_customer=%s FOR UPDATE',(customer,)).fetchone()
    if not w: return  # Events from unrelated applications sharing the Stripe account.
    if typ.startswith('checkout.session.'):
        # Fetch after lock to avoid stale payment/refund state.
        session=stripe_call('GET','checkout/sessions/'+obj)
        apply_session(c,w,session)
        if typ=='checkout.session.async_payment_failed' and session['payment_status']!='paid':
            c.execute("UPDATE billing_orders SET state='failed' WHERE session_id=%s AND state='open'",(obj,))
    elif typ.startswith('charge.'):
        charge=stripe_call('GET','charges/'+charge['id']); apply_charge(c,w,charge)
        if typ=='charge.dispute.created': c.execute('UPDATE workspaces SET billing_hold=true WHERE id=%s',(w['id'],))
    else: reconcile_subscription(c,w)


def expire_order(w,request_id):
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(w['id'],))
        order=c.execute('SELECT * FROM billing_orders WHERE workspace_id=%s AND id=%s FOR UPDATE',(w['id'],request_id)).fetchone()
        if not order: raise HTTPException(404,'Order not found')
        if order['state']!='open': return {'state':order['state']}
        if not order['session_id']: raise HTTPException(409,'Retry the original checkout first to recover its Stripe session')
        s=stripe_call('GET','checkout/sessions/'+order['session_id'])
        if s['status']=='open': s=stripe_call('POST','checkout/sessions/'+s['id']+'/expire',{},'expire-'+s['id'])
        if s['status']!='expired': raise HTTPException(409,'Session is already complete; await reconciliation')
        c.execute("UPDATE billing_orders SET state='expired' WHERE id=%s",(request_id,))
        return {'state':'expired'}

def reconcile_order(w,request_id):
    """Authenticated return-path reconciliation using canonical Stripe state; same ledger as webhook."""
    with db() as c:
        current=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(w['id'],)).fetchone()
        order=c.execute('SELECT * FROM billing_orders WHERE workspace_id=%s AND id=%s FOR UPDATE',(w['id'],request_id)).fetchone()
        if not order:raise HTTPException(404,'Order not found')
        if order['session_id'] and order['state']=='open':
            s=stripe_call('GET','checkout/sessions/'+order['session_id'])
            apply_session(c,current,s)
        updated=c.execute('SELECT state FROM billing_orders WHERE id=%s',(request_id,)).fetchone()
        current=c.execute('SELECT * FROM workspaces WHERE id=%s',(w['id'],)).fetchone()
        return {'state':updated['state'],'subscription_active':active(current),'cinema_credits':balance(c,w['id'],True)}
