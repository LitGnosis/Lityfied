"""Read-only HTTP concurrency check; run against the deployed TEST service."""
import os, urllib.request, json, time, statistics
from concurrent.futures import ThreadPoolExecutor
base=os.environ['PUBLIC_BASE_URL'].rstrip('/')
key=os.environ['WORKSPACE_KEY']
assert base.startswith('https://'), 'Use staging HTTPS URL'
def run(i):
    path='/readyz' if i%2==0 else '/v1/billing/status'
    req=urllib.request.Request(base+path,headers={'Authorization':'Bearer '+key,'Cache-Control':'no-cache'})
    start=time.monotonic()
    with urllib.request.urlopen(req,timeout=40) as r:
        assert r.status==200
        data=json.load(r)
        if i%2: assert isinstance(data['credits'],int) and isinstance(data['subscription_active'],bool)
        else: assert data['status']=='ready'
    return (time.monotonic()-start)*1000
with ThreadPoolExecutor(max_workers=16) as p: results=list(p.map(run,64))
print(f'PASS: {len(results)} HTTP requests; median {statistics.median(results):.0f} ms; max {max(results):.0f} ms')
print('This does not prove pool limits or debit race safety; run verify_db.py on the service.')
