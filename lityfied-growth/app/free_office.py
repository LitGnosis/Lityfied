"""Manual office exports: no AI requests, no account or payment needed.
Bounded inputs and global quotas; content is not saved by the application.
"""
from pathlib import Path
from fastapi import APIRouter,Request,HTTPException
from fastapi.responses import HTMLResponse,Response
from pydantic import BaseModel
from app.clip import require_origin
from app.core import db,rate
from app.office import Content,Format,export

router=APIRouter()
TYPES={'docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation','pdf':'application/pdf'}

class ExportRequest(BaseModel):
    format:Format
    content:Content

@router.get('/office',response_class=HTMLResponse)
def page():return Path('web/office.html').read_text()

def permitted():
    with db() as c:return rate(c,'free-office-global',30,60)

@router.post('/v1/free-office/export')
def make(body:ExportRequest,request:Request):
    require_origin(request)
    if not permitted():raise HTTPException(429,'Free export limit reached; try again in a minute')
    try:raw=export(body.content.model_dump(),body.format)
    except (ValueError,TypeError):raise HTTPException(422,'Invalid document content or table dimensions') from None
    if len(raw)>8_000_000:raise HTTPException(422,'Export exceeds size limit')
    return Response(raw,media_type=TYPES[body.format],headers={'Content-Disposition':'attachment; filename="lityfied-document.'+body.format+'"','Cache-Control':'no-store'})
