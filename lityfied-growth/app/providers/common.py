"""Operator-configured HTTPS media endpoints. Never accept endpoint URLs from customers."""
import re
from urllib.parse import urlsplit
import httpx
from app.core import env

class ProviderUnavailable(RuntimeError): pass

def checked_url(value, hosts=None):
    p=urlsplit(value)
    if p.scheme!='https' or not p.hostname or p.username or p.password or p.port not in (None,443) or p.fragment:
        raise ProviderUnavailable('HTTPS provider URL required')
    if hosts is not None and p.hostname.lower() not in hosts:
        raise ProviderUnavailable('Unapproved provider output host')
    return value

def endpoint(prefix):
    return checked_url(env(prefix+'_ENDPOINT').rstrip('/'))

def configured(prefix):
    try:
        endpoint(prefix)
        return bool(env(prefix+'_API_KEY'))
    except (ValueError,ProviderUnavailable):return False

def headers(prefix):
    token=env(prefix+'_API_KEY')
    if not token:raise ProviderUnavailable('Provider token required')
    return {'Authorization':'Bearer '+token}

def json_call(prefix,method,suffix='',body=None):
    with httpx.Client(timeout=httpx.Timeout(45,connect=10),follow_redirects=False,trust_env=False) as c:
        r=c.request(method,endpoint(prefix)+suffix,headers=headers(prefix),json=body)
        if not 200<=r.status_code<300:raise ProviderUnavailable('Provider HTTP '+str(r.status_code))
        return r.json()

def binary_call(prefix,suffix,body,max_bytes,mime):
    with httpx.Client(timeout=httpx.Timeout(180,connect=10),follow_redirects=False,trust_env=False) as c:
        with c.stream('POST',endpoint(prefix)+suffix,headers=headers(prefix),json=body) as r:
            if not 200<=r.status_code<300:raise ProviderUnavailable('Provider HTTP '+str(r.status_code))
            if r.headers.get('content-type','').split(';')[0]!=mime:raise ProviderUnavailable('Unexpected media type')
            data=bytearray()
            for block in r.iter_bytes():
                data.extend(block)
                if len(data)>max_bytes:raise ProviderUnavailable('Provider asset too large')
            if not data:raise ProviderUnavailable('Empty asset')
            return bytes(data)

def fetch_output(url,path,prefix='VIDEO_PROVIDER',limit=100_000_000):
    hosts={x.strip().lower() for x in env(prefix+'_OUTPUT_HOSTS').split(',') if x.strip()}
    checked_url(url,hosts)
    with httpx.Client(timeout=90,follow_redirects=False,trust_env=False) as c:
        with c.stream('GET',url) as r:
            if not 200<=r.status_code<300:raise ProviderUnavailable('Asset download failed')
            n=0
            with open(path,'wb') as out:
                for block in r.iter_bytes():
                    n+=len(block)
                    if n>limit:raise ProviderUnavailable('Asset too large')
                    out.write(block)
            if not n:raise ProviderUnavailable('Empty asset')

def task_id(value):
    if not isinstance(value,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,100}',value):raise ProviderUnavailable('Invalid task ID')
    return value
