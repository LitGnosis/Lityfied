"""Backend-only queue client. Never expose endpoint credentials to the browser."""
import hashlib
import os
import re
import time
from pathlib import Path
from urllib.parse import unquote, urlsplit
from uuid import UUID, uuid4
import httpx

TASK = re.compile(r'[A-Za-z0-9_-]{1,160}\Z')
OUTPUT = re.compile(r'gpu-staging/[0-9a-f-]{36}/(image\.jpg|video\.mp4|voice\.mp3|song\.mp3|dialogue\.mp4)\Z')
ACTIVE = {'IN_QUEUE','IN_PROGRESS'}
FAILED = {'FAILED','CANCELLED','TIMED_OUT'}
class ProviderError(RuntimeError): pass

def task_id(value):
    if not isinstance(value,str) or not TASK.fullmatch(value): raise ProviderError('Invalid job ID')
    return value

def configured():
    return bool(TASK.fullmatch(os.getenv('RUNPOD_ENDPOINT_ID','')) and os.getenv('RUNPOD_API_KEY'))

def call(method, suffix, **kwargs):
    if not configured(): raise ProviderError('RunPod configuration unavailable')
    if method=='POST' and suffix=='run':
        from app.runpod_budget import reserve
        reserve(kwargs.get('json',{}).get('input',{}).get('kind'))
    url='https://api.runpod.ai/v2/'+os.environ['RUNPOD_ENDPOINT_ID']+'/'+suffix
    with httpx.Client(timeout=httpx.Timeout(30,connect=10),follow_redirects=False,trust_env=False) as c:
        r=c.request(method,url,headers={'Authorization':'Bearer '+os.environ['RUNPOD_API_KEY']},**kwargs)
        if not 200<=r.status_code<300: raise ProviderError('RunPod HTTP '+str(r.status_code))
        return r.json()

def submit(kind, **payload):
    request_id=str(uuid4())
    body={'input':{'kind':kind,'request_id':request_id,**payload}}
    # No automatic retries: a lost POST response may have created a billable job.
    return task_id(call('POST','run',json=body)['id']),request_id

def poll(task): return call('GET','status/'+task_id(task))

def output(data, expected_kind, request_id=None):
    if data.get('status')!='COMPLETED': raise ProviderError('Job not completed')
    o=data.get('output')
    if not isinstance(o,dict) or o.get('ok') is not True or o.get('kind')!=expected_kind: raise ProviderError('Invalid worker result')
    try: rid=str(UUID(o['request_id']))
    except (ValueError,TypeError,KeyError): raise ProviderError('Invalid output request ID') from None
    name,mime={'image':('image.jpg','image/jpeg'),'image_edit':('image.jpg','image/jpeg'),'speech':('voice.mp3','audio/mpeg'),'video':('video.mp4','video/mp4'),'music':('song.mp3','audio/mpeg'),'lip_sync':('dialogue.mp4','video/mp4')}[expected_kind]
    if request_id is not None and request_id!=rid: raise ProviderError('Wrong output request ID')
    if o.get('key')!=f'gpu-staging/{rid}/{name}' or o.get('mime')!=mime or type(o.get('bytes')) is not int or not 0<o['bytes']<=100_000_000 or not re.fullmatch(r'[0-9a-f]{64}',str(o.get('sha256',''))): raise ProviderError('Invalid output metadata')
    return o

def wait(task, kind, request_id, timeout=1200):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        d=poll(task); state=d.get('status')
        if state=='COMPLETED': return output(d,kind,request_id)
        if state in FAILED: raise ProviderError('Worker terminal state '+state)
        if state not in ACTIVE: raise ProviderError('Unexpected worker state')
        time.sleep(5)
    raise ProviderError('Polling deadline; reconcile task '+task+' before retry')

def signed_input_key(url):
    """Existing app generates private path-style R2 URLs. Pass only their object keys."""
    p=urlsplit(url); endpoint=urlsplit(os.environ['S3_ENDPOINT']); prefix='/'+os.environ['S3_BUCKET']+'/'
    if p.scheme!='https' or p.netloc!=endpoint.netloc or p.username or p.password or p.fragment or not p.path.startswith(prefix): raise ProviderError('Input is not in configured private bucket')
    key=unquote(p.path[len(prefix):])
    if not re.fullmatch(r'(films|unified|admin-live-verify|gpu-staging)/[A-Za-z0-9_./-]{1,450}',key) or any(x in ('','.','..') for x in key.split('/')): raise ProviderError('Unsafe object key')
    return key

def download_verified(s3,bucket,key,path,expected_sha=None,expected_bytes=None,limit=100_000_000):
    if not OUTPUT.fullmatch(key): raise ProviderError('Unexpected staging key')
    r=s3.get_object(Bucket=bucket,Key=key); h=hashlib.sha256(); n=0
    try:
        size=r['ContentLength']; sha=r.get('Metadata',{}).get('sha256','')
        if not 0<size<=limit or not re.fullmatch(r'[0-9a-f]{64}',sha) or (expected_sha and sha!=expected_sha) or (expected_bytes is not None and size!=expected_bytes): raise ProviderError('Unexpected storage metadata')
        with open(path,'wb') as f:
            for block in iter(lambda:r['Body'].read(1024*1024),b''):
                n+=len(block)
                if n>limit: raise ProviderError('Output size limit')
                h.update(block); f.write(block)
        if n!=size or h.hexdigest()!=sha: raise ProviderError('Storage integrity mismatch')
    except Exception:
        Path(path).unlink(missing_ok=True); raise
    finally:r['Body'].close()
