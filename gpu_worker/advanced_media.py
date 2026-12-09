"""Add-on jobs; only called by the authenticated server-side worker."""
import json
import os
import subprocess
from pathlib import Path
from object_store import download, valid_key


def validate_advanced(p):
    kind = p['kind']
    allowed = {'kind', 'request_id', 'seed'}
    if kind == 'music':
        allowed |= {'prompt', 'lyrics', 'seconds', 'instrumental'}
        if not isinstance(p.get('prompt'), str) or not 1 <= len(p['prompt'].strip()) <= 1000:
            raise ValueError('Music prompt required (1–1000 characters)')
        if type(p.get('seconds')) is not int or not 15 <= p['seconds'] <= 120:
            raise ValueError('Music duration must be 15–120 seconds')
        if type(p.get('instrumental', False)) is not bool:
            raise ValueError('Invalid instrumental flag')
        lyrics = p.get('lyrics', '')
        if not isinstance(lyrics, str) or len(lyrics) > 2500:
            raise ValueError('Lyrics exceed limit')
        if not p.get('instrumental', False) and not lyrics.strip():
            raise ValueError('Vocal generation requires original lyrics')
        if p.get('instrumental', False) and lyrics.strip():
            raise ValueError('Instrumental tracks cannot include lyrics')
    elif kind == 'lip_sync':
        allowed |= {'input_key', 'audio_key', 'rights_confirmed'}
        if p.get('rights_confirmed') is not True:
            raise ValueError('Authorized portrait and audio required')
        valid_key(p['input_key']); valid_key(p['audio_key'])
    else:
        raise ValueError('Unknown advanced media job')
    if set(p) - allowed:
        raise ValueError('Unexpected advanced media parameters')
    if type(p.get('seed', 0)) is not int or not 0 <= p.get('seed', 0) < 2**32:
        raise ValueError('Invalid seed')
    return p


def enabled(name):
    return os.getenv(name, 'false').lower() == 'true'


def run(args, timeout=120):
    subprocess.run([str(x) for x in args], check=True, timeout=timeout,
                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL)


def probe(path):
    raw = subprocess.check_output(['ffprobe','-v','error','-show_streams',
                                   '-show_format','-of','json',str(path)], timeout=30)
    return json.loads(raw)


def duration(path, required):
    info = probe(path)
    if not set(required) <= {s['codec_type'] for s in info['streams']}:
        raise ValueError('Missing required media stream')
    d = float(info['format']['duration'])
    if not 0 < d < 1000:
        raise ValueError('Invalid media duration')
    return d


def music_job(p, folder):
    if not enabled('ENABLE_NEURAL_MUSIC'):
        raise ValueError('Neural music disabled')
    # Subprocess releases model allocations when finished. No vendor API calls.
    spec = folder/'music.json'
    spec.write_text(json.dumps({k:p.get(k) for k in ('prompt','lyrics','seconds','instrumental','seed')}), encoding='utf-8')
    raw = folder/'generated.wav'
    run(['/opt/ace/.venv/bin/python','/app/ace_generate.py',spec,raw], timeout=1200)
    out = folder/'song.mp3'
    run(['ffmpeg','-nostdin','-v','error','-y','-i',raw,'-vn','-c:a','libmp3lame','-b:a','192k',out])
    d = duration(out, {'audio'})
    if abs(d-p['seconds']) > max(2, p['seconds']*.1):
        raise ValueError('Music duration outside tolerance')
    return out,'audio/mpeg',{'seconds':d,'model':'ACE-Step-1.5-turbo','vocals_requested':not p.get('instrumental',False)}


def lip_sync_job(p, folder):
    if not enabled('ENABLE_LIP_SYNC'):
        raise ValueError('Lip-sync disabled')
    from PIL import Image, ImageOps
    portrait = folder/'portrait-input'; audio = folder/'speech-input'
    download(valid_key(p['input_key']),portrait,20_000_000)
    download(valid_key(p['audio_key']),audio,16_000_000)
    photo = folder/'portrait.jpg'
    with Image.open(portrait) as im:
        if im.width*im.height > 20_000_000:
            raise ValueError('Portrait pixel limit')
        im = ImageOps.exif_transpose(im).convert('RGB'); im.thumbnail((1024,1024))
        im.save(photo, quality=95)
    d = duration(audio, {'audio'})
    if not 1 <= d <= 30:
        raise ValueError('Dialogue must be 1–30 seconds')
    wav = folder/'speech.wav'
    run(['ffmpeg','-nostdin','-v','error','-y','-i',audio,'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le',wav])
    results = folder/'results'; results.mkdir()
    # Fixed paths/flags. No user-controlled command line, URLs or model weights.
    subprocess.run(['/opt/sad-venv/bin/python','inference.py','--source_image',str(photo),
                    '--driven_audio',str(wav),'--result_dir',str(results),
                    '--checkpoint_dir','/opt/sadtalker/checkpoints','--size','256',
                    '--preprocess','full','--still'], cwd='/opt/sadtalker',
                   check=True,timeout=1200,stdin=subprocess.DEVNULL,
                   stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    files = list(results.glob('*.mp4'))
    if len(files) != 1:
        raise ValueError('Expected one SadTalker final video')
    actual = duration(files[0], {'video'})
    if abs(actual-d) > .5:
        raise ValueError('Portrait video duration mismatch')
    out = folder/'dialogue.mp4'
    # Explicitly mux original normalized dialogue; pad the last frame only for small rounding gaps.
    run(['ffmpeg','-nostdin','-v','error','-y','-i',files[0],'-i',wav,
         '-map','0:v:0','-map','1:a:0','-vf','fps=25,tpad=stop_mode=clone:stop_duration=0.5,scale=trunc(iw/2)*2:trunc(ih/2)*2',
         '-t',str(d),'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart',out])
    final = duration(out, {'video','audio'})
    if abs(final-d) > .15:
        raise ValueError('Final dialogue duration mismatch')
    return out,'video/mp4',{'seconds':final,'model':'SadTalker','native_audio':True,'portrait_animation':True}
