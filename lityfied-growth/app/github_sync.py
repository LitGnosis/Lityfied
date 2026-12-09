"""Verify signed GitHub push delivery without triggering deployments."""
import hmac,hashlib,re,json
import httpx
from fastapi import APIRouter,Request,HTTPException,Header
from starlette.concurrency import run_in_threadpool
from app.core import db,env

router=APIRouter()
REPO='LitGnosis/Lityfied'
BRANCH='recovery/creator-lab-render-20261205'
def record(raw,signature,delivery,event):
    key=env('GITHUB_WEBHOOK_SECRET')
    if len(key)<32:raise HTTPException(503,'GitHub webhook not configured')
    expected='sha256='+hmac.new(key.encode(),raw,hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected,signature):raise HTTPException(401,'Invalid signature')
    if event!='push':return {'accepted':False}
    if not re.fullmatch(r'[A-Za-z0-9-]{1,100}',delivery):raise HTTPException(422,'Invalid delivery')
    try:p=json.loads(raw)
    except ValueError:raise HTTPException(400,'Invalid event') from None
    if p.get('repository',{}).get('full_name')!=REPO or p.get('ref')!='refs/heads/'+BRANCH:return {'accepted':False}
    sha=p.get('after','')
    if not re.fullmatch(r'[0-9a-f]{40}',sha) or sha=='0'*40:raise HTTPException(422,'Invalid revision')
    with db() as c:
        c.execute('INSERT INTO github_push_deliveries(delivery_id,commit_sha) VALUES(%s,%s) ON CONFLICT DO NOTHING',(delivery,sha))
    return {'accepted':True}

@router.post('/webhooks/github')
async def webhook(request:Request,x_hub_signature_256:str=Header(default=''),x_github_delivery:str=Header(default=''),x_github_event:str=Header(default='')):
    raw=await request.body()
    if len(raw)>2*1024*1024:raise HTTPException(413,'Event too large')
    return await run_in_threadpool(record,raw,x_hub_signature_256,x_github_delivery,x_github_event)

def probe():
    if len(env('GITHUB_WEBHOOK_SECRET'))<32:raise RuntimeError('GitHub webhook not configured')
    with httpx.Client(timeout=15,follow_redirects=False,trust_env=False) as c:
        r=c.get('https://api.github.com/repos/'+REPO+'/git/ref/heads/'+BRANCH,headers={'Accept':'application/vnd.github+json'})
        r.raise_for_status();sha=r.json()['object']['sha']
    with db() as c:
        row=c.execute('SELECT 1 FROM github_push_deliveries WHERE commit_sha=%s',(sha,)).fetchone()
    if not row:raise RuntimeError('Current branch has no verified push delivery')
    deployed=env('RENDER_GIT_COMMIT')
    if not deployed or deployed!=sha:raise RuntimeError('Current deployed revision not verified')
    return 'Signed push received and deployed revision matches GitHub branch'
