"""Optional LTX 2.3 Fast audiovisual provider. Six generated seconds trimmed to five.
No automatic fallback or paid retry. Separate explicit price ceiling.
"""
from decimal import Decimal
import re
from app import film_providers as provider
from app.core import env,flag
ENDPOINT='fal-ai/ltx-2.3/image-to-video/fast'
def check_price():
    if not flag('UNIFIED_LTX_ENABLED'):raise provider.Terminal('LTX disabled')
    ceiling=Decimal(env('LTX_MAX_USD_PER_SECOND','0'))
    if not Decimal('0')<ceiling<=Decimal('0.10'):raise provider.Terminal('LTX price ceiling not approved')
    d=provider.request('GET','https://api.fal.ai/v1/models/pricing',provider.fal_headers(),params={'endpoint_id':ENDPOINT}).json()
    p=[x for x in d['prices'] if x['endpoint_id']==ENDPOINT]
    if len(p)!=1 or p[0]['currency']!='USD' or p[0]['unit'].lower().strip().replace('_',' ') not in ('second','seconds','video second','video seconds','generated second','generated seconds') or not Decimal(0)<Decimal(str(p[0]['unit_price']))<=ceiling:
        raise provider.Terminal('LTX price cannot be verified')
    return p[0]
def payload(url,motion):
    return {'image_url':url,'prompt':motion[:950],'duration':6,'resolution':'1080p','aspect_ratio':'16:9','fps':25,'generate_audio':True,'enable_safety_checker':True}
def submit(url,motion):
    check_price()
    d=provider.request('POST','https://queue.fal.run/'+ENDPOINT,provider.fal_headers()|{'X-Fal-Request-Start-Timeout':'1800'},json=payload(url,motion)).json()
    task=d['request_id']
    if not re.fullmatch(r'[A-Za-z0-9-]{1,100}',task):raise ValueError('Invalid LTX request ID')
    return task
def status(task):
    if not re.fullmatch(r'[A-Za-z0-9-]{1,100}',task):raise ValueError('Invalid LTX request ID')
    base='https://queue.fal.run/fal-ai/ltx-2.3/requests/'+task
    d=provider.request('GET',base+'/status',provider.fal_headers()).json()
    if d.get('status') in ('IN_QUEUE','IN_PROGRESS'):return {'status':'RUNNING'}
    if d.get('status') in ('FAILED','CANCELED','CANCELLED') or (d.get('status')=='COMPLETED' and (d.get('error') or d.get('error_type'))):return {'status':'FAILED'}
    if d.get('status')!='COMPLETED':raise provider.Terminal('Unknown LTX status')
    data=provider.request('GET',base,provider.fal_headers()).json()
    return {'status':'SUCCEEDED','output':[data['video']['url']]}
