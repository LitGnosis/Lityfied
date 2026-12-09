"""Adobe Firefly Services: server-side OAuth, bounded async requests and output validation."""
import io,re,time,threading
from urllib.parse import urlsplit
import httpx
from PIL import Image
from app.core import env

BASE='https://firefly-api.adobe.io'
SCOPES='openid,AdobeID,session,additional_info,read_organizations,firefly_api,ff_apis'
_lock=threading.Lock()
_cache=None
class Rejected(RuntimeError):pass

def access_token():
    global _cache
    with _lock:
        cid=env('ADOBE_CLIENT_ID');secret=env('ADOBE_CLIENT_SECRET')
        if not cid or not secret:raise RuntimeError('Adobe credentials missing')
        if _cache and _cache[0]==cid and time.monotonic()<_cache[2]:return _cache[1]
        with httpx.Client(timeout=20,trust_env=False,follow_redirects=False) as c:
            r=c.post('https://ims-na1.adobelogin.com/ims/token/v3',data={'grant_type':'client_credentials','client_id':cid,'client_secret':secret,'scope':env('ADOBE_SCOPES',SCOPES)})
            r.raise_for_status();p=r.json()
        token=p['access_token']
        if not token or p.get('token_type','bearer').lower()!='bearer':raise ValueError('Invalid Adobe token')
        _cache=(cid,token,time.monotonic()+max(0,int(p['expires_in'])-120))
        return token

def api(method,path,**kw):
    with httpx.Client(timeout=httpx.Timeout(60,connect=10),follow_redirects=False,trust_env=False) as c:
        headers={'Authorization':'Bearer '+access_token(),'x-api-key':env('ADOBE_CLIENT_ID'),'Accept':'application/json'}
        headers.update(kw.pop('headers',{}))
        r=c.request(method,BASE+path,headers=headers,**kw)
        if method=='POST' and r.status_code in (400,401,403,404,413,415,422):raise Rejected('Adobe rejected request')
        r.raise_for_status();return r.json()

def upload(raw,mime):
    p=api('POST','/v2/storage/image',headers={'Content-Type':mime},content=raw)
    return p['images'][0]['id']

def source(identifier):return {'uploadId':identifier}

def payload(operation,p,ids):
    if operation=='generate':
        b={'prompt':p['prompt'],'contentClass':p['content_class'],'numVariations':1,'size':{'width':p['width'],'height':p['height']}}
        for role in ('style','structure'):
            if role in ids:b[role]={'strength':p['strength'],'imageReference':{'source':source(ids[role])}}
        return b
    b={'image':{'source':source(ids['source'])},'numVariations':1}
    if p['prompt']:b['prompt']=p['prompt']
    if operation=='fill':b['image']['mask']=source(ids['mask'])
    if operation=='expand':b['size']={'width':p['width'],'height':p['height']}
    return b

def submit(operation,p,ids):
    if operation not in ('generate','fill','expand'):raise ValueError('Unsupported operation')
    data=api('POST','/v3/images/'+operation+'-async',json=payload(operation,p,ids))
    jid=data['jobId']
    if not re.fullmatch(r'[A-Za-z0-9:._-]{1,250}',jid):raise ValueError('Invalid Adobe job identifier')
    return jid

def status(jid):
    if not re.fullmatch(r'[A-Za-z0-9:._-]{1,250}',jid):raise ValueError('Invalid Adobe job identifier')
    return api('GET','/v3/status/'+jid)

def download(url):
    u=urlsplit(url)
    hosts={x.strip().lower() for x in env('ADOBE_OUTPUT_HOSTS','pre-signed-firefly-prod.s3-accelerate.amazonaws.com').split(',') if x.strip()}
    if u.scheme!='https' or u.hostname not in hosts or u.username or u.password or u.port not in (None,443):raise ValueError('Unapproved Adobe output host')
    raw=bytearray()
    with httpx.Client(timeout=60,trust_env=False,follow_redirects=False) as c:
        with c.stream('GET',url) as r:
            r.raise_for_status()
            for block in r.iter_bytes():
                raw.extend(block)
                if len(raw)>25_000_000:raise ValueError('Adobe output too large')
    with Image.open(io.BytesIO(raw)) as im:
        if im.width*im.height>20_000_000 or getattr(im,'n_frames',1)!=1:raise ValueError('Invalid output dimensions')
        out=io.BytesIO();im.convert('RGB').save(out,format='JPEG',quality=94)
        return out.getvalue()
