"""CPU-only local speech and original procedural instrumental production.
No vendor generation call, no voice cloning, no shell or user-defined command.
"""
import hashlib,math,re,shutil,subprocess,tempfile,wave
from array import array
from pathlib import Path
from app import film_encode as enc
from app.core import flag

def available():
    return flag('NATIVE_AUDIO_ENABLED') and all(shutil.which(x) for x in ('espeak-ng','ffmpeg','ffprobe'))

def stamp(sec):
    m=round(sec*1000)
    return f'{m//3600000:02}:{m//60000%60:02}:{m//1000%60:02},{m%1000:03}'

def speech(text):
    if not 1<=len(text.strip())<=4000:raise ValueError('Narration length')
    # Split at sentence/word boundaries. Time captions from actual generated audio.
    words=text.split()
    chunks=[];current=[]
    for word in words:
        current.append(word)
        if len(' '.join(current))>=140 or (word.endswith(('.','!','?')) and len(current)>=4):
            chunks.append(' '.join(current));current=[]
    if current:chunks.append(' '.join(current))
    with tempfile.TemporaryDirectory() as d:
        folder=Path(d);joined=folder/'joined.wav';out=folder/'voice.mp3'
        cues=[];elapsed=0
        with wave.open(str(joined),'wb') as target:
            params=None
            for i,chunk in enumerate(chunks):
                path=folder/f'part{i:03}.wav'
                subprocess.run(['espeak-ng','-v','en-us','-s','155','-w',str(path),'--stdin'],input=chunk.encode(),check=True,timeout=30,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
                with wave.open(str(path),'rb') as src:
                    fmt=(src.getnchannels(),src.getsampwidth(),src.getframerate())
                    if params is None:params=fmt;target.setnchannels(fmt[0]);target.setsampwidth(fmt[1]);target.setframerate(fmt[2])
                    if fmt!=params:raise ValueError('Unexpected voice format')
                    duration=src.getnframes()/fmt[2]
                    if duration<=0 or elapsed+duration>360:raise ValueError('Narration duration cap')
                    target.writeframes(src.readframes(src.getnframes()))
                cues.append(f'{i+1}\n{stamp(elapsed)} --> {stamp(elapsed+duration)}\n{chunk}\n')
                elapsed+=duration
        enc.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(joined),'-c:a','libmp3lame','-b:a','96k',str(out)],120)
        data=enc.probe(out)
        if not any(s['codec_type']=='audio' for s in data['streams']) or abs(float(data['format']['duration'])-elapsed)>.2:raise ValueError('Narration validation failed')
        return out.read_bytes(),('\n'.join(cues)).encode(),elapsed

def music(prompt,seconds):
    if not 15<=seconds<=30:raise ValueError('Native instrumental pilot supports 15–30 seconds')
    seed=int.from_bytes(hashlib.sha256(prompt.encode()).digest()[:4],'big')
    # Original deterministic synthesis, not a learned music model.
    sr=22050;beat=60/(84+seed%33);root=110*2**((seed%7)/12)
    chords=((0,3,7),(8,12,15),(5,8,12),(7,10,14))
    frames=array('h')
    for i in range(sr*seconds):
        t=i/sr;chord=chords[int(t/(beat*4))%4];pos=t%beat
        melody=chord[int(t/(beat/2))%3]+12
        amp=min(1,t/.25,(seconds-t)/.5)
        pad=sum(math.sin(2*math.pi*root*2**(n/12)*t) for n in chord)*.075
        lead=.12*math.sin(2*math.pi*root*2**(melody/12)*t)*math.exp(-4*(t%(beat/2)))
        bass=.12*math.sin(2*math.pi*root*2**(chord[0]/12)*t)*math.exp(-3*pos)
        kick=.12*math.sin(2*math.pi*(65*pos+35*(1-math.exp(-18*pos))/18))*math.exp(-16*pos)
        frames.append(int(max(-1,min(1,(pad+lead+bass+kick)*amp))*30000))
    import sys
    if sys.byteorder!='little':frames.byteswap()
    with tempfile.TemporaryDirectory() as d:
        wav=Path(d)/'track.wav';out=Path(d)/'track.mp3'
        with wave.open(str(wav),'wb') as w:
            w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes(frames.tobytes())
        enc.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','96k',str(out)],120)
        p=enc.probe(out)
        if not any(s['codec_type']=='audio' for s in p['streams']) or abs(float(p['format']['duration'])-seconds)>.2:raise ValueError('Instrumental validation failed')
        return out.read_bytes()
