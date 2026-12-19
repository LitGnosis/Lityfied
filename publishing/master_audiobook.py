#!/usr/bin/env python3
"""FFmpeg mastering and decoded MP3 technical preflight. Not retailer certification."""
import argparse, json, math, re, subprocess, sys, tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parent
def run(*args):
    p=subprocess.run([str(x) for x in args],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    if p.returncode: raise RuntimeError(p.stderr[-1800:])
    return p.stdout,p.stderr

def ff(*args):
    return run('ffmpeg','-nostdin','-hide_banner','-xerror','-y',*args)

def probe(path):
    raw,_=run('ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=codec_name,sample_rate,channels,bit_rate:format=duration','-of','json',path)
    data=json.loads(raw)
    return data['streams'][0],float(data['format']['duration'])

def cbr_192k(path):
    # MPEG-1 Layer III at 44.1 kHz and 192 kbps uses 626-byte frames,
    # with a one-byte pad in some frames; an average bit_rate alone is not proof of CBR.
    raw,_=run('ffprobe','-v','error','-select_streams','a:0','-show_entries',
              'packet=size','-of','default=noprint_wrappers=1:nokey=1',path)
    sizes=raw.splitlines()
    return bool(sizes) and all(size in ('626','627') for size in sizes)

def stats(path, start=None, length=None):
    seek=[] if start is None else ['-ss',str(max(0,start))]
    stop=[] if length is None else ['-t',str(length)]
    _,log=ff(*seek,'-i',path,*stop,'-map','0:a:0','-af','astats=metadata=0:reset=0','-f','null','-')
    tail=log.rsplit('Overall',1)[-1]
    def val(label):
        m=re.search(re.escape(label)+r':\s*(-?(?:inf|\d+(?:\.\d+)?))',tail)
        if not m: raise RuntimeError('Missing audio statistic '+label)
        return float(m[1])
    return val('RMS level dB'),val('Peak level dB')

def loudness(path, prefix):
    _,log=ff('-i',path,'-map','0:a:0','-af',prefix+',loudnorm=I=-20:TP=-3.0:LRA=7:print_format=json','-f','null','-')
    match=re.findall(r'\{\s*"input_i".*?\}',log,re.S)
    if not match: raise RuntimeError('Missing loudnorm measurement')
    d=json.loads(match[-1])
    for k in ('input_i','input_tp','input_lra','input_thresh','target_offset'):
        if not math.isfinite(float(d[k])): raise RuntimeError('Silent or invalid narration: '+k)
    return d

def master(src,target,channels,room,head,tail):
    stream,duration=probe(src)
    if duration<1 or duration+head+tail>=7200: raise RuntimeError('Chapter must contain narration and be under 120 minutes including padding.')
    base='highpass=f=80,aformat=sample_rates=44100:channel_layouts='+('mono' if channels==1 else 'stereo')
    m=loudness(src,base)
    filt=base+',loudnorm=I=-20:TP=-3.0:LRA=7:linear=true:measured_I='+m['input_i']+':measured_TP='+m['input_tp']+':measured_LRA='+m['input_lra']+':measured_thresh='+m['input_thresh']+':offset='+m['target_offset']
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp); narration=tmp/'narration.wav'; padded=tmp/'padded.wav'; candidate=tmp/'candidate.mp3'
        ff('-i',src,'-map','0:a:0','-af',filt,'-ar','44100','-ac',str(channels),'-c:a','pcm_f32le',narration)
        if room:
            # Use genuine, separately recorded clean room tone; no synthetic noise.
            rs,rd=probe(room)
            if rd<max(head,tail): raise RuntimeError('Room tone recording too short')
            rr,rp=stats(room)
            if not math.isfinite(rr) or rr>-60 or rp>-50: raise RuntimeError('Room tone must be a real quiet recording, RMS <= -60 and peak <= -50 dBFS.')
            fmt='aformat=sample_rates=44100:channel_layouts='+('mono' if channels==1 else 'stereo')
            graph='[1:a]'+fmt+',asplit=2[r1][r2];[r1]atrim=duration='+str(head)+',asetpts=PTS-STARTPTS[h];[r2]atrim=duration='+str(tail)+',asetpts=PTS-STARTPTS[t];[0:a]'+fmt+',asetpts=PTS-STARTPTS[n];[h][n][t]concat=n=3:v=0:a=1[out]'
            ff('-i',narration,'-i',room,'-filter_complex',graph,'-map','[out]','-c:a','pcm_f32le',padded)
        else:
            ff('-i',narration,'-af','adelay='+str(round(head*1000))+':all=1,apad=pad_dur='+str(tail),'-c:a','pcm_f32le',padded)
        rms,_=stats(padded)
        if not math.isfinite(rms): raise RuntimeError('No measurable narration')
        target_lufs, tolerance_lu = -20.0, 0.5
        integrated=float(loudness(padded,'anull')['input_i'])
        gain=target_lufs-integrated
        result=None
        # Correct integrated loudness after padding; decoded MP3 is the source of truth.
        # RMS is a separate submission diagnostic, not a substitute for LUFS.
        for attempt in range(5):
            if abs(gain)>24: raise RuntimeError('Excessive gain required; edit source first.')
            limit=10**((-4.5-attempt*.3)/20)
            ff('-i',padded,'-af',f'volume={gain:.3f}dB,alimiter=limit={limit:.6f}:level=false:latency=true','-ar','44100','-ac',str(channels),'-map_metadata','-1','-c:a','libmp3lame','-b:a','192k','-abr','0',candidate)
            rms,peak=stats(candidate)
            s,d=probe(candidate)
            fmt_ok=s['codec_name']=='mp3' and s['sample_rate']=='44100' and s['channels']==channels and int(s.get('bit_rate',0))==192000 and 0<d<=7200 and cbr_192k(candidate)
            # Inspect decoded true peak as well as decoded sample peak.
            decoded=loudness(candidate,'anull')
            integrated=float(decoded['input_i'])
            true_peak=float(decoded['input_tp'])
            if fmt_ok and abs(integrated-target_lufs)<=tolerance_lu and -23<=rms<=-18 and peak<=-3 and true_peak<=-3:
                start_rms,_=stats(candidate,.1,max(.1,head-.2))
                end_rms,_=stats(candidate,max(0,d-tail+.15),max(.1,tail-.3))
                def printable(x):return round(x,2) if math.isfinite(x) else None
                quiet_ok=start_rms<=-60 and end_rms<=-60
                if not quiet_ok: raise RuntimeError('Decoded head/tail noise exceeds -60 dBFS; review room tone and source edges.')
                result={'file':target.name,'integrated_lufs':round(integrated,2),'rms_dbfs':round(rms,2),'sample_peak_dbfs':round(peak,2),'true_peak_dbtp':round(true_peak,2),'sample_rate':44100,'bit_rate':192000,'bitrate_mode':'CBR (frame sizes checked)','channels':channels,'duration_seconds':round(d,2),'head_rms_dbfs':printable(start_rms),'tail_rms_dbfs':printable(end_rms),'padding':'recorded room tone' if room else 'digital silence — replace/review before submission','status':'technical preflight passed; listening and retailer review required'}
                target.parent.mkdir(parents=True,exist_ok=True)
                # Never overwrite existing masters unless a separate explicit cleanup is performed.
                with target.open('xb') as out, candidate.open('rb') as inp:
                    import shutil
                    shutil.copyfileobj(inp,out)
                break
            gain+=max(-3,min(3,target_lufs-integrated))
        if result is None: raise RuntimeError(f'Unable to meet decoded loudness/RMS/peak/format gates: LUFS={integrated:.2f}, RMS={rms:.2f}, peak={peak:.2f}, true peak={true_peak:.2f}')
        return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input',type=Path,default=ROOT/'raw_audio')
    p.add_argument('--output',type=Path,default=ROOT/'mastered_audiobook')
    p.add_argument('--channels',type=int,choices=[1,2],default=1)
    p.add_argument('--room-tone',type=Path,help='Optional genuine recorded quiet room tone WAV/MP3; required for submission-ready spacing review')
    p.add_argument('--head',type=float,default=1.0,help='Default 1 second for current cross-platform guidance; 0.75 for requested legacy spacing')
    p.add_argument('--tail',type=float,default=2.5)
    a=p.parse_args()
    if not .5<=a.head<=5 or not 1<=a.tail<=5:p.error('Head must be 0.5–5 seconds; tail 1–5 seconds.')
    if a.input.resolve()==a.output.resolve():p.error('Input and output folders must differ.')
    if not a.input.is_dir():p.error('Input folder does not exist.')
    a.output.mkdir(parents=True,exist_ok=True)
    if a.room_tone and not a.room_tone.is_file():p.error('Room tone file missing.')
    files=sorted(x for x in a.input.iterdir() if x.is_file() and x.suffix.lower() in ('.wav','.mp3') and (not a.room_tone or x.resolve()!=a.room_tone.resolve()))
    if not files:p.error('No WAV/MP3 chapters found; add edited recordings first.')
    names=[x.stem.casefold() for x in files]
    if len(names)!=len(set(names)):p.error('Duplicate chapter names across extensions; rename source files.')
    records=[];failed=0
    for src in files:
        dest=a.output/(src.stem+'.mp3')
        try:
            if dest.exists():raise RuntimeError('Master already exists; use a fresh output directory.')
            row=master(src,dest,a.channels,a.room_tone,a.head,a.tail)
            print(f"PASS {src.name}: loudness {row['integrated_lufs']} LUFS, RMS {row['rms_dbfs']} dBFS, peak {row['sample_peak_dbfs']} dBFS, true peak {row['true_peak_dbtp']} dBTP")
        except Exception as exc:
            failed+=1;row={'file':src.name,'status':'failed','reason':str(exc)};print(f'FAIL {src.name}: {exc}',file=sys.stderr)
        records.append(row)
    (a.output/'mastering-report.json').write_text(json.dumps({'head_seconds':a.head,'tail_seconds':a.tail,'manual_review':'Check noise floor within narration, spacing, CBR, credits, edits, rights, human listening and retailer Audio Lab. Padding measurements do not prove source noise floor.','results':records},indent=2)+'\n',encoding='utf-8')
    return 1 if failed else 0
if __name__=='__main__':sys.exit(main())
