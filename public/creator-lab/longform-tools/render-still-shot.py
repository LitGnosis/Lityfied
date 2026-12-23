#!/usr/bin/env python3
"""Render a cleared still + cleared local audio to a fixed-duration private shot."""
import argparse, hashlib, json, math, os, re, shutil, stat, subprocess, sys, tempfile, textwrap, wave
from fractions import Fraction
from pathlib import Path, PurePosixPath

RATE=48000
IMAGE_EXT={".png",".jpg",".jpeg",".webp"}
AUDIO_EXT={".wav",".mp3"}
CAPTION_EXT={".txt"}

def require(ok,msg):
    if not ok:raise ValueError(msg)

def sha(path):
    with path.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()

def run(args, binary=False, cwd=None):
    r=subprocess.run(args,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,cwd=cwd,timeout=180)
    require(r.returncode==0,f"{args[0]} failed ({r.returncode}): {r.stderr.decode(errors='replace')[-1500:]}")
    return r.stdout if binary else r.stdout.decode()

def source_file(root,name,suffix,max_bytes):
    require(isinstance(name,str) and 0<len(name)<=300 and not re.search(r"[\x00-\x1f\\:]",name),"Invalid input path.")
    rel=PurePosixPath(name);require(not rel.is_absolute() and ".." not in rel.parts and rel.suffix.lower() in suffix,"Use an allowed relative input file.")
    path=root.joinpath(*rel.parts)
    require(path.resolve()==path and path.is_file() and not path.is_symlink() and path.is_relative_to(root),"Input missing, outside root or symlinked.")
    require(0<path.stat().st_size<=max_bytes,"Input empty or above size limit.")
    return path

def private_path(root,path):
    path=path.absolute()
    require(path.resolve()==path,"Output must not contain symlinks or traversal.")
    require(not root.is_relative_to(path) and not path.is_relative_to(root),"Input and output directories must be separate.")
    require(not any(x.lower() in {"public","static",".git","node_modules"} for x in path.parts),"Output cannot be under a public/static/Git directory.")
    require(not any((a/".git"/"HEAD").is_file() or (a/".git").is_file() for a in (path,*path.parents)),"Output must be outside a Git worktree.")
    return path

def probe(path):
    return json.loads(run(["ffprobe","-v","error","-protocol_whitelist","file","-show_streams","-show_format","-of","json",str(path)]))

def inspect_image(path):
    info=probe(path);streams=info.get("streams",[])
    require(len(streams)==1 and streams[0].get("codec_type")=="video","Supply a still PNG, JPEG or WebP image, not a video.")
    v=streams[0]
    require(v.get("codec_name") in {"png","mjpeg","webp"} and 2<=v.get("width",0)<=8192 and 2<=v.get("height",0)<=8192,"Image codec or dimensions unsupported.")
    require(v.get("color_transfer") not in {"smpte2084","arib-std-b67"},"HDR requires separately reviewed conversion.")
    return [v["width"],v["height"]]

def frame_count(duration,fps):
    d=Fraction(duration);require(Fraction(5)<=d<=Fraction(8),"Shot duration must be 5–8 seconds.")
    frames=d*fps;require(frames.denominator==1,f"Duration must be a complete frame at {fps} fps.")
    return int(frames)

def caption_text(raw):
    if raw is None:return None
    # User words preserved; only line wrapping is a typography operation.
    require(0<len(raw)<=160 and raw.strip() and not any(ord(c)<32 and c!="\n" for c in raw),"Caption must be 1–160 printable characters (newlines allowed).")
    require(not any(len(x)>42 for x in raw.split()),"Long unbroken caption word; insert a line-break or shorten it.")
    lines=[line for paragraph in raw.splitlines() for line in textwrap.wrap(paragraph,width=44,break_long_words=False,break_on_hyphens=False)]
    require(1<=len(lines)<=4,"Caption exceeds four readable lines.")
    return "\n".join(lines)

def decode_audio(path,samples):
    info=probe(path);streams=info.get("streams",[])
    require(len(streams)==1 and streams[0].get("codec_type")=="audio","Use a WAV or MP3 with exactly one audio track.")
    v=streams[0];require(v.get("codec_name","").startswith("pcm_") or v.get("codec_name")=="mp3","Unsupported audio codec.")
    # Cap the validation decode to one extra frame/sample beyond the target.
    # If the cap is reached, reject; it is never used as truncated dialogue.
    raw=run(["ffmpeg","-hide_banner","-nostdin","-v","error","-xerror","-protocol_whitelist","file","-i",str(path),"-map","0:a:0","-af",f"aresample={RATE},aformat=channel_layouts=stereo,atrim=end_sample={samples+1}","-c:a","pcm_s16le","-f","s16le","-"],binary=True)
    require(len(raw)%4==0 and len(raw)>0,"Audio could not be decoded.")
    actual=len(raw)//4
    require(actual<=samples,"Decoded dialogue exceeds the planned shot (validation reads only one sample beyond the limit). Extend/replan the shot or supply a shorter approved take; nothing was cut.")
    return raw,actual

def write_wav(path,raw,actual,samples):
    with wave.open(str(path),"wb") as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(RATE)
        f.writeframes(raw+b"\x00"*(4*(samples-actual)))

def verify(path,width,height,frames,fps):
    doc=probe(path);s=doc["streams"]
    require(len(s)==2,"Expected exactly video + audio.")
    v=next(x for x in s if x["codec_type"]=="video");a=next(x for x in s if x["codec_type"]=="audio")
    duration=Fraction(frames,fps)
    require(v["codec_name"]=="h264" and v["pix_fmt"]=="yuv420p" and (v["width"],v["height"])==(width,height) and int(v["nb_frames"])==frames and Fraction(v["avg_frame_rate"])==fps,"Unexpected native output dimensions, frame count or codec.")
    require(a["codec_name"]=="aac" and a["sample_rate"]==str(RATE) and a["channels"]==2,"Unexpected audio output codec.")
    for value in [v["duration"],a["duration"],doc["format"]["duration"]]:
        require(abs(Fraction(value)-duration)<=Fraction(1,30),"Output duration differs from the planned frame clock.")
    run(["ffmpeg","-hide_banner","-nostdin","-v","error","-xerror","-threads","2","-protocol_whitelist","file","-i",str(path),"-map","0:v:0","-map","0:a:0","-f","null","-"])
    return {"width":width,"height":height,"frames":frames,"fps":fps,"video_codec":"h264","audio_codec":"aac","duration_seconds":float(duration),"decoded":True}

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--input-root",type=Path,required=True);p.add_argument("--output-dir",type=Path,required=True)
    p.add_argument("--shot-id",required=True);p.add_argument("--image",required=True)
    au=p.add_mutually_exclusive_group(required=True);au.add_argument("--audio");au.add_argument("--silent",action="store_true")
    cap=p.add_mutually_exclusive_group();cap.add_argument("--caption");cap.add_argument("--caption-file")
    p.add_argument("--seconds",default="6");p.add_argument("--fps",type=int,choices=(24,25,30),default=24)
    p.add_argument("--resolution",choices=("720","1080"),default="1080")
    p.add_argument("--motion",choices=("still","push","pull"),default="push")
    p.add_argument("--review-rights-confirmed","--release-rights-confirmed",dest="release_rights_confirmed",action="store_true",help="Confirm media and caption are cleared for this private render; no publishing occurs.")
    p.add_argument("--threads",type=int,choices=(1,2,3,4),default=2)
    a=p.parse_args(argv);require(a.release_rights_confirmed,"Confirm that selected inputs are yours or properly cleared.")
    require(re.fullmatch(r"[a-z0-9][a-z0-9-]{0,79}",a.shot_id),"Use lowercase safe shot slug (1–80 characters).")
    require(all(shutil.which(x) for x in ("ffmpeg","ffprobe")),"Local FFmpeg and FFprobe required.")
    os.umask(0o077)
    root=a.input_root.absolute();require(root.resolve()==root and root.is_dir(),"Choose a real private input root.")
    out=private_path(root,a.output_dir);name=a.shot_id+".mp4";receipt=a.shot_id+"-receipt.json";sidecar=a.shot_id+".srt"
    expected=frame_count(a.seconds,a.fps);samples=expected*(RATE//a.fps);seconds=expected/a.fps
    width,height=(1920,1080) if a.resolution=="1080" else (1280,720)
    image=source_file(root,a.image,IMAGE_EXT,25*1024*1024)
    dimensions=inspect_image(image);image_hash=sha(image)
    audio=source_file(root,a.audio,AUDIO_EXT,50*1024*1024) if a.audio else None
    audio_hash=sha(audio) if audio else None
    raw,actual=decode_audio(audio,samples) if audio else (b"",0)
    cap_raw=source_file(root,a.caption_file,CAPTION_EXT,4096).read_text(encoding="utf-8") if a.caption_file else a.caption
    cap_lines=caption_text(cap_raw)
    # No output directory is created until all preflight checks (including duration) pass.
    out.mkdir(mode=0o700,parents=True,exist_ok=True)
    require(out.is_dir() and not out.is_symlink() and not (stat.S_IMODE(out.stat().st_mode)&0o077),"Output must be owner-only (chmod 700).")
    lock=out/("."+a.shot_id+".lock");fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    try:
        os.close(fd)
        for f in (name,receipt,sidecar):
            require(not (out/f).exists() and not (out/f).is_symlink(),f"Refusing to overwrite {f}. Choose a new shot ID or review directory.")
        with tempfile.TemporaryDirectory(prefix=".shot-",dir=out) as temp:
            stage=Path(temp);padded=stage/"dialogue.wav";write_wav(padded,raw,actual,samples)
            # Fit the whole still within output canvas without initial geometric
            # upscaling; any optional 4.5% digital push/pull is not new native detail.
            vf=f"trim=end_frame=1,scale=w='min(iw,{width})':h='min(ih,{height})':force_original_aspect_ratio=decrease:force_divisible_by=2,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1"
            if a.motion=="still":zoom="1"
            else:
                easing=f"(0.5-0.5*cos(PI*on/{expected-1}))"
                zoom=f"1+0.045*{easing}" if a.motion=="push" else f"1+0.045*(1-{easing})"
            vf+=f",zoompan=z='{zoom}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d={expected}:s={width}x{height}:fps={a.fps},format=yuv420p"
            if cap_lines is not None:
                (stage/"caption.txt").write_text(cap_lines,encoding="utf-8")
                # textfile + expansion=none is a literal text path; no caption
                # interpolation into FFmpeg filter syntax or shell commands.
                vf+=f",drawtext=font='DejaVu Sans':textfile=caption.txt:expansion=none:fontsize={round(height*.041)}:fontcolor=white:line_spacing={round(height*.008)}:box=1:boxcolor=black@0.82:boxborderw={round(height*.014)}:x=(w-tw)/2:y=h-th-{round(height*.075)}"
            movie=stage/name
            args=["ffmpeg","-hide_banner","-nostdin","-v","error","-xerror","-n","-filter_threads","1","-protocol_whitelist","file","-i",str(image),"-i",str(padded),"-map","0:v:0","-map","1:a:0","-vf",vf,
                  "-r",str(a.fps),"-fps_mode","cfr","-c:v","libx264","-preset","fast","-threads:v",str(a.threads),"-crf","19","-profile:v","high","-g",str(a.fps*2),"-bf","0","-pix_fmt","yuv420p","-video_track_timescale","90000","-c:a","aac","-b:a","160k","-ar",str(RATE),"-ac","2","-map_metadata","-1","-map_chapters","-1","-movflags","+faststart",str(movie)]
            run(args,cwd=stage)
            evidence=verify(movie,width,height,expected,a.fps)
            require(sha(image)==image_hash and (audio is None or sha(audio)==audio_hash),"Input changed during render; no shot was committed.")
            evidence.update({"shot_id":a.shot_id,"file":name,"sha256":sha(movie),"source_image":a.image,"source_image_sha256":image_hash,
                             "source_dimensions":dimensions,"source_audio":a.audio,"source_audio_sha256":audio_hash,"decoded_audio_samples":actual,"padded_silence_samples":samples-actual,
                             "expected_seconds":seconds,"motion":a.motion,"caption":cap_raw,"output_native_canvas_not_new_source_detail":True,"review_only":True})
            (stage/receipt).write_text(json.dumps(evidence,indent=2,ensure_ascii=False)+"\n",encoding="utf8")
            if cap_raw is not None:
                ms=round(seconds*1000);end=f"00:00:{ms//1000:02},{ms%1000:03}"
                (stage/sidecar).write_text(f"1\n00:00:00,000 --> {end}\n{cap_raw}\n",encoding="utf-8")
            # Atomic no-overwrite links from owner-private temporary path.
            for f in (name,receipt,*([sidecar] if cap_raw is not None else [])):
                os.link(stage/f,out/f);(out/f).chmod(0o600)
            print(json.dumps(evidence,indent=2,ensure_ascii=False))
    finally:lock.unlink(missing_ok=True)
    return 0

if __name__=="__main__":
    try:raise SystemExit(main())
    except (ValueError,OSError,KeyError,TypeError,StopIteration,subprocess.SubprocessError) as e:
        print("Shot stopped safely: "+str(e),file=sys.stderr);raise SystemExit(2)
