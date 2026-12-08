"""Use externally created and consent-verified provider voices only."""
import re
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Request
from app.core import db,flag
from app.clip import session,require_origin
router=APIRouter(prefix='/v1/unified')

def voice_for(c,wid,vid):
    if not flag('UNIFIED_CUSTOM_VOICE_ENABLED'):raise HTTPException(503,'Custom voices disabled')
    row=c.execute('SELECT provider_voice_id FROM unified_voice_profiles WHERE workspace_id=%s AND id=%s AND revoked_at IS NULL',(wid,vid)).fetchone()
    if not row or not re.fullmatch(r'[A-Za-z0-9_-]{1,100}',row['provider_voice_id']):raise HTTPException(404,'Approved voice unavailable')
    return row['provider_voice_id']

@router.get('/voices')
def voices(w=Depends(session)):
    if not flag('UNIFIED_CUSTOM_VOICE_ENABLED'):return []
    with db() as c:return c.execute('SELECT id,display_name,reviewed_at FROM unified_voice_profiles WHERE workspace_id=%s AND revoked_at IS NULL ORDER BY reviewed_at DESC LIMIT 20',(w['id'],)).fetchall()

@router.post('/voices/{vid}/revoke')
def revoke(vid:UUID,request:Request,w=Depends(session)):
    require_origin(request)
    with db() as c:
        row=c.execute('UPDATE unified_voice_profiles SET revoked_at=coalesce(revoked_at,now()) WHERE id=%s AND workspace_id=%s RETURNING id',(vid,w['id'])).fetchone()
    if not row:raise HTTPException(404,'Voice not found')
    return {'revoked':True}
