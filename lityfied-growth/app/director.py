"""Tenant-scoped live direction. No new credit debit or external provider call."""
from uuid import UUID
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request, Header
from fastapi.responses import HTMLResponse
from pydantic import BaseModel,Field,model_validator
from app.core import db,flag,rate
from app.clip import session,require_origin
from app.director_styles import VisualStyle,STYLES
from app.queue_signal import wake
router=APIRouter()

class Command(BaseModel):
    request_id:UUID
    action:Literal['note','pause','resume']='note'
    scene_no:int|None=Field(default=None,ge=1,le=1440)
    instruction:str=Field(default='',max_length=1200)
    visual_style:VisualStyle|None=None
    @model_validator(mode='after')
    def valid(self):
        self.instruction=self.instruction.strip()
        if self.action=='note' and not (self.instruction or self.visual_style):
            raise ValueError('Supply a creative instruction or visual style')
        if self.action!='note' and (self.scene_no is not None or self.instruction or self.visual_style):
            raise ValueError('Pause and resume are film-wide controls')
        return self

def account(request:Request,authorization:str=Header(default=''),x_lityfied_identity:str=Header(default='')):
    if authorization:
        from app.main import workspace
        return workspace(authorization,x_lityfied_identity)
    return session(request)

def owned(c,fid,wid,lock=False):
    row=c.execute('SELECT id,title,state,style,shot_count,duration_seconds,director_paused,director_revision FROM films WHERE id=%s AND workspace_id=%s'+(' FOR UPDATE' if lock else ''),(fid,wid)).fetchone()
    if not row:raise HTTPException(404,'Film not found')
    return row

@router.get('/director',response_class=HTMLResponse)
def page():return Path('web/director.html').read_text()

@router.get('/v1/director/config')
def config():return {'generation_enabled':flag('FILM_ENABLED'),'feature_sales_enabled':flag('FILM_SALES_ENABLED'),'styles':list(STYLES),'scope':'future unplanned shots only; pause at next safe processing boundary'}

@router.get('/v1/director/films')
def films(w=Depends(account)):
    with db() as c:return c.execute('SELECT id,title,state,director_paused,duration_seconds FROM films WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 50',(w['id'],)).fetchall()

@router.get('/v1/director/films/{fid}')
def status(fid:UUID,w=Depends(account)):
    with db() as c:
        f=owned(c,fid,w['id'])
        shots=c.execute('SELECT ordinal,scene_no,scene_heading,duration_seconds,stage,director_snapshot IS NOT NULL AS direction_locked,coalesce(director_snapshot->\'revisions\',\'[]\'::jsonb) AS revisions FROM film_shots WHERE film_id=%s ORDER BY ordinal',(fid,)).fetchall()
        commands=c.execute('SELECT revision,action,scene_no,instruction,visual_style,created_at FROM film_director_commands WHERE film_id=%s ORDER BY revision',(fid,)).fetchall()
    return {'film':f,'shots':shots,'commands':commands}

@router.post('/v1/director/films/{fid}/commands')
def command(fid:UUID,body:Command,request:Request,w=Depends(account)):
    if not request.headers.get('authorization'):require_origin(request)
    elif request.headers.get('origin'):require_origin(request)
    with db() as c:
        f=owned(c,fid,w['id'],True)
        previous=c.execute('SELECT revision,action,scene_no,instruction,visual_style FROM film_director_commands WHERE film_id=%s AND request_id=%s',(fid,body.request_id)).fetchone()
        if previous:
            if any(previous[k]!=getattr(body,k) for k in ('action','scene_no','instruction','visual_style')):raise HTTPException(409,'Request ID reused')
            return {'revision':previous['revision'],'duplicate':True}
        if f['state'] not in ('queued','running'):raise HTTPException(409,'Only active productions accept directions; completed footage requires a separately approved retake')
        if not rate(c,'director:'+str(w['id']),30,60):raise HTTPException(429,'Too many directions')
        if f['director_revision']>=200:raise HTTPException(409,'Production instruction limit reached')
        if body.action=='note':
            totals=c.execute("SELECT count(*) AS n,coalesce(sum(length(instruction)),0) AS chars FROM film_director_commands WHERE film_id=%s AND action='note'",(fid,)).fetchone()
            if totals['n']>=32 or totals['chars']+len(body.instruction)>12000:raise HTTPException(409,'Direction context limit reached; consolidate before starting a new production')
            eligible=c.execute("SELECT count(*) AS n FROM film_shots WHERE film_id=%s AND stage='plan' AND director_snapshot IS NULL AND (%s::integer IS NULL OR scene_no=%s)",(fid,body.scene_no,body.scene_no)).fetchone()['n']
            if not eligible:raise HTTPException(409,'No unplanned shots remain in this scope; no footage was changed')
        else:eligible=None
        rev=f['director_revision']+1
        c.execute('INSERT INTO film_director_commands(film_id,workspace_id,request_id,revision,action,scene_no,instruction,visual_style) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)',(fid,w['id'],body.request_id,rev,body.action,body.scene_no,body.instruction,body.visual_style))
        paused=f['director_paused'] if body.action=='note' else body.action=='pause'
        c.execute('UPDATE films SET director_revision=%s,director_paused=%s WHERE id=%s',(rev,paused,fid))
    wake('media')
    return {'revision':rev,'paused':paused,'eligible_unplanned_shots':eligible,'note':'Instructions affect future unplanned shots only. Current provider jobs may finish; completed media is preserved.'}
