"""No network, no Stripe calls, no production database. Executed in the Render image build."""
import io,base64,shutil,tempfile,zipfile
from pathlib import Path
from uuid import uuid4
from unittest.mock import patch
from PIL import Image
from app.main import app
from fastapi.testclient import TestClient
from app import unified_worker as worker,film_encode as enc
from app.project_contract import normalize_image,context_snapshot,valid_path
from app.code_bundle import zip_bundle
from app.unified_contract import Brief,units
from app.director_styles import snapshot
from app.omni_contract import RunBrief,quote_plan
from app.office import export as office_export
from app.manuscript_contract import split_source,plan_timeline
from app import captions,ltx

def main():
    with TestClient(app) as client:
        assert client.get('/healthz').status_code==200
        assert client.get('/leaddesk').status_code==200
        assert client.get('/v1/leaddesk/pages').status_code==401
        from app.leaddesk import verified
        assert not verified({'owner_email':'owner@example.com'})
        assert verified({'owner_email':'Owner@example.com','owner_email_verified_at':True,'verified_owner_email':'owner@example.com'})
        assert client.post('/v1/unified/billing/'+str(uuid4())+'/reconcile',json={}).status_code==401
        assert client.get('/unified').status_code==200
        assert client.get('/admin').status_code==401
        assert client.get('/v1/launch-admin/summary').status_code==401
        assert client.post('/v1/launch-admin/refund',json={}).status_code==401
        assert client.get('/assets/launch-admin.js').status_code==200
        assert client.get('/core').status_code==200
        assert client.get('/assets/core-studio.js').status_code==200
        assert client.get('/v1/unified/core/jobs/'+str(uuid4())+'/preview/photo.jpg').status_code==401
        print('PASS: core studio page, assets and authenticated media preview',flush=True)
        from app import core_launch,launch_admin
        from fastapi import HTTPException
        with patch.dict(__import__('os').environ,{},clear=True):
            assert not core_launch.permitted('photo') and not core_launch.checkout_ready()
            try:launch_admin.admin({'owner_email':'unverified@example.invalid'})
            except HTTPException as e:assert e.status_code==403
            else:raise AssertionError('Admin must fail closed')
        assert core_launch.advanced_units('music',30)==2 and core_launch.advanced_units('lip_sync')==2
        print('PASS: core launch gate and protected admin routes; no GPU requests',flush=True)
        from app import advanced_media
        from unittest.mock import MagicMock
        owner,other,job=uuid4(),uuid4(),uuid4()
        prefix='/v1/unified/advanced'
        for suffix in ('/config','/jobs',f'/jobs/{job}',f'/jobs/{job}/download',f'/jobs/{job}/preview'):
            assert client.get(prefix+suffix).status_code==401
        assert client.get('/assets/advanced-studio.js').status_code==200
        # A foreign job must be unavailable before any R2 operation.
        c=MagicMock()
        c.execute.return_value.fetchone.return_value=None
        app.dependency_overrides[advanced_media.session]=lambda:{'id':other}
        try:
            with patch.object(advanced_media,'db') as database,patch.object(advanced_media.storage,'client') as storage_client:
                database.return_value.__enter__.return_value=c
                for suffix in (f'/jobs/{job}',f'/jobs/{job}/download',f'/jobs/{job}/preview'):
                    assert client.get(prefix+suffix).status_code==404
                    sql,params=c.execute.call_args.args
                    assert 'workspace_id=%s' in sql and params==(job,other)
                assert not storage_client.called
        finally:app.dependency_overrides.pop(advanced_media.session,None)
        print('PASS: advanced media HTTP auth, cross-workspace query scoping and frontend asset; storage mocked',flush=True)

        assert client.get('/office').status_code==200
        data={'title':'QA','sections':[{'heading':'Test','body':'Real file export'}],'columns':['Value'],'rows':[['42']]}
        with patch('app.clip.origin',return_value='https://studio.example.com'),patch('app.free_office.permitted',return_value=True):
            for fmt in ('docx','xlsx','pptx','pdf'):
                result=client.post('/v1/free-office/export',json={'format':fmt,'content':data},headers={'Origin':'https://studio.example.com'})
                assert result.status_code==200 and result.content.startswith(b'%PDF' if fmt=='pdf' else b'PK')
            assert client.post('/v1/free-office/export',json={'format':'docx','content':data},headers={'Origin':'https://wrong.example.com'}).status_code==403
        print('PASS: free office HTTP exports in four formats and origin protection',flush=True)
        assert client.post('/v1/unified/membership/'+str(uuid4())+'/expire',json={}).status_code==401
        assert client.post('/v1/unified/credits/'+str(uuid4())+'/expire',json={}).status_code==401
        assert client.get('/omni').status_code==200
        assert client.get('/manuscripts').status_code==200
        assert client.get('/v1/manuscripts').status_code==401
        assert client.get('/v1/omni/runs').status_code==401
        assert client.get('/v1/unified/config').json()['monthly_price_cents']==2000
        from app.release_readiness import GROUPS
        with patch.dict(__import__('os').environ,{},clear=True):
            config=client.get('/v1/unified/provider-status').json()['configured']
            assert set(config)==set(GROUPS) and not any(config.values())
        from app import billing
        from fastapi import HTTPException
        with patch('app.billing.flag',return_value=False),patch('app.billing.stripe_call') as stripe_call:
            try:billing.checkout({},uuid4(),'monthly')
            except HTTPException as exc:assert exc.status_code==503
            else:raise AssertionError('Checkout gate failed')
            assert not stripe_call.called
        with patch('app.clip.flag',return_value=False):assert client.get('/v1/clip/availability').json()['login_open'] is False
        for path in ('/v1/unified/jobs','/v1/unified/projects','/v1/unified/voices','/v1/unified/jobs/'+str(uuid4())+'/code.zip'):
            assert client.get(path).status_code==401, path
    from app import runpod_budget
    from app.providers import runpod_client
    with patch.dict(__import__('os').environ,{},clear=True):
        assert not runpod_budget.ready()
    config={'RUNPOD_DAILY_CAP_CENTS':'100','RUNPOD_MONTHLY_CAP_CENTS':'1000',**{'RUNPOD_MAX_'+k.upper()+'_CENTS':'50' for k in runpod_budget.KINDS},'RUNPOD_ENDPOINT_ID':'test','RUNPOD_API_KEY':'synthetic'}
    with patch.dict(__import__('os').environ,config,clear=True),patch.object(runpod_budget,'db') as database,patch.object(runpod_client.httpx,'Client') as http:
        c=database.return_value.__enter__.return_value
        c.execute.return_value.fetchone.return_value={'daily':75,'monthly':75}
        assert runpod_budget.ready()
        try:runpod_client.call('POST','run',json={'input':{'kind':'music'}})
        except runpod_budget.BudgetUnavailable:pass
        else:raise AssertionError('Budget gate failed')
        assert not http.called
        c.reset_mock()
        c.execute.return_value.fetchone.return_value={'daily':0,'monthly':990}
        try:runpod_budget.reserve('video')
        except runpod_budget.BudgetUnavailable:pass
        else:raise AssertionError('Monthly budget gate failed')
        c.execute.return_value.fetchone.return_value={'daily':0,'monthly':0}
        runpod_budget.reserve('speech')
        assert 'INSERT INTO runpod_budget_reservations' in c.execute.call_args.args[0]
    print('PASS: fail-closed GPU daily/monthly reservation guard; database mocked, no GPU requests',flush=True)
    lp=ltx.payload('https://storage.example.com/source.jpg','Test');assert lp['duration']==6 and lp['generate_audio'] and lp['enable_safety_checker']
    print('PASS: LTX audiovisual request contract; no live generation',flush=True)
    from alembic.config import Config
    from alembic.script import ScriptDirectory
    chain=ScriptDirectory.from_config(Config('alembic.ini'))
    assert chain.get_current_head()=='creator_023_custom_media_engine'
    assert chain.get_revision('creator_020_github_sync').down_revision=='creator_019_firefly'
    assert chain.get_revision('creator_019_firefly').down_revision=='creator_018_live_verify'
    assert chain.get_revision('creator_018_live_verify').down_revision=='creator_017_vault'
    assert chain.get_revision('creator_017_vault').down_revision=='ld_016_phase1'
    assert chain.get_revision('ld_016_phase1').down_revision=='ld_015_baseline'
    print('PASS: Alembic revision chain; no production migration',flush=True)
    from app import billing
    from fastapi import HTTPException
    import time,hmac,hashlib,json
    from unittest.mock import MagicMock
    secret='whsec_synthetic_test_only'
    raw=json.dumps({'id':'evt_test','object':'event','type':'checkout.session.completed','livemode':False,'data':{'object':{'id':'cs_test_synthetic','customer':'cus_test'}}}).encode()
    timestamp=str(int(time.time()))
    signature='t='+timestamp+',v1='+hmac.new(secret.encode(),timestamp.encode()+b'.'+raw,hashlib.sha256).hexdigest()
    conn=MagicMock()
    with patch('app.billing.env',return_value=secret),patch('app.billing.flag',return_value=False),patch('app.billing.db') as database,patch('app.queue_signal.wake') as wake:
        database.return_value.__enter__.return_value=conn
        try:billing.webhook(raw,'t='+timestamp+',v1='+'0'*64)
        except HTTPException as exc:assert exc.status_code==400
        else:raise AssertionError('Invalid signature accepted')
        assert not database.called
        billing.webhook(raw,signature)
        assert 'ON CONFLICT DO NOTHING' in conn.execute.call_args.args[0]
        assert conn.execute.call_args.args[1][0]=='evt_test'
        wake.assert_called_once_with('billing')
    print('PASS: actual Stripe signature verification and durable inbox insert contract; no Stripe request',flush=True)
    img=io.BytesIO();Image.new('RGB',(40,40),'blue').save(img,'PNG')
    assert normalize_image(base64.b64encode(img.getvalue()).decode()).startswith(b'\xff\xd8')
    assert context_snapshot({'title':'A','context':'abc','revision':1},[])['revision']==1
    assert not valid_path('../outside') and not valid_path('a/../outside') and not valid_path('CON.txt')
    with zipfile.ZipFile(io.BytesIO(zip_bundle([{'path':'main.py','content':'print("hello")'}]))) as z:
        assert z.read('main.py')==b'print("hello")'
    brief=Brief(request_id=uuid4(),kind='video',title='Test',prompt='Synthetic media test',seconds=5,music=True,narration=True,rights=True,max_credits=10)
    assert units(brief.model_dump())==5
    assert 'cartoon' in snapshot('film',1,[{'revision':1,'scene_no':None,'instruction':'blue','visual_style':'cartoon'}])['style']
    r=RunBrief(request_id=uuid4(),project_id=uuid4(),project_revision=1,recipe='promo',title='Test',prompt='Synthetic media test',rights=True,max_credits=10)
    q=quote_plan(r);assert q['credits']==7 and [t['depends_on'] for t in q['tasks']]==[None,0,1]
    office={'title':'QA','sections':[{'heading':'Test','body':'Synthetic text.'}],'columns':['Value'],'rows':[['=1+1'],['42']]}
    for fmt in ('docx','xlsx','pptx','pdf'):
        raw=office_export(office,fmt)
        assert raw.startswith(b'%PDF' if fmt=='pdf' else b'PK')
    from openpyxl import load_workbook
    sheet=load_workbook(io.BytesIO(office_export(office,'xlsx'))).active
    assert sheet['A2'].data_type=='s' and sheet['A3'].value==42
    source='Chapter 1\n'+('word '*74999)+'\nChapter 2\n'+('word '*74995)
    chunks,words=split_source(source);assert words==149998 and ''.join(c['source_text'] for c in chunks)==source
    timeline=plan_timeline(chunks,120,15);assert timeline['runtime_seconds']==7200 and len(timeline['shots'])==480
    assert all(s['start_seconds']==i*15 for i,s in enumerate(timeline['shots']))
    print('PASS: 149,998-word lossless manuscript ingestion and 480-shot / 120-minute timing plan',flush=True)
    print('PASS: editable DOCX, XLSX, PPTX and PDF exports; formula injection neutralized',flush=True)
    print('PASS: Omni production recipe, dependency chain and bounded credit budget',flush=True)
    print('PASS: unified routes, image ingestion, project context, code ZIP, quote, director scope',flush=True)
    with tempfile.TemporaryDirectory() as d:
        root=Path(d)
        clip=root/'clip-00.mp4';voice=root/'voice.mp3';music=root/'track.mp3';final=root/'final.mp4'
        enc.run(['ffmpeg','-nostdin','-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=24','-f','lavfi','-i','sine=frequency=220:sample_rate=48000','-t','5','-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-c:a','aac',str(clip)])
        for target,freq,duration in [(voice,440,3),(music,330,5)]:
            enc.run(['ffmpeg','-nostdin','-v','error','-y','-f','lavfi','-i',f'sine=frequency={freq}:sample_rate=48000','-t',str(duration),'-c:a','libmp3lame',str(target)])
        def download(key,path):shutil.copyfile(root/key.split('/')[-1],path)
        def upload(key,path):shutil.copyfile(path,root/key.split('/')[-1])
        j={'id':uuid4(),'workspace_id':uuid4()}
        p={'seconds':5,'narration':True,'music':True}
        cp={'plan':{'caption':'Lityfied QA','script':'Synthetic test','voiceover':'Synthetic audio, not speech'}}
        with patch.object(worker.storage,'download',side_effect=download),patch.object(worker.storage,'upload',side_effect=upload),patch.object(worker,'finish') as done:
            worker.assemble(j,p,cp)
            assert done.call_count==1 and done.call_args.args[1]['assets']==['final.mp4','voice.mp3','track.mp3']
        srt=root/'captions.srt';srt.write_text(captions.build_srt({'segments':[{'start':0.2,'end':2.0,'text':'Synthetic caption'},{'start':2.1,'end':4.8,'text':'Second caption'}]},5));assert '00:00:00,200 --> 00:00:02,000' in srt.read_text()
        captioned=root/'captioned.mp4';captions.burn(final,srt,captioned,5);enc.check(captioned,5)
        print('PASS: timed SRT creation and actual FFmpeg subtitle rendering; no transcription API call',flush=True)
        data=enc.check(final,5)
        video=next(s for s in data['streams'] if s['codec_type']=='video')
        assert (video['width'],video['height'])==(1280,720)
    print('PASS: actual FFmpeg 5-second 720p MP4 assembly, two audio overlays and caption; all inputs synthetic, zero provider calls',flush=True)
if __name__=='__main__':main()
