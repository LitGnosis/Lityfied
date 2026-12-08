"""Lossless source segmentation and exact runtime allocation, not AI screenplay adaptation."""
import re,hashlib
from uuid import UUID
from pydantic import BaseModel,Field
HEADING=re.compile(r'^(?:#{1,3}\s+\S|chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b|prologue\b|epilogue\b|part\s+(?:\d+|[ivxlcdm]+)\b)',re.I)
class ManuscriptInput(BaseModel):
    id:UUID
    project_id:UUID
    title:str=Field(min_length=1,max_length=120)
    text:str=Field(min_length=1,max_length=1800000)
    rights:bool
class TimelineInput(BaseModel):
    minutes:int=Field(ge=5,le=120)
    shot_seconds:int=Field(default=15,ge=5,le=15)

def split_source(text):
    if '\0' in text:raise ValueError('Use plain text')
    words=len(text.split())
    if not 1<=words<=150000 or len(text)>1800000:raise ValueError('Limit 150,000 words and 1.8 million characters')
    chunks=[];heading='Opening';buf=''
    def flush():
        nonlocal buf
        if not buf:return
        if buf.strip():
            chunks.append({'heading':heading[:160],'source_text':buf,'words':len(buf.split())})
        elif chunks:
            # Whitespace-only content is attached to the previous source chunk if bounded.
            if len(chunks[-1]['source_text'])+len(buf)>18000:raise ValueError('Excessive whitespace')
            chunks[-1]['source_text']+=buf
        else:raise ValueError('Excessive opening whitespace')
        buf=''
    for line in text.splitlines(keepends=True):
        if HEADING.match(line.strip()):
            if buf.strip():flush()
            heading=line.strip()[:160]
        while line:
            cap=16000-len(buf)
            if len(line)<=cap:buf+=line;break
            if cap<=0:flush();continue
            cut=line.rfind(' ',0,cap)
            if cut<cap//2:cut=cap
            else:cut+=1
            buf+=line[:cut];line=line[cut:];flush()
    flush()
    if ''.join(c['source_text'] for c in chunks)!=text or not chunks or len(chunks)>500:raise ValueError('Source segmentation failed or too many sections')
    return chunks,words

def plan_timeline(chunks,minutes=120,shot_seconds=15):
    total=minutes*60
    if total%shot_seconds:raise ValueError('Runtime must divide into whole shot slots')
    n=total//shot_seconds
    if len(chunks)>n:raise ValueError('Too many source segments for selected duration; choose more minutes or shorter shots')
    weights=[max(1,c['words']) for c in chunks];remaining=n-len(chunks);den=sum(weights)
    extra=[remaining*w//den for w in weights]
    left=remaining-sum(extra)
    ranked=sorted(range(len(weights)),key=lambda i:(-(remaining*weights[i]%den),i))
    for i in ranked[:left]:extra[i]+=1
    scenes=[];shots=[];t=0
    for i,c in enumerate(chunks):
        sid=f'S{i+1:03}';count=1+extra[i];seconds=count*shot_seconds
        scenes.append({'id':sid,'source_title':c['heading'],'source_chunk':i,'start_seconds':t,'seconds':seconds,'dramatic_beat':'Editorial adaptation required. Source opening: '+c['source_text'].strip()[:450]})
        for _ in range(count):
            shots.append({'id':f'Q{len(shots)+1:04}','scene_id':sid,'start_seconds':t,'duration_seconds':shot_seconds,'direction':'Unplanned editorial shot. Adapt source segment before rendering.','review_required':True})
            t+=shot_seconds
    assert t==total
    return {'runtime_seconds':total,'scenes':scenes,'shots':shots,'stage':'Source-coverage timing draft; no screenplay, dialogue or footage generated'}

def checksum(text):return hashlib.sha256(text.encode('utf-8')).hexdigest()
