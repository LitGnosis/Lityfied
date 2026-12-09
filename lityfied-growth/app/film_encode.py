"""Local normalization and concatenation; no shell interpolation."""
import subprocess, json, shutil
from pathlib import Path


def run(args,timeout=600):
    return subprocess.run(args,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout).stdout


def probe(path):
    return json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)],60))


def normalize(video,audio,out):
    # Narration must fit the shot: speed up short overruns, fail rather than discard words.
    seconds=float(probe(audio)['format']['duration'])
    tempo=max(1,seconds/4.8)
    if tempo>2: raise ValueError('Narration exceeds shot duration')
    run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-i',str(video),'-i',str(audio),'-map','0:v:0','-map','1:a:0','-vf','scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,tpad=stop_mode=clone:stop_duration=5','-af',f'atempo={tempo:.6f},apad','-t','5','-c:v','libx264','-preset','fast','-crf','22','-maxrate','3M','-bufsize','6M','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-threads','2','-movflags','+faststart',str(out)])
    check(out,5)


def check(path,seconds):
    p=probe(path); types={s['codec_type'] for s in p['streams']}
    if not {'audio','video'}<=types or abs(float(p['format']['duration'])-seconds)>max(.3,seconds*.005): raise ValueError('Invalid output streams or duration')
    return p


def concat(folder,paths,out,seconds=None):
    folder=Path(folder)
    manifest=folder/'concat.txt'
    # Names are internally generated fixed numeric names.
    if not paths or any(not p.is_file() or p.parent.resolve()!=folder.resolve() or not p.name.replace('.','').replace('-','').replace('_','').isalnum() for p in paths):raise ValueError('Invalid local segment manifest')
    manifest.write_text(''.join(f"file '{p.name}'\n" for p in paths))
    run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-f','concat','-safe','1','-i',str(manifest),'-c','copy','-movflags','+faststart',str(out)],3600)
    check(out,seconds if seconds is not None else len(paths)*5)


def normalize_native(video,out,duration):
    """Preserve the provider audio, fail rather than export a silent movie."""
    data=probe(video)
    if not {'audio','video'}<={s['codec_type'] for s in data['streams']}:
        raise ValueError('Native audio missing; review required')
    if float(data['format']['duration'])<duration-.25:
        raise ValueError('Provider clip shorter than requested')
    run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-i',str(video),'-map','0:v:0','-map','0:a:0','-vf','scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24','-af','apad','-t',str(duration),'-c:v','libx264','-preset','fast','-crf','22','-maxrate','3M','-bufsize','6M','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-threads','2','-movflags','+faststart',str(out)])
    check(out,duration)
