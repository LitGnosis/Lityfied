"""Private media previews. Only completed, tenant-owned, allowlisted assets."""
import re
from uuid import UUID
from fastapi import APIRouter,Depends,Request,HTTPException,Response
from fastapi.responses import StreamingResponse
from botocore.exceptions import ClientError
from app.clip import session
from app.core import db
from app import film_storage as storage,native_assets,pilot_images
router=APIRouter()
TYPES={'photo.jpg':'image/jpeg','voice.mp3':'audio/mpeg','final.mp4':'video/mp4','track.mp3':'audio/mpeg'}
@router.get('/v1/unified/core/jobs/{jid}/preview/{asset}')
def preview(jid:UUID,asset:str,request:Request,w=Depends(session)):
    if asset not in TYPES:raise HTTPException(404,'Media unavailable')
    with db() as c:r=c.execute("SELECT result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND state='complete'",(jid,w['id'])).fetchone()
    if not r or asset not in (r['result'] or {}).get('assets',[]):raise HTTPException(404,'Media unavailable')
    result=r['result'];mime=TYPES[asset]
    headers={'Cache-Control':'private, no-store','Content-Disposition':f'inline; filename="{asset}"','X-Content-Type-Options':'nosniff'}
    if result.get('storage') in ('native_database','private_database'):
        raw=pilot_images.get(jid,w['id']) if result.get('storage')=='private_database' and asset=='photo.jpg' else native_assets.get(jid,w['id'],asset) if result.get('storage')=='native_database' and asset in native_assets.ALLOWED else None
        if raw is None:raise HTTPException(404,'Media unavailable')
        return Response(raw,media_type=mime,headers=headers)
    key=f'unified/{w["id"]}/{jid}/{asset}'
    headers['Accept-Ranges']='bytes'
    try:
        client=storage.client();size=client.head_object(Bucket=storage.bucket(),Key=key)['ContentLength']
        if not 0<size<=100_000_000:raise HTTPException(503,'Preview size unavailable')
        params={'Bucket':storage.bucket(),'Key':key};code=200
        if request.headers.get('range'):
            m=re.fullmatch(r'bytes=(\d{0,12})-(\d{0,12})',request.headers['range'])
            if not m or not any(m.groups()):raise HTTPException(416,'Invalid range',headers={'Content-Range':f'bytes */{size}'})
            a,b=m.groups()
            if a:start,end=int(a),min(int(b) if b else size-1,size-1)
            else:start,end=max(0,size-int(b)),size-1
            if start>=size or start>end:raise HTTPException(416,'Range unavailable',headers={'Content-Range':f'bytes */{size}'})
            params['Range']=f'bytes={start}-{end}';headers['Content-Range']=f'bytes {start}-{end}/{size}';code=206
        obj=client.get_object(**params);headers['Content-Length']=str(obj['ContentLength'])
    except ClientError:raise HTTPException(503,'Media storage unavailable') from None
    body=obj['Body']
    def stream():
        try:yield from body.iter_chunks(chunk_size=262144)
        finally:body.close()
    return StreamingResponse(stream(),status_code=code,media_type=mime,headers=headers)
