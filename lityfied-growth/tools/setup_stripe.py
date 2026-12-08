"""Owner-operated setup. Never writes secrets to disk."""
import argparse
from urllib.parse import urlsplit
from app.billing import stripe_call,CATALOG,EVENTS,API_VERSION
from app.core import env,flag
p=argparse.ArgumentParser(); p.add_argument('command',choices=['prices','webhook']); p.add_argument('--sku',choices=tuple(CATALOG)); a=p.parse_args()
if flag('STRIPE_LIVE_MODE') and env('CONFIRM_LIVE_CATALOG')!='yes':
    p.error('Live catalog changes require CONFIRM_LIVE_CATALOG=yes')
if a.command=='prices':
    for sku,(mode,amount,units,var) in CATALOG.items():
        if a.sku and sku!=a.sku: continue
        lookup='lityfied_growth_v1_'+sku
        existing=stripe_call('GET','prices',{'lookup_keys[]':lookup,'active':'true','limit':10})['data']
        if existing:
            if len(existing)!=1: raise RuntimeError('Duplicate active lookup key')
            price=existing[0]
        else:
            data={'currency':'usd','unit_amount':amount,'lookup_key':lookup,'product_data[name]': 'Lityfied Cinema — 120 minutes' if sku=='cinema_120' else 'Lityfied Cinema — 5-second clip' if sku=='cinema_clip' else ('Lityfied Growth Monthly' if mode=='subscription' else f'Lityfied {units} AI credits')}
            if mode=='subscription': data['recurring[interval]']='month'
            price=stripe_call('POST','prices',data,'catalog-'+lookup)
        if price['unit_amount']!=amount or price['currency']!='usd' or price['type']!=('recurring' if mode=='subscription' else 'one_time') or (mode=='subscription' and (price['recurring']['interval']!='month' or price['recurring']['interval_count']!=1 or price['recurring']['usage_type']!='licensed')): raise RuntimeError('Existing price incompatible with catalog')
        print(f'{var}={price["id"]}')
else:
    base=env('PUBLIC_BASE_URL').rstrip('/')
    if urlsplit(base).scheme!='https' or not urlsplit(base).hostname: p.error('Set PUBLIC_BASE_URL to the deployed HTTPS API origin')
    url=base+'/webhooks/stripe'
    existing=stripe_call('GET','webhook_endpoints',{'limit':100})
    if existing['has_more'] or any(x['url']==url for x in existing['data']): p.error('Existing endpoint or more than 100 endpoints; use Stripe Dashboard to recover/configure it')
    data={'url':url,'api_version':API_VERSION,'description':'Lityfied Growth billing inbox'}
    for i,event in enumerate(sorted(EVENTS)): data[f'enabled_events[{i}]']=event
    endpoint=stripe_call('POST','webhook_endpoints',data)
    print('Webhook endpoint:',endpoint['id'])
    print('STRIPE_WEBHOOK_SECRET='+endpoint['secret'])
