"""Private cloud project and source-image APIs. No paid generation."""
import hashlib
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Request
from fastapi.responses import Response
from app.core import db,rate
from app.clip import session,require_origin
from app.project_contract import ProjectInput,ImageInput,normalize_image

router=APIRouter(prefix='/v1/unified')
def own(c,pid,wid,lock=False):
    p=c.execute('SELECT * FROM unified_projects WHERE id=%s AND workspace_id=%s'+(' FOR UPDATE' if lock else ''),(pid,wid)).fetchone()
    if not p:raise HTTPException(404,'Project not found')
    return p

@router.get('/projects')
def projects(w=Depends(session)):
    with db() as c:return c.execute('SELECT id,title,revision,updated_at FROM unified_projects WHERE workspace_id=%s ORDER BY updated_at DESC LIMIT 50',(w['id'],)).fetchall()

@router.post('/projects')
def save_project(body:ProjectInput,request:Request,w=Depends(session)):
    require_origin(request)
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(w['id'],))
        old=c.execute('SELECT * FROM unified_projects WHERE id=%s AND workspace_id=%s FOR UPDATE',(body.id,w['id'])).fetchone()
        if old:
            if old['title']==body.title and old['context']==body.context:return {'id':old['id'],'revision':old['revision']}
            if old['revision']!=body.expected_revision:raise HTTPException(409,'Project changed on another device; reload before editing')
            r=c.execute('UPDATE unified_projects SET title=%s,context=%s,revision=revision+1,updated_at=now() WHERE workspace_id=%s AND id=%s RETURNING id,revision',(body.title,body.context,w['id'],body.id)).fetchone()
        else:
            if body.expected_revision!=0:raise HTTPException(404,'Project not found')
            if c.execute('SELECT count(*) AS n FROM unified_projects WHERE workspace_id=%s',(w['id'],)).fetchone()['n']>=50:raise HTTPException(429,'Project limit reached')
            r=c.execute('INSERT INTO unified_projects(id,workspace_id,title,context) VALUES(%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id,revision',(body.id,w['id'],body.title,body.context)).fetchone()
            if not r:raise HTTPException(409,'Project ID conflict')
    return r

@router.get('/projects/{pid}')
def get_project(pid:UUID,w=Depends(session)):
    with db() as c:
        p=own(c,pid,w['id'])
        images=c.execute('SELECT id,name,created_at FROM unified_project_images WHERE workspace_id=%s AND project_id=%s ORDER BY created_at DESC',(w['id'],pid)).fetchall()
        jobs=c.execute("SELECT id,kind,payload->>'title' AS title,state,result,created_at FROM unified_jobs WHERE workspace_id=%s AND project_id=%s ORDER BY created_at DESC LIMIT 50",(w['id'],pid)).fetchall()
    return {'project':p,'images':images,'jobs':jobs}

@router.post('/projects/{pid}/images')
def upload(pid:UUID,body:ImageInput,request:Request,w=Depends(session)):
    require_origin(request)
    if not body.rights:raise HTTPException(422,'Confirm image and likeness rights')
    with db() as c:
        own(c,pid,w['id'],True)
        if not rate(c,'project-upload:'+str(w['id']),15,3600):raise HTTPException(429,'Upload limit reached')
        try:jpeg=normalize_image(body.jpeg_base64)
        except Exception:raise HTTPException(422,'Invalid or oversized image') from None
        old=c.execute('SELECT project_id,jpeg FROM unified_project_images WHERE workspace_id=%s AND id=%s',(w['id'],body.id)).fetchone()
        if old:
            if old['project_id']!=pid or hashlib.sha256(old['jpeg']).digest()!=hashlib.sha256(jpeg).digest():raise HTTPException(409,'Image ID already used')
            return {'id':body.id}
        n=c.execute('SELECT count(*) AS n FROM unified_project_images WHERE workspace_id=%s',(w['id'],)).fetchone()['n']
        if n>=20:raise HTTPException(429,'Image library limit reached')
        r=c.execute('INSERT INTO unified_project_images(id,workspace_id,project_id,name,jpeg) VALUES(%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id',(body.id,w['id'],pid,body.name,jpeg)).fetchone()
        if not r:raise HTTPException(409,'Image ID conflict')
    return r

@router.get('/projects/{pid}/images/{aid}')
def view_image(pid:UUID,aid:UUID,w=Depends(session)):
    with db() as c:
        r=c.execute('SELECT jpeg FROM unified_project_images WHERE id=%s AND project_id=%s AND workspace_id=%s',(aid,pid,w['id'])).fetchone()
    if not r:raise HTTPException(404,'Image not found')
    return Response(bytes(r['jpeg']),media_type='image/jpeg',headers={'Cache-Control':'no-store'})
