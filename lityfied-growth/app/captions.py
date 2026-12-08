"""Bounded, timestamp-based caption generation for short videos."""
import math,re
from pathlib import Path
from app.core import env
from app import film_encode as enc,film_providers as provider

def stamp(ms):
    h,r=divmod(ms,3600000);m,r=divmod(r,60000);s,ms=divmod(r,1000)
    return f'{h:02}:{m:02}:{s:02},{ms:03}'

def build_srt(data,duration):
    if not 0<duration<=30:raise ValueError('Caption pilot limited to 30 seconds')
    segments=data.get('segments')
    if not isinstance(segments,list) or len(segments)>180:raise ValueError('Invalid transcript')
    lines=[];end=0;total=round(duration*1000)
    for segment in segments:
        start=float(segment['start']);stop=float(segment['end'])
        if not math.isfinite(start) or not math.isfinite(stop):raise ValueError('Invalid timestamps')
        a=max(end,0,min(total,round(start*1000)));b=min(total,round(stop*1000))
        # Remove HTML/ASS controls and collapse line breaks; no filter interpolation.
        text=re.sub(r'[<>{}\\\x00-\x1f\x7f]',' ',str(segment['text']))
        text=' '.join(text.split())[:240]
        if not text or b-a<100:continue
        lines.append(f'{len(lines)+1}\n{stamp(a)} --> {stamp(b)}\n{text}\n')
        end=b
    return '\n'.join(lines)

def transcribe(video,folder,duration):
    audio=Path(folder)/'speech.wav'
    enc.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(video),'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le','-t',str(duration),str(audio)],60)
    if audio.stat().st_size>2_000_000:raise ValueError('Audio size exceeds pilot')
    with audio.open('rb') as f:
        result=provider.request('POST','https://api.openai.com/v1/audio/transcriptions',{'Authorization':'Bearer '+env('OPENAI_API_KEY')},data={'model':'whisper-1','response_format':'verbose_json','timestamp_granularities[]':'segment'},files={'file':('speech.wav',f,'audio/wav')}).json()
    return build_srt(result,duration)

def burn(video,srt,out,duration):
    # Fixed, internally generated paths only; SRT text never interpolated into filters.
    path=Path(srt)
    if path.name!='captions.srt' or not re.fullmatch(r'/[A-Za-z0-9_./-]+',str(path)):raise ValueError('Unsafe subtitle path')
    enc.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(video),'-vf',f"subtitles={path}:force_style='FontName=DejaVu Sans,FontSize=20,Outline=2,MarginV=25'",'-map','0:v:0','-map','0:a:0','-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-c:a','copy','-threads','2','-movflags','+faststart',str(out)],120)
    enc.check(out,duration)
