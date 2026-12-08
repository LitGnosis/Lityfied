"""Submit exactly one paid-provider 15-second QA job, using an owner QA workspace."""
import argparse,os,time,uuid
from urllib.parse import urlsplit
import httpx

p=argparse.ArgumentParser();p.add_argument('--confirm-paid-provider-cost',action='store_true',required=True)
p.add_argument('--request-id',type=uuid.UUID,required=True,help='Reuse the same UUID when resuming the same submission');p.add_argument('--wait-seconds',type=int,default=600);a=p.parse_args()
base=os.environ['PUBLIC_BASE_URL'].rstrip('/');assert urlsplit(base).scheme=='https'
with httpx.Client(base_url=base,headers={'Authorization':'Bearer '+os.environ['WORKSPACE_KEY']},timeout=30,follow_redirects=False) as c:
    def get(path,**kwargs):
        r=c.get(path,**kwargs);r.raise_for_status();return r.json()
    q=get('/v1/films/quote',params={'seconds':15});assert q['engine']=='heygen' and q['credits']==3 and q['audio']=='native',q
    body={'request_id':str(a.request_id),'title':'Cinema QA — Evening Train','script':'A red passenger train approaches a station at dusk. A fictional conductor says: "Next stop, Dallas." We hear rolling wheels and a station bell.','style':'Natural cinematic live-action, stable camera, clear dialogue and environmental audio','seconds':15,'max_credits':3}
    r=c.post('/v1/films',json=body);r.raise_for_status();f=r.json();fid=f['id'];print('Film:',fid,flush=True)
    end=time.monotonic()+a.wait_seconds
    while time.monotonic()<end:
        f=get('/v1/films/'+fid);print(f['state'],f.get('completed_shots'),flush=True)
        if f['state']=='complete':
            print('PASS: render completed; authenticate to GET /v1/films/'+fid+'/download to retrieve the MP4. Watch and listen to it before widening the release.');break
        if f['state'] in ('failed','uncertain'): raise SystemExit('Review required: '+str(f.get('error')))
        time.sleep(10)
    else: raise SystemExit('Still queued/running; check the same film ID. Do not create a new request.')
