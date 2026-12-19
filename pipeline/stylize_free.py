#!/usr/bin/env python3
"""Offline, review-first image/video finishing for Lityfied Studio."""
import argparse, contextlib, hashlib, json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path
from fractions import Fraction

try:
    import numpy as np
    from PIL import Image, ImageFilter, ImageOps
except ImportError:
    sys.exit("Install the free local dependencies in pipeline/README.md (Pillow and NumPy).")
try:
    import cv2
except ImportError:
    cv2 = None

VERSION = "v1"
IMAGES = {".png", ".webp"}
VIDEOS = {".mp4", ".mov"}
APPROVED_KEYS = {"programming-teaser":"video", "universe-arcade":"image", "cosmic-codex":"image"}
FF = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin"]
FP = ["ffprobe", "-v", "error"]
PRIVATE_DEFAULT = "stylized_review"
MAX_INPUT_PIXELS = 36_000_000
Image.MAX_IMAGE_PIXELS = MAX_INPUT_PIXELS

def run(cmd):
    subprocess.run(cmd, check=True)

def document(cmd):
    return json.loads(subprocess.check_output(cmd, text=True))

def probe(p):
    return document([*FP, "-protocol_whitelist","file,pipe", "-show_streams", "-show_format", "-of", "json", str(p)])

def write_json(path, value):
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        tmp.write_text(json.dumps(value, indent=2, ensure_ascii=False)+"\n",encoding="utf-8")
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)

def target_size(w,h,lim):
    if w<2 or h<2 or w*h>MAX_INPUT_PIXELS:
        raise ValueError("Input dimensions unsupported.")
    k=min(1,lim/max(w,h))
    return max(2,2*int(w*k/2)), max(2,2*int(h*k/2))

def engine_name(force_pillow):
    return "pillow" if force_pillow or cv2 is None else "opencv"

def make_grade(w,h,style,engine):
    y,x=np.ogrid[:h,:w]; u=x/w; v=y/h
    light=np.exp(-(((u-.49)/.57)**2+((v-.41)/.68)**2)).astype(np.float32)[...,None]
    linen=(.0015*np.sin(x*.86+y*1.71)+.0012*np.sin(x*1.38-y*.47)).astype(np.float32)[...,None]
    src_gamma=np.array([.2126,.7152,.0722],np.float32)
    painter=style=="painterly"
    def apply(im):
        if engine=="opencv":
            # Edge-preserving smoothing keeps silhouettes while flattening microtexture.
            edge_preserved=cv2.bilateralFilter(np.asarray(im),7,29 if painter else 36,4.6)
            soft=Image.fromarray(edge_preserved)
        else:
            # Pillow-only fallback is selective smoothing, not a neural/bilateral model.
            med=im.filter(ImageFilter.MedianFilter(3))
            L=im.convert("L")
            edge=(np.abs(np.asarray(L,dtype=np.float32)-np.asarray(L.filter(ImageFilter.GaussianBlur(1.3)),dtype=np.float32))/15).clip(0,1)
            mask=Image.fromarray((edge*255).astype(np.uint8))
            soft=Image.composite(im,med,mask)
        ink=soft.filter(ImageFilter.UnsharpMask(radius=1.4,percent=72 if painter else 130,threshold=4))
        a=np.asarray(ink,dtype=np.float32)/255.
        l=a@src_gamma
        lows=np.clip((.61-l)*.62,0,.36)[...,None]
        highs=np.clip((l-.31)*.46,0,.32)[...,None]
        hard=np.clip((a-(.022 if painter else .035))*(1.07 if painter else 1.13),0,1)**(1.075 if painter else 1.115)
        high=np.clip((l-.58)*2.4,0,1)[...,None]*a
        blur=Image.fromarray((high*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(max(2,min(w,h)/92)))
        bloom=np.asarray(blur,dtype=np.float32)/255.
        if painter:
            result=hard*(.78+.22*light)+lows*np.array([-.018,.025,.047],np.float32)+highs*np.array([.093,.025,-.050],np.float32)+bloom*.22+linen
        else:
            result=hard*(.86+.14*light)+lows*np.array([-.011,.033,.063],np.float32)+highs*np.array([.115,.056,-.060],np.float32)+bloom*.38
        return np.clip(result*255.+.5,0,255).astype(np.uint8)
    return apply

def render_image(source,destination,args,engine):
    with Image.open(source) as image:
        if getattr(image,"n_frames",1)>1:
            raise ValueError("Animated WebP is not silently flattened. Convert it to MP4 first.")
        image=ImageOps.exif_transpose(image)
        w,h=target_size(*image.size,args.max_size)
        im=image.convert("RGBA").resize((w,h),Image.Resampling.LANCZOS)
        alpha=im.getchannel("A")
        rgb=Image.fromarray(make_grade(w,h,args.style,engine)(im.convert("RGB")))
        if alpha.getextrema()!=(255,255):
            rgb.putalpha(alpha)
        rgb.save(destination,format="WEBP",quality=89,method=5,exact=True)
    with Image.open(destination) as result:
        result.load()
        if result.size!=(w,h):
            raise ValueError("WebP verification failed")
    return {"width":w,"height":h}

def video_fps(s):
    for field in ("avg_frame_rate","r_frame_rate"):
        try:
            x=Fraction(s.get(field,"0/0"))
            if 1<=x<=120:
                return x
        except (ValueError,ZeroDivisionError):
            pass
    raise ValueError("Input frame cadence could not be determined.")

def render_video(source,destination,args,engine):
    meta=probe(source)
    stream=next((s for s in meta["streams"] if s["codec_type"]=="video" and not s.get("disposition",{}).get("attached_pic")),None)
    if not stream:
        raise ValueError("No video stream found")
    is_hdr=stream.get("color_transfer") in ("smpte2084","arib-std-b67")
    if is_hdr:
        raise ValueError("HDR needs an approved SDR conversion before grading.")
    sar=stream.get("sample_aspect_ratio","1:1")
    if sar not in ("1:1","N/A",None,"0:1"):
        raise ValueError("Non-square video pixels: normalize the source first.")
    size=(stream["width"],stream["height"])
    for data in stream.get("side_data_list",[]):
        if int(round(float(data.get("rotation",0)))) % 180:
            size=size[::-1];break
    w,h=target_size(*size,args.max_size)
    cadence=video_fps(stream) if args.fps=="source" else Fraction(args.fps)
    fps=f"{cadence.numerator}/{cadence.denominator}"
    fit=f"fps={fps},scale={w}:{h}:flags=lanczos,setsar=1"
    frame_bytes=w*h*3
    process=make_grade(w,h,args.style,engine)
    read_cmd=[*FF,"-protocol_whitelist","file,pipe","-i",str(source),"-filter_threads","2","-map",f"0:{stream['index']}","-vf",fit,"-pix_fmt","rgb24","-f","rawvideo","pipe:1"]
    write_cmd=[*FF,"-n","-f","rawvideo","-pix_fmt","rgb24","-video_size",f"{w}x{h}","-framerate",fps,"-i","pipe:0",
               "-protocol_whitelist","file,pipe","-i",str(source),"-map","0:v:0","-map","1:a:0?","-map_metadata","-1","-map_chapters","-1",
               "-c:v","libx264","-threads","3","-preset","fast","-crf","20","-pix_fmt","yuv420p","-c:a","aac","-b:a","144k","-movflags","+faststart",str(destination)]
    count=0
    with subprocess.Popen(read_cmd,stdout=subprocess.PIPE) as rd, subprocess.Popen(write_cmd,stdin=subprocess.PIPE) as wr:
        try:
            while chunk:=rd.stdout.read(frame_bytes):
                if len(chunk)!=frame_bytes:
                    raise ValueError("Decoded frame was incomplete.")
                arr=np.frombuffer(chunk,dtype=np.uint8).reshape(h,w,3)
                wr.stdin.write(process(Image.fromarray(arr)).tobytes())
                count+=1
        finally:
            if rd.poll() is None and sys.exc_info()[0] is not None:
                rd.kill()
            with contextlib.suppress(BrokenPipeError):
                wr.stdin.close()
            rd.stdout.close()
        if rd.wait()!=0 or wr.wait()!=0 or not count:
            raise ValueError("Video decode/encode failed.")
    run([*FF,"-xerror","-i",str(destination),"-f","null","-"])
    return {"width":w,"height":h,"fps":fps,"frames":count}

def hls(master, args, video_meta):
    # fMP4 VOD renditions; preserve selected cadence even in adaptive playback.
    fps=Fraction(video_meta["fps"])
    gop=max(1, round(fps*4))
    directory=master.parent/"hls"
    directory.mkdir()
    lines=["#EXTM3U","#EXT-X-VERSION:7","#EXT-X-INDEPENDENT-SEGMENTS"]
    for bound,rate in [(240,350),(360,650),(540,1300),(720,2400),(1080,4200)]:
        if bound>args.max_size or (bound>360 and bound>=max(video_meta["width"],video_meta["height"])*1.6):
            continue
        factor=min(1, bound/min(video_meta["width"],video_meta["height"]))
        w=2*int(video_meta["width"]*factor/2);h=2*int(video_meta["height"]*factor/2)
        if any(f"RESOLUTION={w}x{h}," in ln for ln in lines):
            continue
        tag=f"{min(w,h)}p"
        run([*FF,"-n","-i",str(master),"-map","0:v:0","-map","0:a:0?","-vf",f"scale={w}:{h}:flags=lanczos",
             "-c:v","libx264","-threads","2","-preset","fast","-b:v",f"{rate}k","-maxrate",f"{int(rate*1.22)}k",
             "-bufsize",f"{2*rate}k","-pix_fmt","yuv420p","-g",str(gop),"-keyint_min",str(gop),"-sc_threshold","0",
             "-c:a","aac","-b:a","112k","-hls_time","4","-hls_playlist_type","vod","-hls_flags","independent_segments",
             "-hls_segment_type","fmp4","-hls_fmp4_init_filename",f"{tag}-init.mp4",
             "-hls_segment_filename",str(directory/f"{tag}-%05d.m4s"),str(directory/f"{tag}.m3u8")])
        lines+=[f"#EXT-X-STREAM-INF:BANDWIDTH={int((rate*1.22+180)*1000)},RESOLUTION={w}x{h},FRAME-RATE={float(fps):.3f}",f"{tag}.m3u8"]
    if len(lines)==3:
        raise ValueError("No HLS variants were produced.")
    output=directory/"master.m3u8"
    output.write_text("\n".join(lines)+"\n",encoding="ascii")
    run([*FF,"-xerror","-i",str(output),"-f","null","-"])

def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()

def process_one(source,out,args):
    kind="image" if source.suffix.lower() in IMAGES else "video"
    engine=engine_name(args.pillow)
    sha=digest(source)
    basename=(re.sub("[^a-z0-9-]+","-",source.stem.lower()).strip("-") or "asset")[:48]
    options={"version":VERSION,"sourceSha256":sha,"mode":args.style,"engine":engine,"fps":args.fps,
             "maxSize":args.max_size,"hls":args.hls and kind=="video"}
    content_token=hashlib.sha256(json.dumps(options,sort_keys=True).encode()).hexdigest()[:20]
    folder=out/f"{basename}-{content_token}"
    if folder.exists():
        info=json.loads((folder/"review.json").read_text(encoding="utf-8"))
        master=folder/("asset.webp" if kind=="image" else "asset.mp4")
        if not master.is_file() or digest(master)!=info["outputSha256"]:
            raise ValueError(f"Existing output did not pass integrity check: {folder.name}")
        print(f"Unchanged: {folder}")
        return
    with tempfile.TemporaryDirectory(prefix=".stylize-",dir=out) as tmp:
        stage=Path(tmp)/folder.name;stage.mkdir()
        destination=stage/("asset.webp" if kind=="image" else "asset.mp4")
        details=render_image(source,destination,args,engine) if kind=="image" else render_video(source,destination,args,engine)
        if kind=="video" and args.hls:
            hls(destination,args,details)
        write_json(stage/"review.json",{**options,**details,"type":kind,"status":"review-only",
                   "outputSha256":digest(destination)})
        stage.rename(folder)
    print(f"Rendered for review: {folder}")

def approve(args, root):
    key,path,receipt=args.approve
    if key not in APPROVED_KEYS or not receipt.strip() or "\n" in receipt or len(receipt)>180:
        raise ValueError("Choose a supported adult asset key and give a one-line rights/QA receipt.")
    source=Path(path).expanduser().resolve(strict=True)
    if not source.is_file():
        raise ValueError("Approve one exact exported .mp4 or .webp, not an input or a folder.")
    info=json.loads((source.parent/"review.json").read_text(encoding="utf-8"))
    kind=APPROVED_KEYS[key];sha=digest(source)
    if info.get("type")!=kind or info.get("status")!="review-only" or sha!=info.get("outputSha256") or source.name!=("asset.webp" if kind=="image" else "asset.mp4"):
        raise ValueError("Export must match a verified review receipt and the receiving card's format.")
    directory=root/"public/media/stylized"
    if any(p.is_symlink() for p in (root/"public",root/"public/media",directory)):
        raise ValueError("Public asset destination cannot be a symlink.")
    directory.mkdir(parents=True,exist_ok=True)
    dest=directory/f"{key}-{sha[:20]}{source.suffix}"
    manifest=directory/"manifest.json"
    existing=(json.loads(manifest.read_text(encoding="utf-8")) if manifest.exists() else {"version":1,"entries":{}})
    if existing.get("version")!=1 or not isinstance(existing.get("entries"),dict):
        raise ValueError("Unsupported existing manifest; refusing to replace it.")
    if dest.is_symlink() or manifest.is_symlink():
        raise ValueError("Refusing to follow manifest or asset symlinks.")
    if dest.exists() and digest(dest)!=sha:
        raise ValueError("Output name collision.")
    if not dest.exists():
        fd,temp=tempfile.mkstemp(prefix=".asset-",dir=directory)
        os.close(fd)
        try:
            shutil.copyfile(source,temp)
            os.chmod(temp,0o644)
            os.replace(temp,dest)
        finally:
            Path(temp).unlink(missing_ok=True)
    existing["entries"][key]={"src":f"/media/stylized/{dest.name}","type":kind,"status":"approved"}
    write_json(manifest,existing)
    print(f"Staged locally for site review: {dest}\nApproval receipt: {receipt}\nNo Git push, CDN upload or deployment performed.")

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("inputs",nargs="*",help="Individual offline inputs; omit to batch raw_media/")
    cli.add_argument("--workspace",type=Path,required=True)
    cli.add_argument("--style",choices=["painterly","ink"],default="painterly")
    cli.add_argument("--fps",choices=["source","12","15","24","30"],default="source",help="Intentional cadence, not motion synthesis.")
    cli.add_argument("--max-size",type=int,default=1280,help="Maximum source output long edge (360–1920).")
    cli.add_argument("--out",type=Path)
    cli.add_argument("--pillow",action="store_true",help="Force CPU Pillow selective-smoothing fallback.")
    cli.add_argument("--hls",action="store_true",help="Also generate local adaptive VOD renditions; never uploaded.")
    cli.add_argument("--approve",nargs=3,metavar=("ASSET_KEY","REVIEW_EXPORT","QA_AND_RIGHTS_RECEIPT"))
    args=cli.parse_args()
    root=args.workspace.resolve(strict=True)
    if args.approve:
        if args.inputs or args.out or args.hls:cli.error("Approvals cannot be combined with batch conversion.")
        approve(args,root);return
    if not 360<=args.max_size<=1920:cli.error("--max-size must be 360–1920")
    out=(args.out or root/PRIVATE_DEFAULT).expanduser().resolve()
    public=(root/"public").resolve()
    if out.is_relative_to(public):
        cli.error("Unreviewed outputs may not be written under public/. Use --approve after visual/rights QA.")
    drop=root/"raw_media"
    candidates=([Path(x).expanduser() for x in args.inputs] if args.inputs else sorted(drop.iterdir()))
    inputs=[x.resolve() for x in candidates if x.is_file() and x.suffix.lower() in IMAGES|VIDEOS and not x.is_symlink()]
    if args.inputs and len(inputs)!=len(candidates):
        cli.error("Inputs must be local, regular .mp4/.mov/.png/.webp files (no symlinks).")
    if not inputs:
        print(f"No supported inputs in {drop}. See raw_media/README.txt.")
        return
    out.mkdir(parents=True,exist_ok=True)
    errors=[]
    for src in inputs:
        try:
            process_one(src,out,args)
        except (ValueError, OSError, subprocess.SubprocessError) as exc:
            errors.append(src.name);print(f"{src.name}: {exc}",file=sys.stderr)
    if errors:
        sys.exit(1)

if __name__=="__main__":
    try:
        main()
    except (OSError,ValueError,subprocess.SubprocessError) as e:
        sys.exit(f"Stylization failed: {e}")
