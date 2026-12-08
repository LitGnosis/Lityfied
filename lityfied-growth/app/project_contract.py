"""Bounded, immutable project context and safe image normalization."""
import base64,io,re
from pathlib import PurePosixPath
from urllib.parse import urlsplit
from PIL import Image,ImageOps
from pydantic import BaseModel,Field
from uuid import UUID

class ProjectInput(BaseModel):
    id:UUID
    title:str=Field(min_length=1,max_length=120)
    context:str=Field(default='',max_length=24000)
    expected_revision:int=Field(default=0,ge=0)
class ImageInput(BaseModel):
    id:UUID
    name:str=Field(min_length=1,max_length=120)
    jpeg_base64:str=Field(min_length=4,max_length=2000000)
    rights:bool

def normalize_image(encoded):
    raw=base64.b64decode(encoded,validate=True)
    if len(raw)>1500000:raise ValueError('Image too large')
    with Image.open(io.BytesIO(raw)) as im:
        if im.format not in ('JPEG','PNG','WEBP') or im.width*im.height>12000000 or getattr(im,'n_frames',1)!=1:
            raise ValueError('Unsupported image dimensions or format')
        im=ImageOps.exif_transpose(im).convert('RGB')
        im.thumbnail((1536,1536))
        out=io.BytesIO();im.save(out,format='JPEG',quality=85,optimize=True)
    if out.tell()>1500000:raise ValueError('Normalized image too large')
    return out.getvalue()

def context_snapshot(project,previous):
    return {'title':project['title'],'revision':project['revision'],'context':project['context'][:16000],
            'previous':[{'kind':r['kind'],'text':str((r.get('result') or {}).get('text') or (r.get('result') or {}).get('script') or '')[:1800]} for r in reversed(previous[:4])]}

def citation_urls(data):
    result=[];seen=set()
    for item in data.get('output',[]):
        for part in item.get('content',[]):
            for a in part.get('annotations',[]):
                if a.get('type')!='url_citation':continue
                url=a.get('url','')
                try:u=urlsplit(url)
                except ValueError:continue
                if u.scheme!='https' or not u.hostname or u.username or u.password or url in seen or len(url)>2048:continue
                result.append({'url':url,'title':str(a.get('title') or u.hostname)[:200]});seen.add(url)
    return result[:20]

def valid_path(path):
    if not isinstance(path,str) or len(path)>180 or not re.fullmatch(r'[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*',path):return False
    return all(p not in ('.','..') and not p.startswith('.') and p.rstrip('.')==p and p.split('.')[0].upper() not in {'CON','PRN','AUX','NUL',*(f'COM{i}' for i in range(1,10)),*(f'LPT{i}' for i in range(1,10))} for p in path.split('/'))
