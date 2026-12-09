"""Tenant-scoped cinema creation and isolated credit reservations."""
from uuid import UUID,uuid4
from fastapi import HTTPException
from pydantic import BaseModel,Field
from app.core import db,env
from app import billing,cinema_economics as economics
from app.queue_signal import wake
from app.continuity import StoryBible,build_plan
from app.director_styles import VisualStyle,style_text
from psycopg.types.json import Jsonb

class FilmRequest(BaseModel):
    request_id:UUID
    title:str=Field(min_length=1,max_length=120)
    script:str=Field(min_length=1,max_length=240000)
    style:str=Field(min_length=1,max_length=300)
    visual_style:VisualStyle='custom'
    seconds:int=Field(ge=5,le=7200,multiple_of=5)
    max_credits:int=Field(ge=1,le=1000000000)
    story_bible:StoryBible=Field(default_factory=StoryBible)


def price(seconds): return economics.quote(seconds)['credits']


def preflight(body):
    mode=economics.engine()
    try: plan=build_plan(body.script,economics.split_seconds(body.seconds,mode),body.story_bible)
    except ValueError as exc: raise HTTPException(422,str(exc)) from None
    return {"estimate":economics.estimate(body.seconds,mode),"visual_direction":style_text(body.style,body.visual_style),"story_bible":body.story_bible.model_dump(),"shots":plan}


def create(w,body):
    wid=w['id']
    selected_style=style_text(body.style,body.visual_style)
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(wid,))
        old=c.execute('SELECT * FROM films WHERE workspace_id=%s AND request_id=%s',(wid,body.request_id)).fetchone()
        if old:
            if (old['title'],old['script'],old['style'],old['duration_seconds'],StoryBible.model_validate(old['story_bible']).model_dump())!=(body.title,body.script,selected_style,body.seconds,body.story_bible.model_dump()): raise HTTPException(409,'Request ID reused with different input')
            return public(old)
        q=economics.quote(body.seconds); mode=q['engine']; cost=q['credits']; durations=economics.split_seconds(body.seconds,mode)
        if body.max_credits<cost: raise HTTPException(409,'Quote exceeds approved maximum cinema credits')
        if mode=='custom':
            from app.providers import image,video
            from app.film_storage import configured
            if not (env('OPENAI_API_KEY') and env('OPENAI_MODEL') and image.available() and video.available() and configured()):raise HTTPException(503,'Configured media endpoints/storage unavailable')
        else:
            if env('LEGACY_MEDIA_PROVIDERS_ENABLED').lower()!='true':raise HTTPException(503,'Legacy media disabled')
            required=['OPENAI_API_KEY','OPENAI_MODEL','OPENAI_IMAGE_MODEL','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY']
            required+=['FAL_KEY'] if mode in economics.FAL_ENDPOINTS else ['RUNWAY_API_KEY','RUNWAY_OUTPUT_HOSTS']
            if any(not env(x) for x in required):raise HTTPException(503,'Legacy provider configuration incomplete')
        if mode=='custom' and env('VIDEO_PROVIDER_NATIVE_AUDIO','true').lower()!='true':
            from app.providers.audio import available
            if not available():raise HTTPException(503,'Narration provider unavailable')
        if c.execute('SELECT 1 FROM clip_accounts WHERE workspace_id=%s',(wid,)).fetchone():
            if body.seconds!=5 or mode not in ('heygen','custom'): raise HTTPException(422,'Clip accounts can generate only one five-second clip per request')
            # Global serial reservation prevents competing sessions exceeding the daily cap.
            c.execute('SELECT pg_advisory_xact_lock(761725344)')
            day=c.execute("SELECT count(*) AS n FROM films WHERE workspace_id=%s AND created_at>=now()-interval '24 hours'",(wid,)).fetchone()['n']
            total=c.execute("SELECT count(*) AS n FROM films f JOIN clip_accounts a ON a.workspace_id=f.workspace_id WHERE f.created_at>=now()-interval '24 hours'").fetchone()['n']
            if day>=int(env('CLIP_DAILY_ACCOUNT_LIMIT','3')) or total>=int(env('CLIP_DAILY_GLOBAL_LIMIT','20')):
                raise HTTPException(429,'Daily clip limit reached')
        if c.execute("SELECT 1 FROM films WHERE workspace_id=%s AND state IN ('queued','running','uncertain') LIMIT 1",(wid,)).fetchone(): raise HTTPException(409,'Existing film in progress or awaiting review')
        try: plan=build_plan(body.script,durations,body.story_bible)
        except ValueError as exc: raise HTTPException(422,str(exc)) from None
        fid=uuid4(); n=len(durations)
        billing.debit(c,wid,'film:'+str(fid),cost,cinema=True)
        row=c.execute('INSERT INTO films(id,workspace_id,request_id,title,script,style,shot_count,credits,engine,duration_seconds,estimated_cost_cents,story_bible) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *',(fid,wid,body.request_id,body.title,body.script,selected_style,n,cost,mode,body.seconds,q['estimated_cost_cents'],Jsonb(body.story_bible.model_dump()))).fetchone()
        with c.cursor() as cur:
            cur.executemany('INSERT INTO film_shots(film_id,ordinal,excerpt,duration_seconds,scene_no,scene_heading,cast_names,location_names) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)',[(fid,x['ordinal'],x['excerpt'],x['duration_seconds'],x['scene_no'],x['scene_heading'],Jsonb(x['cast_names']),Jsonb(x['location_names'])) for x in plan])
    wake('media')
    return public(row)


def public(row):
    return {k:row[k] for k in ('id','title','shot_count','credits','state','created_at','completed_at','error','engine','duration_seconds','estimated_cost_cents')}
